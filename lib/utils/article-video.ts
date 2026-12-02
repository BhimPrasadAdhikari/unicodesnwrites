import { isYouTubeVideoId } from '@/lib/utils/youtube';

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
