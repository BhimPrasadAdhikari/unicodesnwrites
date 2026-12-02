'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';

import type { ReadingProgressInput, ReadingStatus } from '@/lib/utils/reading-progress';

export type ReadingStatusesState =
  | { kind: 'guest' }
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; items: Record<string, ReadingStatus>; writeToken?: string; openedAt?: string };

const API = '/api/reading-progress';
const EMPTY: ReadingStatusesState = { kind: 'ready', items: {} };

/**
 * The signed-in reader's progress on a set of articles. Guests (and the moment
 * before the session is known) get `guest`, and nothing is requested or stored
 * for them; `loading` only ever means a signed-in reader's data is on its way. Results are tied to the account they were fetched for, so
 * after a sign-out or a switch of account the old reader's progress is never
 * shown.
 */
export function useReadingStatuses(slugs: string[]) {
  const { data: session, status } = useSession();
  const userId = status === 'authenticated' ? session?.user?.id ?? null : null;
  const key = slugs.slice(0, 60).join('|');
  const [attempt, setAttempt] = useState(0);
  const requestKey = userId && key ? `${userId}#${attempt}#${key}` : null;
  const [result, setResult] = useState<{ requestKey: string; state: ReadingStatusesState } | null>(null);

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    const query = requestKey.split('#')[2].split('|').map((slug) => `slug=${encodeURIComponent(slug)}`).join('&');
    fetch(`${API}?${query}`, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) return setResult({ requestKey, state: { kind: 'guest' } });
        if (!response.ok) throw new Error(String(response.status));
        const data = (await response.json()) as { items?: Record<string, ReadingStatus>; writeToken?: string; openedAt?: string };
        setResult({ requestKey, state: { kind: 'ready', items: data.items ?? {}, writeToken: data.writeToken, openedAt: data.openedAt } });
      })
      .catch((error) => {
        if ((error as Error).name !== 'AbortError') setResult({ requestKey, state: { kind: 'error' } });
      });
    return () => controller.abort();
  }, [requestKey]);

  let state: ReadingStatusesState;
  // Until the session is known, show nothing: a guest must never see progress UI, not even briefly.
  if (!userId) state = { kind: 'guest' };
  else if (!requestKey) state = EMPTY;
  else state = result?.requestKey === requestKey ? result.state : { kind: 'loading' };

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const update = useCallback((slug: string, next: ReadingStatus) => {
    setResult((previous) =>
      previous && previous.state.kind === 'ready'
        ? { ...previous, state: { ...previous.state, items: { ...previous.state.items, [slug]: next } } }
        : previous,
    );
  }, []);

  return { state, retry, update, userId };
}

export class ProgressWriteError extends Error {
  constructor(public status: number) {
    super(String(status));
  }
}

/**
 * Sends one progress write for the signed-in reader. `account` is the write
 * token and load time the page got with its progress; the server refuses the
 * write (409) if the browser is now signed in as someone else.
 * `keepalive` lets the request finish while the page closes.
 */
export async function saveReadingProgress(
  slug: string,
  input: ReadingProgressInput,
  account: { writeToken: string; openedAt?: string },
  options: { keepalive?: boolean } = {},
) {
  const response = await fetch(API, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    keepalive: options.keepalive,
    body: JSON.stringify({ slug, ...input, writeToken: account.writeToken, openedAt: account.openedAt }),
  });
  if (!response.ok) throw new ProgressWriteError(response.status);
  const data = (await response.json()) as { status: ReadingStatus };
  return data.status;
}

/** Latest value in a ref, for event handlers and timers that shouldn't re-subscribe. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
