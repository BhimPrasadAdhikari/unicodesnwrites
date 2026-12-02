'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Play } from 'lucide-react';

import { getYouTubeEmbedUrl } from '@/lib/utils/youtube';

/**
 * Compact video row for an article: small thumbnail, title and a Play button.
 * Nothing from YouTube loads until the reader presses Play (same consent rule
 * as LiteYouTube); then the full-width youtube-nocookie player, with captions
 * on, replaces the row.
 */
export function ArticleVideoCard({
  videoId,
  title,
  seriesTitle,
  seriesHref,
}: {
  videoId: string;
  title: string;
  seriesTitle?: string;
  seriesHref?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const embedUrl = getYouTubeEmbedUrl(videoId);
  if (!embedUrl) return null;

  if (playing) {
    return (
      <div className="mb-8">
        <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-muted">
          <iframe
            src={`${embedUrl}&autoplay=1&playsinline=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{title}</p>
      </div>
    );
  }

  return (
    <div className="mb-8 flex items-center gap-3 rounded-xl border border-border bg-card p-2.5 sm:gap-4 sm:p-3">
      <button
        type="button"
        onClick={() => setPlaying(true)}
        tabIndex={-1}
        aria-hidden="true"
        className="group relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:w-36"
      >
        <Image
          src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`}
          alt=""
          fill
          sizes="144px"
          className="object-cover transition duration-300 group-hover:scale-[1.03]"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-overlay">
            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" aria-hidden="true" />
          </span>
        </span>
      </button>
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
          Video{seriesTitle ? (
            <>
              {' · '}
              {seriesHref ? (
                <Link href={seriesHref} className="hover:text-foreground hover:underline">{seriesTitle}</Link>
              ) : seriesTitle}
            </>
          ) : null}
        </p>
        <p className="mt-1 line-clamp-2 text-[15px] font-medium leading-snug text-foreground">{title}</p>
        <button
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={`Play video: ${title}`}
          className="mt-1 inline-flex min-h-8 items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" /> Play
        </button>
      </div>
    </div>
  );
}
