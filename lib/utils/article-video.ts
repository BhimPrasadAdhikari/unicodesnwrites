import { isYouTubeVideoId } from './youtube';
import { findPartForPost, isPartReleased, videoSeriesPath, type VideoPartView, type VideoSeriesView } from './video-series';

const WATCH_IT_HEADING = /^#{2,3}[ \t]+Watch it[ \t]*$/im;
const YOUTUBE_URL = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s)"']*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;

/**
 * Articles end with a "## Watch it" section that links to the article's video
 * and teases the next part. The article page now shows that video near the top
 * and the next part at the end, so the section is dropped when rendering. The
 * stored Markdown is untouched.
 */
export function splitWatchItSection(content: string): { body: string; videoId: string | null; videoTitle: string | null } {
  const heading = WATCH_IT_HEADING.exec(content);
  if (!heading) return { body: content, videoId: null, videoTitle: null };

  const start = heading.index;
  const afterHeading = start + heading[0].length;
  const rest = content.slice(afterHeading);
  const nextHeading = /^#{1,3}[ \t]+\S/m.exec(rest);
  const end = nextHeading ? afterHeading + nextHeading.index : content.length;
  const section = content.slice(start, end);

  const match = YOUTUBE_URL.exec(section);
  const videoId = match && isYouTubeVideoId(match[1]) ? match[1] : null;
  const linkText = videoId ? new RegExp(String.raw`\[([^\]]+)\]\([^)]*${videoId}[^)]*\)`).exec(section)?.[1] ?? null : null;
  return { videoTitle: linkText ? linkText.replace(/[*_`]/g, '').trim() : null, body: (content.slice(0, start).trimEnd() + '\n\n' + content.slice(end).trimStart()).trim(), videoId };
}

export type ArticleVideo = { videoId: string; title: string; seriesTitle?: string; seriesHref?: string };
export type NextVideo = { videoId: string; title: string; seriesTitle: string; href: string };

/** Link to one part on its series page (each part has an `id="part-N"` anchor). */
export function videoPartHref(series: Pick<VideoSeriesView, 'slug'>, part: Pick<VideoPartView, 'part'>): string {
  return `${videoSeriesPath(series.slug)}#part-${part.part}`;
}

/**
 * Which video an article shows near its top, and which released part to suggest
 * next. Rules:
 * - The video its "Watch it" section links to wins. If that id is a part in the
 *   video catalogue, it shows only once that part is released; a scheduled
 *   (unreleased) part shows nothing at all, so no thumbnail, player or link
 *   leaks it early.
 * - A linked id that is in no series is an ordinary public YouTube video and
 *   plays as a plain card.
 * - With no linked video, fall back to the keyword match against released parts.
 * - The next video is the following part of the same series, only if released,
 *   and links to that part on the series page.
 */
export function resolveArticleVideo({
  watchItVideoId,
  watchItVideoTitle,
  seriesList,
  post,
  fallbackTitle,
  now = new Date(),
}: {
  watchItVideoId: string | null;
  watchItVideoTitle?: string | null;
  seriesList: VideoSeriesView[];
  post: { title?: string; tags?: string[]; excerpt?: string };
  fallbackTitle: string;
  now?: Date;
}): { articleVideo: ArticleVideo | null; nextVideo: NextVideo | null } {
  let match: { series: VideoSeriesView; part: VideoPartView } | null = null;

  if (watchItVideoId) {
    const catalogued = seriesList
      .flatMap((series) => series.parts.map((part) => ({ series, part })))
      .find(({ part }) => part.videoId === watchItVideoId);
    if (catalogued) {
      if (!isPartReleased(catalogued.part, now)) return { articleVideo: null, nextVideo: null };
      match = catalogued;
    } else {
      return {
        articleVideo: { videoId: watchItVideoId, title: watchItVideoTitle || fallbackTitle },
        nextVideo: null,
      };
    }
  } else {
    match = findPartForPost(seriesList, post, now);
  }

  if (!match) return { articleVideo: null, nextVideo: null };
  const { series, part } = match;
  const following = [...series.parts].sort((a, b) => a.part - b.part).find((candidate) => candidate.part > part.part);

  return {
    articleVideo: {
      videoId: part.videoId,
      title: `Part ${part.part}: ${part.title}`,
      seriesTitle: series.title,
      seriesHref: videoSeriesPath(series.slug),
    },
    nextVideo:
      following && isPartReleased(following, now)
        ? {
            videoId: following.videoId,
            title: `Part ${following.part}: ${following.title}`,
            seriesTitle: series.title,
            href: videoPartHref(series, following),
          }
        : null,
  };
}
