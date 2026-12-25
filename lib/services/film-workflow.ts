import crypto from 'crypto';
import { z } from 'zod';

import SiteSetting from '@/lib/models/SiteSetting';
import { isManagedPrivateFile } from '@/lib/storage/files';

// The free "Tuesday" film workflow: readers give an email on /tuesday, confirm it, and get
// a personal link to /tuesday/download. The files are uploaded in the dashboard and stay in
// private storage. This repository is public, so they must never be committed here.

export const FILM_WORKFLOW_SOURCE = 'film-workflow';
export const FILM_FILE_KINDS = ['guide', 'code'] as const;
export type FilmFileKind = (typeof FILM_FILE_KINDS)[number];

const SETTINGS_KEY = 'filmWorkflowFiles';
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');

export const filmFileSchema = z.object({
  kind: z.enum(FILM_FILE_KINDS),
  url: z.string().max(1_000).refine((value) => isManagedPrivateFile(value), 'Upload the file here first'),
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().positive(),
});

const storedFileSchema = filmFileSchema.omit({ kind: true });
const storedFilesSchema = z.object({ guide: storedFileSchema.optional(), code: storedFileSchema.optional() });
export type FilmFiles = z.infer<typeof storedFilesSchema>;

export async function getFilmFiles(): Promise<FilmFiles> {
  const doc = await SiteSetting.findOne({ key: SETTINGS_KEY }).lean();
  const parsed = storedFilesSchema.safeParse(doc?.value);
  return parsed.success ? parsed.data : {};
}

export async function saveFilmFile({ kind, ...file }: z.infer<typeof filmFileSchema>) {
  await SiteSetting.updateOne({ key: SETTINGS_KEY }, { $set: { [`value.${kind}`]: file } }, { upsert: true });
}

/** Sign-ups open only when both files are there to send. */
export const filmFilesReady = (files: FilmFiles) => Boolean(files.guide && files.code);

function signingKey() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET is required to sign download links');
  return crypto.createHash('sha256').update(`film-workflow:${secret}`).digest();
}

const sign = (subscriberId: string) => crypto.createHmac('sha256', signingKey()).update(subscriberId).digest('hex');

/** The reader's personal page. It carries their record id, never their email. */
export function filmDownloadPageUrl(subscriberId: string) {
  return `${APP_URL}/tuesday/download?r=${subscriberId}&t=${sign(subscriberId)}`;
}

export function isValidFilmLink(subscriberId: string | null | undefined, token: string | null | undefined) {
  if (!subscriberId || !token || !/^[a-f\d]{24}$/i.test(subscriberId) || !/^[a-f\d]{64}$/i.test(token)) return false;
  return crypto.timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(sign(subscriberId), 'hex'));
}
