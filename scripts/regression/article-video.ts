// Checks which video an article shows and which part it suggests next. No DB, no network.
import assert from 'node:assert/strict';

import { resolveArticleVideo, splitWatchItSection, videoPartHref } from '../../lib/utils/article-video';
import type { VideoSeriesView } from '../../lib/utils/video-series';

const now = new Date('2026-12-02T12:00:00Z');
const series: VideoSeriesView = {
  id: 's1',
  slug: 'llm-inference',
  title: 'LLM Inference',
  description: '',
  featured: true,
  parts: [
    { part: 1, title: 'How LLM Inference Works', videoId: 'wQMjdCi09cM', summary: '', publishAt: '2026-10-01T14:00:00Z', keywords: ['inference'] },
    { part: 2, title: 'The KV Cache', videoId: '5il9f4sr1Yk', summary: '', publishAt: '2026-10-08T14:00:00Z', keywords: ['kv cache'] },
    { part: 3, title: 'Memory Bandwidth', videoId: 'zRSAOjBbRcI', summary: '', publishAt: '2026-12-20T14:00:00Z', keywords: ['memory'] },
  ],
};
const base = { seriesList: [series], post: { title: 'Anything' }, fallbackTitle: 'Article title', now };

// Released catalogue part: plays, credited to its series, next part named and linked to that part.
const released = resolveArticleVideo({ ...base, watchItVideoId: 'wQMjdCi09cM' });
assert.equal(released.articleVideo?.videoId, 'wQMjdCi09cM');
assert.equal(released.articleVideo?.title, 'Part 1: How LLM Inference Works');
assert.equal(released.articleVideo?.seriesHref, '/videos/llm-inference');
assert.equal(released.nextVideo?.videoId, '5il9f4sr1Yk');
assert.equal(released.nextVideo?.title, 'Part 2: The KV Cache');
assert.equal(released.nextVideo?.href, '/videos/llm-inference#part-2', 'next video lands on the part it names');

// Released part whose following part is still scheduled: no next video suggested.
const beforeScheduled = resolveArticleVideo({ ...base, watchItVideoId: '5il9f4sr1Yk' });
assert.equal(beforeScheduled.articleVideo?.videoId, '5il9f4sr1Yk');
assert.equal(beforeScheduled.nextVideo, null, 'a scheduled next part is never suggested');

// Scheduled catalogue part: nothing at all, never a generic playable card.
const scheduled = resolveArticleVideo({ ...base, watchItVideoId: 'zRSAOjBbRcI', watchItVideoTitle: 'Part 3' });
assert.deepEqual(scheduled, { articleVideo: null, nextVideo: null });
// Released once its time passes.
const later = resolveArticleVideo({ ...base, watchItVideoId: 'zRSAOjBbRcI', now: new Date('2026-12-21T00:00:00Z') });
assert.equal(later.articleVideo?.videoId, 'zRSAOjBbRcI');

// Uncatalogued public video: a plain playable card using the link text, no series, no next video.
const outside = resolveArticleVideo({ ...base, watchItVideoId: 'dQw4w9WgXcQ', watchItVideoTitle: 'A public talk' });
assert.deepEqual(outside, { articleVideo: { videoId: 'dQw4w9WgXcQ', title: 'A public talk' }, nextVideo: null });
const outsideNoTitle = resolveArticleVideo({ ...base, watchItVideoId: 'dQw4w9WgXcQ' });
assert.equal(outsideNoTitle.articleVideo?.title, 'Article title');

// No "Watch it" link: keyword match against released parts only.
assert.equal(resolveArticleVideo({ ...base, watchItVideoId: null, post: { title: 'What the KV cache does' } }).articleVideo?.videoId, '5il9f4sr1Yk');
assert.equal(resolveArticleVideo({ ...base, watchItVideoId: null, post: { title: 'Why memory is slow' } }).articleVideo, null, 'keyword match skips scheduled parts');
assert.equal(resolveArticleVideo({ ...base, watchItVideoId: null, post: { title: 'Cats' } }).articleVideo, null);

assert.equal(videoPartHref({ slug: 'x' }, { part: 4 }), '/videos/x#part-4');

// The "Watch it" section is removed from the rendered body; the rest, including later sections, stays.
const markdown = 'Intro\n\n## Watch it\n\n**▶ [Part 3: Memory](https://www.youtube.com/watch?v=zRSAOjBbRcI)**\n\n## Sources\n\n1. A paper';
const split = splitWatchItSection(markdown);
assert.equal(split.videoId, 'zRSAOjBbRcI');
assert.equal(split.videoTitle, 'Part 3: Memory');
assert.equal(split.body, 'Intro\n\n## Sources\n\n1. A paper');
assert.ok(!split.body.includes('zRSAOjBbRcI'), 'no link to the video is left in the body');
assert.deepEqual(splitWatchItSection('No video here'), { body: 'No video here', videoId: null, videoTitle: null });

console.log('article-video regression: ok');
