import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { LearnerAccessError, requireAuthenticatedSession } from '@/lib/auth/learner';
import { consumeRateLimit } from '@/lib/auth/security';
import { getReadingStatuses, updateReadingProgress } from '@/lib/services/reading-progress';
import { READING_SLUG_PATTERN } from '@/lib/utils/reading-progress';
import { signReadingToken, verifyReadingToken } from '@/lib/utils/reading-progress-token';

export const dynamic = 'force-dynamic';

// Per-account data: never let a shared cache keep it.
const PRIVATE = { 'Cache-Control': 'private, no-store' };
const MAX_SLUGS = 60;

const percentSchema = z.number().finite().min(0).max(100);
const updateSchema = z
  .object({
    slug: z.string().trim().regex(READING_SLUG_PATTERN),
    percent: percentSchema.optional(),
    resumePercent: percentSchema.optional(),
    completed: z.boolean().optional(),
    /** From the GET: binds this write to the account the page loaded as. */
    writeToken: z.string().min(16).max(128),
    /** From the GET: server time the page loaded its progress. */
    openedAt: z.string().datetime().optional(),
  })
  .strict()
  .refine(
    (value) => value.percent !== undefined || value.resumePercent !== undefined || value.completed !== undefined,
    { message: 'Nothing to update.' },
  );

function secret() {
  const value = process.env.NEXTAUTH_SECRET;
  if (!value) throw new Error('NEXTAUTH_SECRET is not set');
  return value;
}

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof LearnerAccessError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode, headers: PRIVATE });
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500, headers: PRIVATE });
}

/**
 * GET ?slug=a&slug=b: the signed-in reader's own progress on those articles,
 * plus a write token for this account and the server time. Guests get 401.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await requireAuthenticatedSession();
    const slugs = Array.from(new Set(request.nextUrl.searchParams.getAll('slug').map((slug) => slug.trim())));
    if (!slugs.length || slugs.length > MAX_SLUGS || !slugs.every((slug) => READING_SLUG_PATTERN.test(slug))) {
      return NextResponse.json({ error: `Send 1 to ${MAX_SLUGS} article slugs.` }, { status: 400, headers: PRIVATE });
    }
    const items = await getReadingStatuses(session.user.id, slugs);
    return NextResponse.json(
      { items, writeToken: signReadingToken(session.user.id, secret()), openedAt: new Date().toISOString() },
      { headers: PRIVATE },
    );
  } catch (error) {
    return errorResponse(error, 'Unable to load reading progress.');
  }
}

/**
 * PUT { slug, percent?, resumePercent?, completed?, writeToken, openedAt? }:
 * records progress for the signed-in reader. The account always comes from the
 * session; the token only has to match it (else 409 and nothing is written), so
 * a page that loaded as another account can't save here. Guests get 401.
 */
export async function PUT(request: NextRequest) {
  try {
    const session = await requireAuthenticatedSession();
    const input = updateSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json({ error: 'Invalid progress update.' }, { status: 400, headers: PRIVATE });
    }
    if (!verifyReadingToken(input.data.writeToken, session.user.id, secret())) {
      return NextResponse.json(
        { error: 'You are signed in to a different account now. Reload the page.' },
        { status: 409, headers: PRIVATE },
      );
    }

    const limit = await consumeRateLimit({
      scope: 'reading-progress',
      identifier: session.user.id,
      limit: 300,
      windowSeconds: 60 * 60,
    });
    if (!limit.allowed) {
      return NextResponse.json({ error: 'Too many updates. Try again later.' }, { status: 429, headers: PRIVATE });
    }

    const { slug, percent, resumePercent, completed, openedAt } = input.data;
    const status = await updateReadingProgress(
      session.user.id,
      slug,
      { percent, resumePercent, completed },
      openedAt ? new Date(openedAt) : undefined,
    );
    if (!status) return NextResponse.json({ error: 'Article not found.' }, { status: 404, headers: PRIVATE });
    return NextResponse.json({ status }, { headers: PRIVATE });
  } catch (error) {
    return errorResponse(error, 'Unable to save reading progress.');
  }
}
