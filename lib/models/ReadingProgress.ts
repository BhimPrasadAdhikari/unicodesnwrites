import mongoose, { Document, Model, Schema } from 'mongoose';

/**
 * One signed-in reader's progress through one article. Only accounts get a
 * row: guests are never tracked. `percent` is how far through the article
 * body the reader has got, `resumePercent` where they last were, and
 * `completedAt` is set when they finish (or press Mark complete) and cleared
 * by Mark unread.
 */
export interface IReadingProgress extends Document {
  user: mongoose.Types.ObjectId;
  post: mongoose.Types.ObjectId;
  percent?: number;
  resumePercent?: number;
  completedAt?: Date | null;
  /** Last Mark unread. Progress from a page opened before it is ignored. */
  resetAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReadingProgressSchema = new Schema<IReadingProgress>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
  percent: { type: Number, min: 0, max: 100 },
  resumePercent: { type: Number, min: 0, max: 100 },
  completedAt: { type: Date },
  resetAt: { type: Date },
}, { timestamps: true });

ReadingProgressSchema.index({ user: 1, post: 1 }, { unique: true });

const ReadingProgress: Model<IReadingProgress> =
  (mongoose.models.ReadingProgress as Model<IReadingProgress>) ||
  mongoose.model<IReadingProgress>('ReadingProgress', ReadingProgressSchema);

export default ReadingProgress;
