import type { Metadata } from 'next';
import { format } from 'date-fns';
import BlogPostEndCTA from '@/components/public/BlogPostEndCTA';
import BlogPromptNavigator from '@/components/public/BlogPromptNavigator';
import BlogTableOfContents from '@/components/public/BlogTableOfContents';
import RelatedPosts from '@/components/public/RelatedPosts';
import ShareAndCite from '@/components/public/ShareAndCite';
import RobinArticle from '@/components/public/robin/RobinArticle';
import { robinHeadings } from '@/components/public/robin/article';
import { siteConfig } from '@/lib/config/site.config';
import { robinIntro, robinPost as post } from '@/lib/content-pages';

// Related posts come from the database.
export const dynamic = 'force-dynamic';

const url = `https://${siteConfig.domain}/blog/${post.slug}`;

export const metadata: Metadata = {
  title: post.title,
  description: post.excerpt,
  alternates: { canonical: `/blog/${post.slug}` },
  openGraph: {
    type: 'article',
    url: `/blog/${post.slug}`,
    title: post.title,
    description: post.excerpt,
    images: [post.coverImage],
    publishedTime: post.publishedAt.toISOString(),
    modifiedTime: post.updatedAt.toISOString(),
    authors: [siteConfig.author.name],
    tags: post.tags,
  },
  twitter: { card: 'summary_large_image', title: post.title, description: post.excerpt, images: [post.coverImage] },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'BlogPosting',
  headline: post.title,
  description: post.excerpt,
  url,
  image: `https://${siteConfig.domain}${post.coverImage}`,
  mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  articleSection: post.category,
  datePublished: post.publishedAt.toISOString(),
  dateModified: post.updatedAt.toISOString(),
  author: { '@type': 'Person', name: post.author.name, url: `https://${siteConfig.domain}/about` },
  publisher: { '@type': 'Person', name: siteConfig.author.name, url: `https://${siteConfig.domain}/about` },
  keywords: post.tags.join(', '),
  inLanguage: 'en',
};

/** The article layout of blog/[slug], around an article that isn't in the database. */
export default function IntroducingRobinPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
      <section className="w-full px-6 pb-16 pt-8 sm:pt-12 md:px-8 lg:px-10 xl:px-12">
        <BlogTableOfContents headings={robinHeadings} variant="mobile" />
        <div className="relative mx-auto flex w-full max-w-[820px]">
          <aside className="pointer-events-none absolute right-full top-0 mr-6 hidden h-full xl:block 2xl:mr-10">
            <div className="pointer-events-auto sticky top-1/2 -translate-y-1/2">
              <BlogPromptNavigator headings={robinHeadings} />
            </div>
          </aside>

          <article id="blog-post-shell" className="mx-auto min-w-0 max-w-[820px] flex-1">
            <header className="mb-8 sm:mb-10">
              <h1 className="mb-4 font-serif text-[clamp(2.125rem,5vw,3.5rem)] font-medium leading-[1.05] tracking-[-0.025em]">
                {post.title}
              </h1>
              <p className="max-w-[760px] font-serif text-[19px] leading-[1.5] text-muted-foreground sm:text-[22px]">{robinIntro}</p>
            </header>

            <RobinArticle />

            <p className="mt-12 text-sm text-muted-foreground">
              By <span className="text-foreground">{post.author.name}</span>
              {' · Published '}
              <time dateTime={post.publishedAt.toISOString()}>{format(post.publishedAt, 'd MMM yyyy')}</time>
              {' · Updated '}
              <time dateTime={post.updatedAt.toISOString()}>{format(post.updatedAt, 'd MMM yyyy')}</time>
            </p>

            <ShareAndCite
              url={url}
              title={post.title}
              author={post.author.name}
              publishedAt={post.publishedAt.toISOString()}
              slug={post.slug}
              replyEmail={siteConfig.author.email}
              showCitation={false}
            />

            <BlogPostEndCTA />
          </article>
        </div>
      </section>

      <RelatedPosts currentPostSlug={post.slug} category={post.category} tags={post.tags} currentTitle={post.title} />
    </>
  );
}
