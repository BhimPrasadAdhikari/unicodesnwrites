import type { UpdateQuery } from 'mongoose';

import { connectDB } from '@/lib/db/connection';
import { Post } from '@/lib/models/Post';
import ReadingProgress, { type IReadingProgress } from '@/lib/models/ReadingProgress';
import { livePostFilter } from '@/lib/utils/post-visibility';
import {
  buildProgressUpdate,
  toReadingStatus,
  type ReadingProgressInput,
  type ReadingStatus,
} from '@/lib/utils/reading-progress';

/**
 * The signed-in reader's progress on the given live articles, keyed by slug.
 * A slug with no entry hasn't been started. Always scoped to `userId`, which
 * callers take from the session, never from the request.
 */
export async function getReadingStatuses(userId: string, slugs: string[]): Promise<Record<string, ReadingStatus>> {
  if (!slugs.length) return {};
  await connectDB();
  const posts = await Post.find({ slug: { $in: slugs }, ...livePostFilter() }).select('_id slug').lean();
  if (!posts.length) return {};
  const slugById = new Map(posts.map((post) => [String(post._id), post.slug]));
  const rows = await ReadingProgress.find({ user: userId, post: { $in: posts.map((post) => post._id) } })
    .select('post percent resumePercent completedAt')
    .lean();
  const statuses: Record<string, ReadingStatus> = {};
  for (const row of rows) {
    const slug = slugById.get(String(row.post));
    if (slug) statuses[slug] = toReadingStatus(row);
  }
  return statuses;
}

/**
 * Records progress for the signed-in reader on one live article. Returns null
 * if the article isn't live.
 *
 * `openedAt` is when the reader's page loaded its progress (server time, from
 * the GET). A plain progress write from a page opened before the last Mark
 * unread is stale (another tab, or a save already on its way) and is ignored,
 * so it can't undo the reset. Mark complete and Mark unread always apply.
 */
export async function updateReadingProgress(
  userId: string,
  slug: string,
  input: ReadingProgressInput,
  openedAt?: Date,
): Promise<ReadingStatus | null> {
  await connectDB();
  const post = await Post.findOne({ slug, ...livePostFilter() }).select('_id').lean();
  if (!post) return null;

  const update = buildProgressUpdate(input, new Date()) as UpdateQuery<IReadingProgress>;
  const key = { user: userId, post: post._id };
  const progressOnly = input.completed === undefined;
  const filter =
    progressOnly && openedAt
      ? { ...key, $or: [{ resetAt: { $exists: false } }, { resetAt: null }, { resetAt: { $lte: openedAt } }] }
      : key;
  const write = () => ReadingProgress.findOneAndUpdate(filter, update, { upsert: true, new: true }).lean();

  let row;
  try {
    row = await write();
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    // Either two first writes raced to insert the row (retry as an update), or
    // the row exists but was reset after this page opened (stale: leave it).
    try {
      row = await write();
    } catch (retryError) {
      if ((retryError as { code?: number }).code !== 11000 || !progressOnly) throw retryError;
      row = await ReadingProgress.findOne(key).lean();
    }
  }
  return toReadingStatus(row);
}
