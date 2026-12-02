/**
 * Seeds a THROWAWAY preview database with the site's real published content, read only
 * from the live site's public GET endpoints (no credentials, nothing written to production).
 *
 * Used by .github/workflows/preview-screens.yml so a CI build can render public pages with
 * real articles, series, products and the published course.
 *
 * - Refuses to run unless MONGODB_URI points at 127.0.0.1/localhost.
 * - Posts and series keep their production _ids, so series links and parts line up.
 * - Courses come from the repo's content/courses folders (the course API only exposes cards).
 * - The video series is seeded separately by scripts/seed-video-series.ts --apply.
 *
 * Usage: MONGODB_URI=mongodb://127.0.0.1:27017/preview npx tsx scripts/preview/seed-from-public.ts
 */
import fs from 'node:fs';
import path from 'node:path';

import mongoose from 'mongoose';

import { loadCourseFolder } from '../course-content/load';

const SOURCE = (process.env.PREVIEW_SOURCE_URL || 'https://www.unicodesnwrites.tech').replace(/\/$/, '');
const URI = process.env.MONGODB_URI || '';

async function getJson<T>(pathname: string): Promise<T> {
  const res = await fetch(SOURCE + pathname, { headers: { accept: 'application/json', 'user-agent': 'unicodesnwrites-preview-seed' } });
  if (!res.ok) throw new Error(`GET ${pathname} -> ${res.status}`);
  return (await res.json()) as T;
}

const oid = (value?: string | null) => (value && /^[a-f\d]{24}$/i.test(value) ? new mongoose.Types.ObjectId(value) : new mongoose.Types.ObjectId());
const date = (value?: string | null) => (value ? new Date(value) : new Date());

type ApiPost = Record<string, any> & { _id: string; slug: string; seriesId?: string | { _id: string } | null };
type ApiProduct = Record<string, any> & { _id: string; slug: string };

async function main() {
  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(URI)) {
    throw new Error('Refusing to seed: MONGODB_URI must point at a local throwaway database (127.0.0.1/localhost).');
  }
  await mongoose.connect(URI);
  const db = mongoose.connection.db!;
  console.log(`Seeding ${db.databaseName} from ${SOURCE}`);

  // Author for posts, products and the course. No password that can sign in.
  const authorId = new mongoose.Types.ObjectId();
  await db.collection('users').deleteMany({ email: 'preview-author@example.test' });
  await db.collection('users').insertOne({
    _id: authorId,
    email: 'preview-author@example.test',
    password: '!preview-no-login',
    name: 'Bhim Prasad Adhikari',
    role: 'admin',
    emailVerified: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // Posts (the public list includes full content).
  const posts: ApiPost[] = [];
  for (let page = 1; page < 20; page += 1) {
    const data = await getJson<{ posts: ApiPost[]; pagination?: { pages?: number; totalPages?: number } }>(`/api/posts?limit=50&page=${page}`);
    posts.push(...data.posts);
    const pages = data.pagination?.pages ?? data.pagination?.totalPages ?? 1;
    if (page >= pages || data.posts.length === 0) break;
  }

  // Series (keep production ids so post.seriesId matches).
  const { series } = await getJson<{ series: Array<Record<string, any>> }>('/api/series');
  await db.collection('series').deleteMany({});
  if (series.length) {
    await db.collection('series').insertMany(
      series.map((s) => ({
        _id: oid(s._id),
        title: s.title,
        slug: s.slug,
        description: s.description,
        coverImage: s.coverImage,
        published: true,
        createdAt: date(s.createdAt),
        updatedAt: date(s.updatedAt),
      })),
    );
  }

  await db.collection('posts').deleteMany({});
  if (posts.length) {
    await db.collection('posts').insertMany(
      posts.map((p) => ({
        _id: oid(p._id),
        title: p.title,
        slug: p.slug,
        content: p.content || p.excerpt || p.title,
        excerpt: p.excerpt || '',
        coverImage: p.coverImage,
        category: p.category || '',
        tags: p.tags || [],
        published: true,
        publishedAt: date(p.publishedAt || p.createdAt),
        trashedAt: null,
        author: authorId,
        views: p.views || 0,
        readingTime: p.readingTime,
        seoTitle: p.seoTitle,
        seoDescription: p.seoDescription,
        seoKeywords: p.seoKeywords || [],
        ...(p.seriesId ? { seriesId: oid(typeof p.seriesId === 'string' ? p.seriesId : p.seriesId._id), seriesPart: p.seriesPart } : {}),
        createdAt: date(p.createdAt),
        updatedAt: date(p.updatedAt),
      })),
    );
  }

  // Products. The public list has no long description or file fields; fill placeholders
  // (no real file is ever referenced, so downloads cannot work in the preview).
  const products = await getJson<ApiProduct[]>('/api/products');
  await db.collection('products').deleteMany({});
  if (products.length) {
    await db.collection('products').insertMany(
      products.map((p) => ({
        _id: oid(p._id),
        title: p.title,
        slug: p.slug,
        shortDescription: p.shortDescription,
        longDescription: p.longDescription || p.shortDescription,
        price: p.price,
        currency: p.currency || 'INR',
        productType: p.productType,
        category: p.category,
        tags: p.tags || [],
        thumbnailImage: p.thumbnailImage,
        previewImages: p.previewImages || [],
        licenseType: p.licenseType,
        fileUrl: 'preview://no-file',
        fileName: 'preview.zip',
        fileSize: 1,
        fileSizeDisplay: '—',
        version: '1.0',
        published: true,
        featured: Boolean(p.featured),
        totalSales: 0,
        totalRevenue: 0,
        views: 0,
        author: authorId,
        createdAt: date(p.createdAt),
        updatedAt: date(p.updatedAt),
      })),
    );
  }

  // Projects (often empty on production).
  const projects = await getJson<Array<Record<string, any>>>('/api/projects').catch(() => []);
  await db.collection('projects').deleteMany({});
  if (Array.isArray(projects) && projects.length) {
    await db.collection('projects').insertMany(projects.map((p) => ({ ...p, _id: oid(p._id), published: true, createdAt: date(p.createdAt), updatedAt: date(p.updatedAt) })));
  }

  // Published courses: build from the repo's content folders for every slug the live API lists.
  const { courses } = await getJson<{ courses: Array<{ slug: string }> }>('/api/courses');
  await db.collection('courses').deleteMany({});
  const root = process.cwd();
  for (const { slug } of courses) {
    if (!fs.existsSync(path.join(root, 'content', 'courses', slug))) {
      console.warn(`  course ${slug}: no content folder in the repo, skipped`);
      continue;
    }
    const input = loadCourseFolder(root, slug) as Record<string, any>;
    for (const courseModule of input.modules) for (const lesson of courseModule.lessons) lesson.published = true;
    const { default: Course } = await import('../../lib/models/Course');
    await Course.create({ ...input, status: 'published', publishedAt: new Date(), revision: 1, author: authorId });
  }

  const standalone = posts.find((p) => !p.seriesId);
  const inSeries = posts.filter((p) => p.seriesId).sort((a, b) => (b.seriesPart || 0) - (a.seriesPart || 0));
  console.log(`Seeded: ${posts.length} posts, ${series.length} series, ${products.length} products, ${Array.isArray(projects) ? projects.length : 0} projects, ${courses.length} courses listed`);
  console.log(`  standalone article: ${standalone?.slug ?? 'none'}`);
  console.log(`  last installment:   ${inSeries[0]?.slug ?? 'none'}`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
