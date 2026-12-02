/**
 * Pure helpers for article reading progress, shared by the API and the
 * article page so the rules can be tested without a browser or a database.
 */

export type ReadingStatus = {
  /** Furthest point reached in the article body, 0–100. */
  percent: number;
  /** Where the reader last was in the article body, 0–100. */
  resumePercent: number;
  completed: boolean;
};

export type ReadingProgressInput = {
  percent?: number;
  resumePercent?: number;
  completed?: boolean;
};

const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)));

/**
 * Mongo update for one progress write.
 * - percent only moves forward ($max), so a reload or scrolling back up never
 *   lowers it;
 * - completed: true (Mark complete or a finished read) sets completedAt and
 *   fills the bar;
 * - completed: false (Mark unread) is a full reset: no completion, 0% read and
 *   no resume point, whatever else the request says. The reader's scroll
 *   position when they pressed it (usually below the article) never counts.
 */
export function buildProgressUpdate(input: ReadingProgressInput, now: Date) {
  const set: Record<string, unknown> = {};
  const max: Record<string, number> = {};

  if (input.completed === false) {
    return { $set: { completedAt: null, percent: 0, resumePercent: 0, resetAt: now } };
  }

  if (typeof input.resumePercent === 'number') set.resumePercent = clamp(input.resumePercent);

  if (input.completed === true) {
    set.completedAt = now;
    max.percent = 100;
  } else if (typeof input.percent === 'number') {
    max.percent = clamp(input.percent);
  }

  const update: Record<string, unknown> = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(max).length) update.$max = max;
  return update;
}

export function toReadingStatus(
  row: { percent?: number | null; resumePercent?: number | null; completedAt?: Date | string | null } | null,
): ReadingStatus {
  return {
    percent: clamp(row?.percent ?? 0),
    resumePercent: clamp(row?.resumePercent ?? 0),
    completed: Boolean(row?.completedAt),
  };
}

/**
 * How far through the article body the reader is, from the body's box and the
 * viewport. `reached` counts the body that has passed the bottom of the screen
 * (what has been on screen); `position` is where the top of the screen is,
 * which is where a resume should scroll back to.
 */
export function measureBody(body: { top: number; height: number }, viewportHeight: number) {
  if (body.height <= 0) return { reached: 0, position: 0 };
  const reached = ((viewportHeight - body.top) / body.height) * 100;
  const position = (-body.top / body.height) * 100;
  return { reached: clamp(reached), position: clamp(position) };
}

/**
 * Seconds of foreground reading, with the body on screen, needed before
 * reaching the end can count as finishing: a third of the article's reading
 * time, at least 20 seconds and at most 3 minutes. Flicking straight to the
 * end never gets there.
 */
export function minimumReadingSeconds(readingTimeMinutes?: number) {
  const minutes = readingTimeMinutes && readingTimeMinutes > 0 ? readingTimeMinutes : 3;
  return Math.min(180, Math.max(20, Math.round((minutes * 60) / 3)));
}

/** Seconds in a row the end of the body must stay on a visible screen to count. */
export const END_DWELL_SECONDS = 4;

/**
 * Whether a read should be recorded as finished. All must hold: the end of the
 * body has been on a visible screen for END_DWELL_SECONDS in a row, the reader
 * has spent the minimum foreground time with the body on screen, and they
 * haven't pressed Mark unread during this visit (their choice wins).
 */
export function shouldAutoComplete(input: {
  endDwellSeconds: number;
  activeSeconds: number;
  readingTimeMinutes?: number;
  markedUnreadThisVisit: boolean;
  completed: boolean;
}) {
  if (input.completed || input.markedUnreadThisVisit) return false;
  return (
    input.endDwellSeconds >= END_DWELL_SECONDS &&
    input.activeSeconds >= minimumReadingSeconds(input.readingTimeMinutes)
  );
}

export const READING_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,199}$/i;
