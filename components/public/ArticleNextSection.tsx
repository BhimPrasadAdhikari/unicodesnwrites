import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Play } from 'lucide-react';

type NextPost = { slug: string; title: string; part: number; seriesTitle: string; seriesSlug: string };
type NextVideo = { videoId: string; title: string; seriesTitle: string; href: string };

/**
 * Last section of an article page: the next published part of its series and
 * the next released video. Renders nothing when neither exists, so the last
 * installment and standalone articles get no empty panel.
 */
export function ArticleNextSection({ nextPost, nextVideo }: { nextPost: NextPost | null; nextVideo: NextVideo | null }) {
  if (!nextPost && !nextVideo) return null;

  return (
    <section aria-labelledby="article-next-heading" className="mx-auto w-full max-w-[820px] px-6 pb-16 md:px-8 lg:px-0">
      <h2 id="article-next-heading" className="text-eyebrow text-muted-foreground">
        {nextPost ? 'Next in this series' : 'Next video'}
      </h2>
      <div className={`mt-4 grid gap-3 ${nextPost && nextVideo ? 'sm:grid-cols-2' : ''}`}>
        {nextPost ? (
          <Link
            href={`/blog/${nextPost.slug}`}
            className="group flex min-h-24 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/40 sm:p-5"
          >
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              Part {nextPost.part} · {nextPost.seriesTitle}
            </span>
            <span className="font-serif text-[20px] font-medium leading-[1.2] text-foreground group-hover:text-primary">
              {nextPost.title}
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
              Read next <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </Link>
        ) : null}
        {nextVideo ? (
          <Link
            href={nextVideo.href}
            className="group flex items-center gap-4 rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/40 sm:p-4"
          >
            <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-32">
              <Image src={`https://i.ytimg.com/vi/${nextVideo.videoId}/mqdefault.jpg`} alt="" fill sizes="128px" className="object-cover" />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Play className="ml-0.5 h-3 w-3 fill-current" aria-hidden="true" />
                </span>
              </span>
            </span>
            <span className="min-w-0">
              <span className="block font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                Next video · {nextVideo.seriesTitle}
              </span>
              <span className="mt-1 block line-clamp-2 text-[15px] font-medium leading-snug text-foreground group-hover:text-primary">
                {nextVideo.title}
              </span>
            </span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}
