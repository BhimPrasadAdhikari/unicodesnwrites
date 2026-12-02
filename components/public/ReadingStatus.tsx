'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';

import { useReadingStatuses, type ReadingStatusesState } from '@/hooks/useReadingProgress';

const Context = createContext<ReadingStatusesState>({ kind: 'guest' });

/**
 * Loads the signed-in reader's progress for the articles on a list page in one
 * request, for the badges and series summary below. Guests get nothing: no
 * request, no badges.
 */
export function ReadingStatusProvider({ slugs, children }: { slugs: string[]; children: ReactNode }) {
  const stableSlugs = useMemo(() => Array.from(new Set(slugs)), [slugs]);
  const { state } = useReadingStatuses(stableSlugs);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}

/** Small "Read" / "N% read" tag on an article card. Renders nothing for guests or unstarted articles. */
export function ReadingStatusBadge({ slug }: { slug: string }) {
  const state = useContext(Context);
  if (state.kind !== 'ready') return null;
  const status = state.items[slug];
  if (!status) return null;
  if (status.completed) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-success/10 px-1.5 py-0.5 font-sans text-[12px] font-medium tracking-normal text-success" data-reading-status="completed">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Read
      </span>
    );
  }
  if (status.percent < 1) return null;
  return (
    <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-sans text-[12px] font-medium tracking-normal text-muted-foreground" data-reading-status="in-progress">
      {status.percent}% read
    </span>
  );
}

/** Series page summary of how many parts the signed-in reader has finished. */
export function SeriesProgressSummary({ postSlugs }: { postSlugs: string[] }) {
  const state = useContext(Context);
  if (state.kind === 'guest') return null;
  if (state.kind === 'loading') {
    return <div role="status" aria-busy="true" className="mt-6 h-[92px] rounded-xl border border-border bg-card" aria-label="Loading your series progress" />;
  }
  if (state.kind === 'error') {
    return <p role="status" className="mt-6 text-sm text-muted-foreground">Your series progress couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  const completedCount = postSlugs.filter((slug) => state.items[slug]?.completed).length;
  const percent = postSlugs.length ? Math.round((completedCount / postSlugs.length) * 100) : 0;

  return (
    <div className="mt-6 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-eyebrow text-primary">Your progress</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {completedCount} of {postSlugs.length} parts completed
          </p>
        </div>
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-background font-mono text-sm text-foreground">
          {percent}%
        </div>
      </div>
      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
