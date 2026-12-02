'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react';

import { ProgressWriteError, saveReadingProgress, useLatest, useReadingStatuses } from '@/hooks/useReadingProgress';
import { measureBody, shouldAutoComplete, type ReadingStatus } from '@/lib/utils/reading-progress';

/** The article body and its end marker, rendered by the article page. */
export const ARTICLE_BODY_ID = 'article-body';
export const ARTICLE_BODY_END_ID = 'article-body-end';

const TICK_MS = 1000;
const SAVE_EVERY_TICKS = 15;
const IDLE_AFTER_MS = 90_000;
const NOT_STARTED: ReadingStatus = { percent: 0, resumePercent: 0, completed: false };

type ProgressContext =
  | { kind: 'guest' }
  | { kind: 'loading' }
  | { kind: 'error'; retry: () => void }
  | {
      kind: 'ready';
      status: ReadingStatus;
      /** Where the reader was when the page opened, for the resume link. */
      resumeFrom: number | null;
      saving: boolean;
      saveError: string | null;
      setCompleted: (completed: boolean) => void;
      dismissResume: () => void;
    };

const GUEST: ProgressContext = { kind: 'guest' };
const LOADING: ProgressContext = { kind: 'loading' };
const Context = createContext<ProgressContext>(GUEST);

/**
 * Reading progress for signed-in readers only. Guests get no UI, no requests
 * and nothing stored. Progress is measured on the article body alone (from
 * #article-body to #article-body-end), so the discussion, newsletter card and
 * footer never count. A read is recorded as finished only after enough
 * foreground reading time and a few seconds with the end of the body on a
 * visible screen; Mark complete and Mark unread always win.
 *
 * Account safety: each tracker belongs to the account it loaded for (it is
 * keyed by user id) and every save carries that account's write token, which
 * the server checks against the current session. When the account changes the
 * old tracker is disposed: queued saves are dropped and its timers, listeners
 * and final save can only ever be refused, never land on the new account.
 */
export function ArticleProgressProvider({ slug, readingTime, children }: { slug: string; readingTime?: number; children: ReactNode }) {
  const slugs = useMemo(() => [slug], [slug]);
  const { state, retry, userId } = useReadingStatuses(slugs);

  if (state.kind === 'guest' || state.kind === 'loading' || !userId) {
    return <Context.Provider value={state.kind === 'loading' ? LOADING : GUEST}>{children}</Context.Provider>;
  }
  if (state.kind === 'error' || !state.writeToken) {
    return <Context.Provider value={{ kind: 'error', retry }}>{children}</Context.Provider>;
  }
  return (
    // Keyed by account so a different reader starts from their own data with a fresh tracker.
    <Tracker
      key={`${userId}:${slug}`}
      slug={slug}
      readingTime={readingTime}
      initial={state.items[slug] ?? NOT_STARTED}
      account={{ writeToken: state.writeToken, openedAt: state.openedAt }}
    >
      {children}
    </Tracker>
  );
}

type ProgressWrite = { percent?: number; resumePercent?: number; completed?: boolean };

