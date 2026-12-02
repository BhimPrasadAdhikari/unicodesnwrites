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

/** Records progress for the signed-in reader on one live article. Returns null if the article isn't live. */
export async function updateReadingProgress(
  userId: string,
  slug: string,
  input: ReadingProgressInput,
): Promise<ReadingStatus | null> {
  await connectDB();
  const post = await Post.findOne({ slug, ...livePostFilter() }).select('_id').lean();
  if (!post) return null;
  const update = buildProgressUpdate(input, new Date()) as UpdateQuery<IReadingProgress>;
  const write = () =>
    ReadingProgress.findOneAndUpdate({ user: userId, post: post._id }, update, { upsert: true, new: true }).lean();
  let row;
  try {
    row = await write();
  } catch (error) {
    // Two first writes can race to insert the row; the loser retries as an update.
    if ((error as { code?: number }).code !== 11000) throw error;
    row = await write();
  }
  return toReadingStatus(row);
}
