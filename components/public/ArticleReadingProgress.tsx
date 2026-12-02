'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react';

import { saveReadingProgress, useLatest, useReadingStatuses } from '@/hooks/useReadingProgress';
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
 */
export function ArticleProgressProvider({ slug, readingTime, children }: { slug: string; readingTime?: number; children: ReactNode }) {
  const slugs = useMemo(() => [slug], [slug]);
  const { state, retry, userId } = useReadingStatuses(slugs);

  if (state.kind === 'guest' || state.kind === 'loading' || !userId) {
    return <Context.Provider value={state.kind === 'loading' ? LOADING : GUEST}>{children}</Context.Provider>;
  }
  if (state.kind === 'error') {
    return <Context.Provider value={{ kind: 'error', retry }}>{children}</Context.Provider>;
  }
  return (
    // Keyed by account so a different reader starts from their own data.
    <Tracker key={`${userId}:${slug}`} slug={slug} readingTime={readingTime} initial={state.items[slug] ?? NOT_STARTED}>
      {children}
    </Tracker>
  );
}

function Tracker({ slug, readingTime, initial, children }: { slug: string; readingTime?: number; initial: ReadingStatus; children: ReactNode }) {
  const [status, setStatus] = useState<ReadingStatus>(initial);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [resumeFrom, setResumeFrom] = useState<number | null>(
    !initial.completed && initial.resumePercent >= 5 && initial.resumePercent <= 95 ? initial.resumePercent : null,
  );

  const statusRef = useLatest(status);
  const reached = useRef(initial.percent);
  const position = useRef(initial.resumePercent);
  const saved = useRef({ percent: initial.percent, resumePercent: initial.resumePercent });
  const markedUnreadThisVisit = useRef(false);

  const write = useCallback(
    async (input: { percent?: number; resumePercent?: number; completed?: boolean }, options: { keepalive?: boolean } = {}) => {
      const next = await saveReadingProgress(slug, input, options);
      saved.current = { percent: next.percent, resumePercent: next.resumePercent };
      return next;
    },
    [slug],
  );

  const setCompleted = useCallback(
    (completed: boolean) => {
      const previous = statusRef.current;
      if (!completed) markedUnreadThisVisit.current = true;
      const resumePercent = position.current;
      setStatus({ ...previous, completed, percent: completed ? 100 : resumePercent });
      if (!completed) reached.current = resumePercent;
      setSaving(true);
      setSaveError(null);
      write({ completed, resumePercent })
        .then((next) => setStatus(next))
        .catch(() => {
          setStatus(previous);
          setSaveError(completed ? 'Could not mark this complete. Try again.' : 'Could not mark this unread. Try again.');
        })
        .finally(() => setSaving(false));
    },
    [statusRef, write],
  );

  // Measure the article body only, and decide when a read counts as finished.
  useEffect(() => {
    const body = document.getElementById(ARTICLE_BODY_ID);
    const end = document.getElementById(ARTICLE_BODY_END_ID);
    if (!body || !end) return;

    let bodyOnScreen = false;
    let endOnScreen = false;
    let activeSeconds = 0;
    let endDwellSeconds = 0;
    let ticks = 0;
    let lastInteraction = Date.now();
    let frame = 0;
    let autoCompleting = false;

    const measure = () => {
      frame = 0;
      const rect = body.getBoundingClientRect();
      const next = measureBody({ top: rect.top, height: rect.height }, window.innerHeight);
      position.current = next.position;
      if (next.reached > reached.current) {
        reached.current = next.reached;
        setStatus((current) => (current.completed || next.reached <= current.percent ? current : { ...current, percent: next.reached }));
      }
    };
    const onScroll = () => {
      lastInteraction = Date.now();
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const onInteract = () => {
      lastInteraction = Date.now();
    };

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === body) bodyOnScreen = entry.isIntersecting;
        if (entry.target === end) endOnScreen = entry.isIntersecting;
      }
    });
    observer.observe(body);
    observer.observe(end);

    const flush = (keepalive = false) => {
      const percent = reached.current;
      const resumePercent = position.current;
      const changed = percent > saved.current.percent + 1 || Math.abs(resumePercent - saved.current.resumePercent) >= 3;
      if (!changed) return;
      saved.current = { percent: Math.max(percent, saved.current.percent), resumePercent };
      write({ percent, resumePercent }, { keepalive }).catch(() => {
        // A missed background save is retried on the next tick; nothing to show.
        saved.current = { percent: 0, resumePercent: -10 };
      });
    };

    const tick = () => {
      const visible = document.visibilityState === 'visible';
      if (visible && bodyOnScreen && Date.now() - lastInteraction < IDLE_AFTER_MS) activeSeconds += 1;
      endDwellSeconds = visible && endOnScreen ? endDwellSeconds + 1 : 0;
      ticks += 1;

      const current = statusRef.current;
      if (
        !autoCompleting &&
        shouldAutoComplete({ endDwellSeconds, activeSeconds, readingTimeMinutes: readingTime, markedUnreadThisVisit: markedUnreadThisVisit.current, completed: current.completed })
      ) {
        autoCompleting = true;
        write({ completed: true, resumePercent: position.current })
          .then((next) => setStatus(next))
          .catch(() => {
            autoCompleting = false;
          });
        return;
      }
      if (ticks % SAVE_EVERY_TICKS === 0 && visible) flush();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush(true);
    };
    const onPageHide = () => flush(true);

    frame = window.requestAnimationFrame(measure);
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
      flush(true);
    };
  }, [readingTime, statusRef, write]);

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
