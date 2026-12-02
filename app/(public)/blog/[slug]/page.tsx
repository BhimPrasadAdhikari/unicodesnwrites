import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import ShareAndCite from '@/components/public/ShareAndCite';
import { connectDB } from '@/lib/db/connection';
import { Post, IPost } from '@/lib/models/Post';
import { Series } from '@/lib/models/Series';
import { User } from '@/lib/models/User';
import BlogContent from '@/components/public/BlogContent';
import BlogReadingProgress from '@/components/public/BlogReadingProgress';
import AnalyticsTracker from '@/components/analytics/AnalyticsTracker';
import { Metadata } from 'next';
import Image from 'next/image';
import { format } from 'date-fns';
import BlogPostEndCTA from '@/components/public/BlogPostEndCTA';
import PostComments from '@/components/public/PostComments';
import RelatedPosts from '@/components/public/RelatedPosts';
import ArticleSummaryCard from '@/components/public/ArticleSummaryCard';
import BlogTableOfContents from '@/components/public/BlogTableOfContents';
import BlogPromptNavigator from '@/components/public/BlogPromptNavigator';
import Link from 'next/link';
import { extractMarkdownHeadings } from '@/lib/utils/toc-headings';
import { siteConfig } from '@/lib/config/site.config';
import { livePostFilter } from '@/lib/utils/post-visibility';
import { ArticleVideoCard } from '@/components/public/ArticleVideoCard';
import { ArticleNextSection } from '@/components/public/ArticleNextSection';
import { listPublishedVideoSeries } from '@/lib/services/video-series';
import { findPartForPost, isPartReleased, videoSeriesPath } from '@/lib/utils/video-series';
import { splitWatchItSection } from '@/lib/utils/article-video';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  await connectDB();
  const post = await Post.findOne({ slug, ...livePostFilter() }).lean() as unknown as IPost;

  if (!post) {
    return {
      title: 'Post Not Found',
    };
  }

  return {
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.excerpt,
    keywords: post.seoKeywords,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      type: 'article',
      url: `/blog/${post.slug}`,
      title: post.title,
      description: post.excerpt,
      images: [post.coverImage || `/og/post/${post.slug}`],
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt?.toISOString(),
      authors: [siteConfig.author.name],
      tags: post.tags,
    },
    twitter: { card: 'summary_large_image', title: post.title, description: post.excerpt, images: [post.coverImage || `/og/post/${post.slug}`] },
    // Google Scholar and reference managers read these.
    other: {
      citation_title: post.title,
      citation_author: siteConfig.author.name,
      ...(post.publishedAt ? { citation_publication_date: format(new Date(post.publishedAt), 'yyyy/MM/dd') } : {}),
      citation_journal_title: siteConfig.name,
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await connectDB();
  
  const post = await Post.findOne({ slug, ...livePostFilter() })
    .populate({
      path: 'author',
      model: User,
      select: 'name'
    })
    .lean() as unknown as IPost;

  if (!post) {
    notFound();
  }

  // Count human page loads only: skip crawlers and router prefetches.
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get('user-agent') || '';
  const isPrefetch = requestHeaders.get('next-router-prefetch') === '1' || requestHeaders.get('purpose') === 'prefetch';
  const countView = !isPrefetch && !/bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless/i.test(userAgent);
  if (countView) {
    await Post.updateOne({ _id: post._id }, { $inc: { views: 1 } }, { timestamps: false });
  }

  const authorName = post.author && typeof post.author === 'object' && 'name' in post.author && post.author.name
    ? post.author.name
    : 'Author';

  // ── Series data (only when post is part of a series) ──────────────────────
  let seriesData: {
    title: string;
    slug: string;
    totalParts: number;
    currentPart: number;
    prevPost: { slug: string; title: string } | null;
    nextPost: { slug: string; title: string } | null;
    postSlugs: string[];
  } | null = null;

  if (post.seriesId) {
    const postSeriesIdStr = post.seriesId.toString();

    // Older posts may hold seriesId as a string, so match both forms.
    const [series, siblingPosts] = await Promise.all([
      Series.findById(post.seriesId).lean(),
      Post.find({ ...livePostFilter(), seriesId: { $in: [post.seriesId, postSeriesIdStr] } })
        .sort({ seriesPart: 1 })
        .select('slug title seriesPart seriesId')
        .lean() as unknown as Promise<IPost[]>,
    ]);

    if (series && siblingPosts.length > 0) {
      const currentIndex = siblingPosts.findIndex((p) => p.slug === slug);
      const currentPart = post.seriesPart ?? currentIndex + 1;
      seriesData = {
        title: series.title,
        slug: series.slug,
        totalParts: siblingPosts.length,
        currentPart,
        prevPost: currentIndex > 0
          ? { slug: siblingPosts[currentIndex - 1].slug, title: siblingPosts[currentIndex - 1].title }
          : null,
        nextPost: currentIndex < siblingPosts.length - 1
          ? { slug: siblingPosts[currentIndex + 1].slug, title: siblingPosts[currentIndex + 1].title }
          : null,
        postSlugs: siblingPosts.map((item) => item.slug),
      };
    }
  }

  const { body: articleBody, videoId: watchItVideoId, videoTitle: watchItVideoTitle } = splitWatchItSection(post.content || '');
  const tocHeadings = extractMarkdownHeadings(articleBody);
  const videoSeriesList = await listPublishedVideoSeries();
  const now = new Date();
  // The article's own video: the one its "Watch it" section links to, matched to
  // its video series when it belongs to one; otherwise the keyword match.
  const linkedVideo = watchItVideoId
    ? videoSeriesList
        .flatMap((series) => series.parts.map((part) => ({ series, part })))
        .find(({ part }) => part.videoId === watchItVideoId && isPartReleased(part, now)) ?? null
    : null;
  const relatedVideo = linkedVideo ?? (watchItVideoId ? null : findPartForPost(videoSeriesList, {
    title: post.title,
    tags: Array.isArray(post.tags) ? post.tags : [],
    excerpt: post.excerpt,
  }, now));
  const articleVideo = relatedVideo
    ? {
        videoId: relatedVideo.part.videoId,
        title: `Part ${relatedVideo.part.part}: ${relatedVideo.part.title}`,
        seriesTitle: relatedVideo.series.title,
        seriesHref: videoSeriesPath(relatedVideo.series.slug),
      }
    : watchItVideoId
      ? { videoId: watchItVideoId, title: watchItVideoTitle || post.title }
      : null;
  // The video part that follows this article's video, if it is already out.
  const nextVideo = relatedVideo
    ? (() => {
        const parts = [...relatedVideo.series.parts].sort((a, b) => a.part - b.part);
        const following = parts.find((part) => part.part > relatedVideo.part.part);
        return following && isPartReleased(following, now)
          ? { videoId: following.videoId, title: `Part ${following.part}: ${following.title}`, seriesTitle: relatedVideo.series.title, href: videoSeriesPath(relatedVideo.series.slug) }
          : null;
      })()
    : null;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    url: `https://${siteConfig.domain}/blog/${post.slug}`,
    image: post.coverImage || `https://${siteConfig.domain}/og/post/${post.slug}`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': `https://${siteConfig.domain}/blog/${post.slug}` },
    articleSection: post.category,
    wordCount: post.content ? post.content.split(/\s+/).length : undefined,
    datePublished: post.publishedAt?.toISOString(),
    dateModified: post.updatedAt?.toISOString(),
    author: { '@type': 'Person', name: authorName, url: `https://${siteConfig.domain}/about` },
    publisher: { '@type': 'Person', name: siteConfig.author.name, url: `https://${siteConfig.domain}/about` },
    keywords: post.tags?.join(', '),
    inLanguage: 'en',
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <section className="w-full px-6 pb-16 pt-8 sm:pt-12 md:px-8 lg:px-10 xl:px-12">
        <BlogTableOfContents headings={tocHeadings} variant="mobile" />
        <div className="relative mx-auto flex w-full max-w-[820px]">
          {/* Scrollable fixed-height Table of Contents — positioned vertically centered just left of the blog content */}
          <aside className="hidden xl:block absolute right-full mr-6 2xl:mr-10 top-0 h-full pointer-events-none">
            <div className="sticky top-1/2 -translate-y-1/2 pointer-events-auto">
              <BlogPromptNavigator headings={tocHeadings} />
            </div>
          </aside>

          <article id="blog-post-shell" className="mx-auto min-w-0 max-w-[820px] flex-1">
            <AnalyticsTracker
              event="blog_view"
              metadata={{
                postId: post._id.toString(),
                title: post.title,
                category: post.category,
              }}
            />

            {/* Header: title and summary only; byline sits after the article body. */}
            <header className="mb-8 sm:mb-10">
              <h1 className="mb-4 font-serif text-[clamp(2.125rem,5vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.025em]">
                {post.title}
              </h1>

              {post.excerpt ? (
                <p className="max-w-[760px] font-serif text-[19px] leading-[1.5] text-muted-foreground sm:text-[22px]">{post.excerpt}</p>
              ) : null}
            </header>

            {/* Cover Image */}
            {post.coverImage && (
              <div className="relative mb-12 aspect-[2/1] w-full overflow-hidden rounded-xl border border-border">
                <Image
                  src={post.coverImage}
                  alt={post.title}
                  fill
                  className="object-cover"
                  priority
                />
              </div>
            )}

            {/* The article's own video, compact until the reader presses Play. */}
            {articleVideo ? <ArticleVideoCard {...articleVideo} /> : null}

            <ArticleSummaryCard postSlug={post.slug} />

            <BlogContent
              content={articleBody}
              readingTime={post.readingTime}
              storageKey={post.slug}
            />

            <p className="mt-12 text-sm text-muted-foreground">
              By <span className="text-foreground">{authorName === 'Author' ? siteConfig.author.name : authorName}</span>
              {post.publishedAt ? (
                <>
                  {' · Published '}
                  <time dateTime={new Date(post.publishedAt).toISOString()}>
                    {format(new Date(post.publishedAt), 'd MMM yyyy')}
                  </time>
                </>
              ) : null}
            </p>

            {/* Tags */}
            {post.tags && post.tags.length > 0 && (
              <div className="mt-12 border-t border-border pt-8">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-eyebrow text-muted-foreground mr-2">Tags</span>
                  {post.tags.map((tag: string) => (
                    <Link
                      key={tag}
                      href={`/blog?q=${encodeURIComponent(tag)}`}
                      className="inline-flex min-h-9 items-center rounded-md border border-border px-2.5 font-mono text-[12px] text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <ShareAndCite
              url={`https://${siteConfig.domain}/blog/${post.slug}`}
              title={post.title}
              author={authorName === 'Author' ? siteConfig.author.name : authorName}
              publishedAt={post.publishedAt ? new Date(post.publishedAt).toISOString() : undefined}
              slug={post.slug}
              replyEmail={siteConfig.author.email}
              showCitation={false}
            />

            <BlogReadingProgress postSlug={post.slug} readingTime={post.readingTime} />

            <PostComments postId={post._id.toString()} postSlug={post.slug} />

            {/* Newsletter CTA */}
            <BlogPostEndCTA />
          </article>
        </div>
      </section>

      <RelatedPosts
        currentPostSlug={post.slug}
        category={post.category}
        tags={Array.isArray(post.tags) ? post.tags : []}
        seriesId={post.seriesId ? post.seriesId.toString() : undefined}
        currentPostId={post._id ? post._id.toString() : undefined}
        currentTitle={post.title}
      />

      <ArticleNextSection
        nextPost={seriesData?.nextPost ? { ...seriesData.nextPost, part: seriesData.currentPart + 1, seriesTitle: seriesData.title, seriesSlug: seriesData.slug } : null}
        nextVideo={nextVideo}
      />
    </>
  );
}

