import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import { LearnerAccessError, requireAuthenticatedSession } from '@/lib/auth/learner';
import { consumeRateLimit } from '@/lib/auth/security';
import { getReadingStatuses, updateReadingProgress } from '@/lib/services/reading-progress';
import { READING_SLUG_PATTERN } from '@/lib/utils/reading-progress';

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
  })
  .strict()
  .refine(
    (value) => value.percent !== undefined || value.resumePercent !== undefined || value.completed !== undefined,
    { message: 'Nothing to update.' },
  );

function errorResponse(error: unknown, fallback: string) {
  if (error instanceof LearnerAccessError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode, headers: PRIVATE });
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500, headers: PRIVATE });
}

/** GET ?slug=a&slug=b: the signed-in reader's own progress on those articles. Guests get 401. */
export async function GET(request: NextRequest) {
  try {
    const session = await requireAuthenticatedSession();
    const slugs = Array.from(new Set(request.nextUrl.searchParams.getAll('slug').map((slug) => slug.trim())));
    if (!slugs.length || slugs.length > MAX_SLUGS || !slugs.every((slug) => READING_SLUG_PATTERN.test(slug))) {
      return NextResponse.json({ error: `Send 1 to ${MAX_SLUGS} article slugs.` }, { status: 400, headers: PRIVATE });
    }
    const items = await getReadingStatuses(session.user.id, slugs);
    return NextResponse.json({ items }, { headers: PRIVATE });
  } catch (error) {
    return errorResponse(error, 'Unable to load reading progress.');
  }
}

/**
 * PUT { slug, percent?, resumePercent?, completed? }: records progress for the
 * signed-in reader. The account always comes from the session; the body can't
 * name a user. Guests get 401 and nothing is stored.
 */
export async function PUT(request: NextRequest) {
  try {
    const session = await requireAuthenticatedSession();
    const input = updateSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) {
      return NextResponse.json({ error: 'Invalid progress update.' }, { status: 400, headers: PRIVATE });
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

    const { slug, ...progress } = input.data;
    const status = await updateReadingProgress(session.user.id, slug, progress);
    if (!status) return NextResponse.json({ error: 'Article not found.' }, { status: 404, headers: PRIVATE });
    return NextResponse.json({ status }, { headers: PRIVATE });
  } catch (error) {
    return errorResponse(error, 'Unable to save reading progress.');
  }
}