function Tracker({
  slug,
  readingTime,
  initial,
  account,
  children,
}: {
  slug: string;
  readingTime?: number;
  initial: ReadingStatus;
  account: { writeToken: string; openedAt?: string };
  children: ReactNode;
}) {
  const [status, setStatus] = useState<ReadingStatus>(initial);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [resumeFrom, setResumeFrom] = useState<number | null>(
    !initial.completed && initial.resumePercent >= 5 && initial.resumePercent <= 95 ? initial.resumePercent : null,
  );

  const statusRef = useLatest(status);
  // The account this tracker loaded for. Fixed for its lifetime (a new account remounts the tracker).
  const accountRef = useRef(account);
  const reached = useRef(initial.percent);
  const position = useRef(initial.resumePercent);
  const saved = useRef({ percent: initial.percent, resumePercent: initial.resumePercent });
  /** The reader has scrolled, swiped, typed or clicked on this page. Restored or scripted scrolling isn't reading. */
  const interacted = useRef(false);
  /** After Mark unread, nothing on this page view records progress again: the reset stands until a new visit. */
  const paused = useRef(false);
  /** Set when the tracker unmounts (navigation, sign-out, account switch). */
  const disposed = useRef(false);
  /** Writes go out one at a time, in order, so an older save can't land after a newer reset. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const enqueue = useCallback(
    (input: ProgressWrite, options: { background?: boolean } = {}) => {
      const run = async () => {
        // A background save that was waiting in line is dropped if the reader has
        // since reset the article or this tracker has gone (e.g. account changed).
        if (disposed.current || (options.background && paused.current)) return null;
        const next = await saveReadingProgress(slug, input, accountRef.current);
        if (!options.background || !paused.current) saved.current = { percent: next.percent, resumePercent: next.resumePercent };
        return next;
      };
      const result = queue.current.then(run, run);
      queue.current = result.catch(() => undefined);
      return result;
    },
    [slug],
  );

  const setCompleted = useCallback(
    (completed: boolean) => {
      const previous = statusRef.current;
      const wasPaused = paused.current;
      setSaving(true);
      setSaveError(null);
      if (completed) {
        setStatus({ ...previous, completed: true, percent: 100 });
      } else {
        // Mark unread is a full reset: 0% read, no resume point, and this page view stops
        // tracking so the scroll position (below the article) can't put it straight back.
        paused.current = true;
        reached.current = 0;
        saved.current = { percent: 0, resumePercent: 0 };
        setResumeFrom(null);
        setStatus({ percent: 0, resumePercent: 0, completed: false });
      }
      enqueue(completed ? { completed: true, resumePercent: position.current } : { completed: false })
        .then((next) => {
          if (next && !disposed.current) setStatus(next);
        })
        .catch((error) => {
          if (disposed.current) return;
          paused.current = wasPaused;
          setStatus(previous);
          setSaveError(
            error instanceof ProgressWriteError && error.status === 409
              ? 'You are signed in to a different account now. Reload the page.'
              : completed
                ? 'Could not mark this complete. Try again.'
                : 'Could not mark this unread. Try again.',
          );
        })
        .finally(() => {
          if (!disposed.current) setSaving(false);
        });
    },
    [enqueue, statusRef],
  );

  // Measure the article body only, and decide when a read counts as finished.
  useEffect(() => {
    disposed.current = false;
    const body = document.getElementById(ARTICLE_BODY_ID);
    const end = document.getElementById(ARTICLE_BODY_END_ID);
    if (!body || !end) return;

    let bodyOnScreen = false;
    let endOnScreen = false;
    let activeSeconds = 0;
    let endDwellSeconds = 0;
    let ticks = 0;
    let lastInteraction = 0;
    let frame = 0;
    let autoCompleting = false;
    const tracking = () => interacted.current && !paused.current && !disposed.current;

    const measure = () => {
      frame = 0;
      if (!tracking()) return;
      const rect = body.getBoundingClientRect();
      const next = measureBody({ top: rect.top, height: rect.height }, window.innerHeight);
      position.current = next.position;
      if (next.reached > reached.current) {
        reached.current = next.reached;
        setStatus((current) => (current.completed || next.reached <= current.percent ? current : { ...current, percent: next.reached }));
      }
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const onInteract = () => {
      interacted.current = true;
      lastInteraction = Date.now();
      onScroll();
    };

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === body) bodyOnScreen = entry.isIntersecting;
        if (entry.target === end) endOnScreen = entry.isIntersecting;
      }
    });
    observer.observe(body);
    observer.observe(end);

    const changed = () =>
      reached.current > saved.current.percent + 1 || Math.abs(position.current - saved.current.resumePercent) >= 3;

    const flush = () => {
      if (!tracking() || !changed()) return;
      const percent = reached.current;
      const resumePercent = position.current;
      saved.current = { percent: Math.max(percent, saved.current.percent), resumePercent };
      enqueue({ percent, resumePercent }, { background: true }).catch(() => {
        // Missed background save: try again on a later tick (a refused one just stops).
        if (!paused.current) saved.current = { percent: 0, resumePercent: -10 };
      });
    };

    /** Last save as the page goes away. Bypasses the queue (the page may not live to drain it) but
     * not the checks: nothing after Mark unread or disposal, and the token still binds the account. */
    const flushNow = () => {
      if (!interacted.current || paused.current || !changed()) return;
      const percent = reached.current;
      const resumePercent = position.current;
      saved.current = { percent: Math.max(percent, saved.current.percent), resumePercent };
      saveReadingProgress(slug, { percent, resumePercent }, accountRef.current, { keepalive: true }).catch(() => undefined);
    };

    const tick = () => {
      if (disposed.current) return;
      const visible = document.visibilityState === 'visible';
      if (visible && bodyOnScreen && lastInteraction && Date.now() - lastInteraction < IDLE_AFTER_MS) activeSeconds += 1;
      endDwellSeconds = visible && endOnScreen ? endDwellSeconds + 1 : 0;
      ticks += 1;

      const current = statusRef.current;
      if (
        !autoCompleting &&
        tracking() &&
        shouldAutoComplete({ endDwellSeconds, activeSeconds, readingTimeMinutes: readingTime, markedUnreadThisVisit: paused.current, completed: current.completed })
      ) {
        autoCompleting = true;
        enqueue({ completed: true, resumePercent: position.current }, { background: true })
          .then((next) => {
            if (next && !disposed.current) setStatus(next);
            else autoCompleting = false;
          })
          .catch(() => {
            autoCompleting = false;
          });
        return;
      }
      if (ticks % SAVE_EVERY_TICKS === 0 && visible) flush();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && !disposed.current) flushNow();
    };
    const onPageHide = () => {
      if (!disposed.current) flushNow();
    };

    const timer = window.setInterval(tick, TICK_MS);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('keydown', onInteract);
    window.addEventListener('pointerdown', onInteract);
    window.addEventListener('wheel', onInteract, { passive: true });
    window.addEventListener('touchstart', onInteract, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      // Leaving the page as the same reader: one last save, still token-bound.
      // Account switches also land here; the old token makes the server refuse it.
      flushNow();
      disposed.current = true;
      if (frame) window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('wheel', onInteract);
      window.removeEventListener('touchstart', onInteract);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [enqueue, readingTime, slug, statusRef]);

  const dismissResume = useCallback(() => setResumeFrom(null), []);
  const value = useMemo<ProgressContext>(
    () => ({ kind: 'ready', status, resumeFrom, saving, saveError, setCompleted, dismissResume }),
    [status, resumeFrom, saving, saveError, setCompleted, dismissResume],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** "Continue where you left off", shown above the article to a signed-in reader with an unfinished read. */
export function ResumeReading() {
  const progress = useContext(Context);
  if (progress.kind !== 'ready' || progress.resumeFrom === null || progress.status.completed) return null;
  const resumeFrom = progress.resumeFrom;

  const resume = () => {
    const body = document.getElementById(ARTICLE_BODY_ID);
    progress.dismissResume();
    if (!body) return;
    const rect = body.getBoundingClientRect();
    const top = window.scrollY + rect.top + (rect.height * resumeFrom) / 100 - 96;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground" data-testid="resume-reading">
      <span>You were {resumeFrom}% of the way through.</span>
      <button
        type="button"
        onClick={resume}
        className="inline-flex min-h-11 items-center font-medium text-foreground underline decoration-primary decoration-2 underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        Continue where you left off
      </button>
    </div>
  );
}

/** Progress card after the article, for signed-in readers only. */
export function ReadingProgressCard() {
  const progress = useContext(Context);
  if (progress.kind === 'guest') return null;

  if (progress.kind === 'loading') {
    return (
      <div role="status" aria-busy="true" className="mt-10 flex min-h-[76px] items-center gap-2 rounded-xl border border-border px-4 text-sm text-muted-foreground" data-testid="reading-progress">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading your reading progress…
      </div>
    );
  }

  if (progress.kind === 'error') {
    return (
      <div role="status" className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3 text-sm text-muted-foreground" data-testid="reading-progress">
        <span>Your reading progress couldn&apos;t be loaded.</span>
        <button
          type="button"
          onClick={progress.retry}
          className="inline-flex min-h-11 items-center gap-1.5 font-medium text-foreground underline decoration-primary decoration-2 underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Try again
        </button>
      </div>
    );
  }

  const { status, saving, saveError, setCompleted } = progress;
  const percent = status.completed ? 100 : status.percent;

  return (
    <section aria-labelledby="reading-progress-heading" className="mt-10 rounded-xl border border-border px-4 py-3.5 sm:px-5" data-testid="reading-progress">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 id="reading-progress-heading" className="text-eyebrow text-muted-foreground">Your progress</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground" data-testid="reading-progress-status">
            {status.completed ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" /> Completed
              </>
            ) : (
              `${percent}% read`
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCompleted(!status.completed)}
          disabled={saving}
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 ${
            status.completed ? 'border border-border text-foreground hover:bg-muted' : 'bg-foreground text-background hover:bg-foreground/90'
          }`}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {status.completed ? 'Mark unread' : 'Mark complete'}
        </button>
      </div>
      <div
        className="mt-3 h-1 w-full overflow-hidden rounded-full bg-border"
        role="progressbar"
        aria-label="Article read"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full rounded-full bg-foreground transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <p role="status" className="mt-2 text-xs text-muted-foreground">
        {saveError ?? 'Saved to your account. Only you can see it.'}
      </p>
    </section>
  );
}
