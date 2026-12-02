import assert from 'node:assert/strict';

import {
  END_DWELL_SECONDS,
  READING_SLUG_PATTERN,
  buildProgressUpdate,
  measureBody,
  minimumReadingSeconds,
  shouldAutoComplete,
  toReadingStatus,
} from '../../lib/utils/reading-progress';

const now = new Date('2026-12-02T10:00:00Z');

// Writes: percent only moves forward; complete fills it; unread clears completion and rewinds.
assert.deepEqual(buildProgressUpdate({ percent: 42.4, resumePercent: 30 }, now), { $set: { resumePercent: 30 }, $max: { percent: 42 } });
assert.deepEqual(buildProgressUpdate({ percent: 140 }, now), { $max: { percent: 100 } });
assert.deepEqual(buildProgressUpdate({ percent: -5 }, now), { $max: { percent: 0 } });
assert.deepEqual(buildProgressUpdate({ completed: true, resumePercent: 97 }, now), { $set: { resumePercent: 97, completedAt: now }, $max: { percent: 100 } });
assert.deepEqual(buildProgressUpdate({ completed: false, resumePercent: 35 }, now), { $set: { resumePercent: 35, completedAt: null, percent: 35 } });
assert.deepEqual(buildProgressUpdate({ completed: false }, now), { $set: { completedAt: null, percent: 0 } });
assert.deepEqual(buildProgressUpdate({}, now), {});

assert.deepEqual(toReadingStatus(null), { percent: 0, resumePercent: 0, completed: false });
assert.deepEqual(toReadingStatus({ percent: 64, resumePercent: 60, completedAt: null }), { percent: 64, resumePercent: 60, completed: false });
assert.equal(toReadingStatus({ percent: 100, completedAt: now }).completed, true);

// Measuring the article body only.
assert.deepEqual(measureBody({ top: 800, height: 4000 }, 800), { reached: 0, position: 0 }, 'body below the fold: nothing read');
assert.deepEqual(measureBody({ top: -2000, height: 4000 }, 800), { reached: 70, position: 50 });
assert.deepEqual(measureBody({ top: -3200, height: 4000 }, 800), { reached: 100, position: 80 }, 'end of body on screen');
assert.deepEqual(measureBody({ top: -9000, height: 4000 }, 800), { reached: 100, position: 100 }, 'scrolled into the footer: capped at 100');
assert.deepEqual(measureBody({ top: 0, height: 0 }, 800), { reached: 0, position: 0 });

// Minimum foreground reading time: a third of the reading time, 20 s to 3 min.
assert.equal(minimumReadingSeconds(undefined), 60);
assert.equal(minimumReadingSeconds(0.5), 20);
assert.equal(minimumReadingSeconds(6), 120);
assert.equal(minimumReadingSeconds(30), 180);

// Auto-completion.
const base = { readingTimeMinutes: 6, markedUnreadThisVisit: false, completed: false };
assert.equal(shouldAutoComplete({ ...base, endDwellSeconds: 30, activeSeconds: 8 }), false, 'flicking to the end does not count');
assert.equal(shouldAutoComplete({ ...base, endDwellSeconds: 1, activeSeconds: 600 }), false, 'end only glimpsed does not count');
assert.equal(shouldAutoComplete({ ...base, endDwellSeconds: END_DWELL_SECONDS, activeSeconds: 120 }), true, 'a real read counts');
assert.equal(shouldAutoComplete({ ...base, endDwellSeconds: 10, activeSeconds: 600, markedUnreadThisVisit: true }), false, 'Mark unread wins for the visit');
assert.equal(shouldAutoComplete({ ...base, endDwellSeconds: 10, activeSeconds: 600, completed: true }), false, 'already complete');

// Slugs accepted by the API.
assert.ok(READING_SLUG_PATTERN.test('your-chatbot-writes-one-word-at-a-time'));
for (const bad of ['', '-x', 'a b', '../etc', 'a/b', '$where', 'x'.repeat(201)]) {
  assert.equal(READING_SLUG_PATTERN.test(bad), false, `rejects ${JSON.stringify(bad.slice(0, 20))}`);
}

console.log('reading-progress regression: ok');
