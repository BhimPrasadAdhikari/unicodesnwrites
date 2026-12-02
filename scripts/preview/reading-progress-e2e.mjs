/**
 * Preview checks for the reading-progress and site-polish PR.
 *
 *   node scripts/preview/reading-progress-e2e.mjs --visuals --base <url> --label before|after
 *       Screenshots and measures the changed controls (article Subscribe card, Reply by
 *       email, tags, footer newsletter, Home CTAs, course cards, course Sign in) at
 *       1366x768 and 390x844. Read-only.
 *   node scripts/preview/reading-progress-e2e.mjs --progress --base http://127.0.0.1:3100
 *       Guest and two-account checks against the PREVIEW build only, with the synthetic
 *       readers from scripts/preview/seed-readers.ts. Exits 1 if any check fails.
 *   node scripts/preview/reading-progress-e2e.mjs --summary
 *       Appends both results to screens/summary.md.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const OUT = path.resolve(arg('out', 'screens'));
const SOURCE = (process.env.PREVIEW_SOURCE_URL || 'https://www.unicodesnwrites.tech').replace(/\/$/, '');
const ARTICLE = 'your-chatbot-writes-one-word-at-a-time';
const READERS = ['reader-a@example.test', 'reader-b@example.test'];
const VIEWPORTS = {
  desktop: { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

async function picks() {
  const result = { standalone: null, course: null };
  try {
    const { posts = [] } = await (await fetch(`${SOURCE}/api/posts?limit=50`)).json();
    result.standalone = posts.find((post) => !post.seriesId && post.slug !== ARTICLE)?.slug ?? null;
  } catch (error) {
    console.warn('post discovery failed:', error.message);
  }
  try {
    const data = await (await fetch(`${SOURCE}/api/courses`)).json();
    const list = Array.isArray(data) ? data : data.courses ?? [];
    result.course = list[0]?.slug ?? null;
  } catch (error) {
    console.warn('course discovery failed:', error.message);
  }
  return result;
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => page.waitForLoadState('domcontentloaded'));
  await page.waitForTimeout(600);
}

/** Box, colour and focusability of the first element matching `selector` whose text matches `text`. */
async function inspect(page, selector, text) {
  return page.evaluate(([sel, pattern]) => {
    const re = pattern ? new RegExp(pattern, 'i') : null;
    const el = [...document.querySelectorAll(sel)].find((node) => !re || re.test(node.textContent || ''));
    if (!el) return { found: false };
    const r = el.getBoundingClientRect();
    const target = el.closest('a, button') || el;
    target.focus?.();
    return {
      found: true,
      text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      href: el.getAttribute('href') || el.closest('a')?.getAttribute('href') || null,
      primary: /\bbg-primary\b/.test(el.className || ''),
      height: Math.round(r.height),
      width: Math.round(r.width),
      top: Math.round(r.top + window.scrollY),
      focusable: document.activeElement === target,
      nestedInteractive: el.closest('a') ? el.closest('a').querySelectorAll('a, button').length : 0,
    };
  }, [selector, text ?? null]);
}

async function shot(page, locator, file) {
  try {
    await locator.first().scrollIntoViewIfNeeded({ timeout: 5000 });
    await page.waitForTimeout(400);
    await locator.first().screenshot({ path: file, timeout: 10_000 });
    return path.relative(OUT, file).replace(/\\/g, '/');
  } catch {
    return null;
  }
}

async function visuals(base, label) {
  const { chromium } = await import('@playwright/test');
  const { course } = await picks();
  const browser = await chromium.launch();
  const report = { base, label, course, results: {} };

  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    const dir = path.join(OUT, 'polish', label, vpName);
    fs.mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ ...vp, reducedMotion: 'reduce', colorScheme: 'dark' });
    const page = await context.newPage();
    const r = {};
    try {
      await open(page, `${base}/blog/${ARTICLE}`);
      r.articleTags = await page.locator('#blog-post-shell a[href^="/blog?q="]').count();
      r.replyByEmail = await inspect(page, '#blog-post-shell a[href^="mailto:"]');
      r.replyByEmail.keepsSubject = /subject=/.test(r.replyByEmail.href || '');
      r.subscribeCard = await page.evaluate(() => {
        const input = document.querySelector('#blog-post-shell form input[type="email"]');
        let card = input;
        while (card && !(card.className && /\bborder\b/.test(card.className) && /\bbg-card\b/.test(card.className))) card = card.parentElement;
        if (!input || !card) return { found: false };
        const label = document.querySelector(`label[for="${input.id}"]`);
        const button = card.querySelector('button[type="submit"]');
        const ib = input.getBoundingClientRect();
        const bb = button?.getBoundingClientRect();
        card.setAttribute('data-shot', 'subscribe');
        return {
          found: true,
          height: Math.round(card.getBoundingClientRect().height),
          emailLabel: label?.textContent?.trim() || null,
          oneRow: bb ? Math.abs(bb.top - ib.top) < 4 : null,
          nameField: Boolean(card.querySelector('input[autocomplete="name"]')),
          optInNote: /double opt-in/i.test(card.textContent || ''),
          submitHeight: bb ? Math.round(bb.height) : null,
        };
      });
      r.shots = {
        subscribe: await shot(page, page.locator('[data-shot="subscribe"]'), path.join(dir, 'article-subscribe.png')),
        reply: await shot(page, page.locator('#blog-post-shell a[href^="mailto:"]').locator('xpath=..'), path.join(dir, 'article-reply.png')),
      };
      r.footerNewsletter = await inspect(page, 'footer a[href="/newsletter"]');
      r.shots.footer = await shot(page, page.locator('footer'), path.join(dir, 'footer.png'));

      await open(page, `${base}/`);
      r.homeReadIt = await inspect(page, 'main a[href^="/blog/"] span', '^Read it');
      r.homeSeeAllArticles = await inspect(page, 'main a[href="/blog"]', 'See all articles');
      r.homeVisitShop = await inspect(page, 'main a[href="/products"]', 'Visit the shop');
      r.shots.homeHero = await shot(page, page.locator('main section').first(), path.join(dir, 'home-hero.png'));
      r.shots.homeArticles = await shot(page, page.locator('#writing'), path.join(dir, 'home-articles.png'));
      r.shots.homeLearn = await shot(page, page.locator('#learn'), path.join(dir, 'home-learn.png'));

      await open(page, `${base}/courses`);
      r.coursesVideoBlock = await page.locator('main a[href^="/videos"]').count();
      r.courseCard = await page.evaluate(() => {
        const card = document.querySelector('main a[href^="/courses/"]');
        if (!card) return { found: false };
        const cta = [...card.querySelectorAll('span')].find((s) => /See the course/i.test(s.textContent || ''));
        const media = card.firstElementChild?.getBoundingClientRect();
        const ctaBox = cta?.getBoundingClientRect();
        return {
          found: true,
          height: Math.round(card.getBoundingClientRect().height),
          mediaHeight: media ? Math.round(media.height) : null,
          ctaPrimary: cta ? /\bbg-primary\b/.test(cta.className) : false,
          ctaBottom: ctaBox ? Math.round(ctaBox.bottom + window.scrollY) : null,
          ctaInFirstScreen: ctaBox ? ctaBox.bottom + window.scrollY <= window.innerHeight : false,
          nestedInteractive: card.querySelectorAll('a, button').length,
          showsLessons: /LESSONS/i.test(card.textContent || ''),
        };
      });
      r.shots.courses = await page.screenshot({ path: path.join(dir, 'courses.png') }).then(() => path.relative(OUT, path.join(dir, 'courses.png')).replace(/\\/g, '/')).catch(() => null);

      if (course) {
        await open(page, `${base}/courses/${course}`);
        r.courseSignIn = await inspect(page, 'main a[href^="/login"]', 'Sign in to start');
        r.courseSignIn.keepsReturn = (r.courseSignIn.href || '').includes(encodeURIComponent(`/courses/${course}`));
        r.shots.courseDetail = await page.screenshot({ path: path.join(dir, 'course-detail.png') }).then(() => path.relative(OUT, path.join(dir, 'course-detail.png')).replace(/\\/g, '/')).catch(() => null);
      }
    } catch (error) {
      r.error = error.message;
    }
    report.results[vpName] = r;
    await context.close();
  }

  await browser.close();
  fs.mkdirSync(path.join(OUT, 'polish'), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'polish', `${label}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.results, null, 2));
}

// ── Reading progress: guest + two accounts, preview build only ────────────────

const STATUS = '[data-testid="reading-progress-status"]';

async function login(context, base, email, next) {
  const page = await context.newPage();
  await page.goto(`${base}/login?from=${encodeURIComponent(next)}`, { waitUntil: 'networkidle' });
  await page.fill('#email', email);
  await page.fill('#password', process.env.PREVIEW_READER_PASSWORD || '');
  await page.click('form button[type="submit"]');
  await page.waitForURL((url) => url.pathname === next, { timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  return page;
}

const statusText = async (page) => {
  await page.waitForSelector(STATUS, { timeout: 20_000 });
  return (await page.locator(STATUS).innerText()).trim();
};

async function waitForStatus(page, pattern, timeout = 10_000) {
  await page.waitForFunction(
    ([sel, src]) => new RegExp(src, 'i').test(document.querySelector(sel)?.textContent || ''),
    [STATUS, pattern.source],
    { timeout },
  );
  return statusText(page);
}

async function scrollBody(page, fraction) {
  await page.evaluate((f) => {
    const body = document.getElementById('article-body');
    const rect = body.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + rect.top + rect.height * f, behavior: 'instant' });
  }, fraction);
}

async function progress(base) {
  const { chromium } = await import('@playwright/test');
  const { standalone } = await picks();
  const browser = await chromium.launch();
  const dir = path.join(OUT, 'progress');
  fs.mkdirSync(dir, { recursive: true });
  const checks = [];
  const check = (name, ok, detail = {}) => {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
  };
  const run = async (name, fn) => {
    try {
      await fn();
    } catch (error) {
      check(name, false, { error: error.message.split('\n')[0] });
    }
  };
  const articleUrl = `/blog/${ARTICLE}`;

  // Guest: no UI, no requests, no storage, API refuses.
  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    await run(`guest ${vpName}: no progress UI and no progress writes`, async () => {
      const context = await browser.newContext({ ...vp, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const calls = [];
      page.on('request', (request) => { if (request.url().includes('/api/reading-progress')) calls.push(`${request.method()} ${request.url()}`); });
      await open(page, base + articleUrl);
      await page.waitForTimeout(2000);
      for (const f of [0.25, 0.5, 0.75, 1.02]) { await scrollBody(page, f); await page.waitForTimeout(700); }
      await page.waitForTimeout(5000);
      const ui = await page.locator('[data-testid="reading-progress"], [data-testid="resume-reading"], #reading-progress-heading').count();
      const storage = await page.evaluate(() => Object.keys(localStorage).filter((key) => /progress/i.test(key)));
      await page.screenshot({ path: path.join(dir, `guest-${vpName}-end.png`) });
      check(`guest ${vpName}: no progress UI and no progress writes`, ui === 0 && calls.length === 0 && storage.length === 0, { ui, calls, storage });
      await context.close();
    });
  }
  await run('guest: API refuses reads and writes', async () => {
    const context = await browser.newContext();
    const get = await context.request.get(`${base}/api/reading-progress?slug=${ARTICLE}`);
    const put = await context.request.put(`${base}/api/reading-progress`, { data: { slug: ARTICLE, completed: true } });
    check('guest: API refuses reads and writes', get.status() === 401 && put.status() === 401, { get: get.status(), put: put.status(), cache: get.headers()['cache-control'] });
    await context.close();
  });

  // Reader A, desktop.
  const ctxA = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: 'reduce' });
  let pageA;
  await run('reader A: signs in and sees progress', async () => {
    pageA = await login(ctxA, base, READERS[0], articleUrl);
    const text = await statusText(pageA);
    check('reader A: signs in and sees progress', /% read/.test(text), { text });
  });

  await run('reader A: fast scroll to the end does not complete', async () => {
    await scrollBody(pageA, 1.02);
    await pageA.waitForTimeout(7000);
    const text = await statusText(pageA);
    check('reader A: fast scroll to the end does not complete', !/completed/i.test(text), { text });
  });

  await run('reader A: scrolling into the footer does not complete', async () => {
    await pageA.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await pageA.waitForTimeout(6000);
    const text = await statusText(pageA);
    check('reader A: scrolling into the footer does not complete', !/completed/i.test(text), { text });
  });

  await run('reader A: Mark complete persists after reload', async () => {
    await pageA.getByRole('button', { name: 'Mark complete' }).click();
    await waitForStatus(pageA, /completed/);
    await pageA.waitForTimeout(800);
    await pageA.reload({ waitUntil: 'networkidle' });
    const text = await waitForStatus(pageA, /completed/, 15_000);
    await shot(pageA, pageA.locator('[data-testid="reading-progress"]'), path.join(dir, 'readerA-desktop-completed.png'));
    check('reader A: Mark complete persists after reload', /completed/i.test(text), { text });
  });

  await run('reader A: Mark unread persists and is not auto-redone', async () => {
    await pageA.getByRole('button', { name: 'Mark unread' }).click();
    await waitForStatus(pageA, /% read/);
    await pageA.waitForTimeout(800);
    await pageA.reload({ waitUntil: 'networkidle' });
    await waitForStatus(pageA, /% read/, 15_000);
    await scrollBody(pageA, 1.02);
    await pageA.waitForTimeout(6000);
    const text = await statusText(pageA);
    check('reader A: Mark unread persists and is not auto-redone', /% read/.test(text), { text });
  });

  await run('reader A: resume where they left off after reload', async () => {
    await scrollBody(pageA, 0.5);
    await pageA.waitForTimeout(16_500); // a periodic save happens every 15 s
    await pageA.reload({ waitUntil: 'networkidle' });
    await pageA.waitForSelector('[data-testid="resume-reading"]', { timeout: 15_000 });
    const prompt = (await pageA.locator('[data-testid="resume-reading"]').innerText()).trim();
    const saved = Number(/(\d+)%/.exec(prompt)?.[1] ?? NaN);
    await shot(pageA, pageA.locator('[data-testid="resume-reading"]'), path.join(dir, 'readerA-desktop-resume.png'));
    await pageA.getByRole('button', { name: 'Continue where you left off' }).click();
    await pageA.waitForTimeout(1500);
    const position = await pageA.evaluate(() => {
      const r = document.getElementById('article-body').getBoundingClientRect();
      return Math.round((-r.top / r.height) * 100);
    });
    check('reader A: resume where they left off after reload', saved >= 35 && saved <= 65 && Math.abs(position - saved) <= 8, { prompt, saved, position });
  });

  await run('reader A: a real read auto-completes (foreground time + end dwell)', async () => {
    const page = await ctxA.newPage();
    await page.clock.install();
    await open(page, base + articleUrl);
    const before = await statusText(page);
    for (let i = 1; i <= 5; i += 1) {
      await scrollBody(page, i * 0.15);
      await page.waitForTimeout(500);
      await page.clock.runFor(50_000);
    }
    await page.evaluate(() => document.getElementById('article-body-end').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(700);
    await page.clock.runFor(6_000);
    const text = await waitForStatus(page, /completed/, 15_000).catch(() => statusText(page));
    await page.close();
    const reloaded = await ctxA.newPage();
    await open(reloaded, base + articleUrl);
    const after = await statusText(reloaded);
    await reloaded.close();
    check('reader A: a real read auto-completes (foreground time + end dwell)', /completed/i.test(text) && /completed/i.test(after), { before, text, afterReload: after });
  });

  // Reader B in a separate browser context: sees only their own data.
  const ctxB = await browser.newContext({ ...VIEWPORTS.desktop, reducedMotion: 'reduce' });
  let pageB;
  await run('reader B: does not see reader A progress', async () => {
    pageB = await login(ctxB, base, READERS[1], articleUrl);
    const text = await statusText(pageB);
    const resume = await pageB.locator('[data-testid="resume-reading"]').count();
    await shot(pageB, pageB.locator('[data-testid="reading-progress"]'), path.join(dir, 'readerB-desktop.png'));
    // Reader A has this article completed (and had a resume point); B has never opened it.
    const percent = Number(/(\d+)% read/.exec(text)?.[1] ?? NaN);
    check('reader B: does not see reader A progress', !/completed/i.test(text) && percent < 30 && resume === 0, { text, resume });
  });

  await run('reader B: API ignores client user ids and unknown articles', async () => {
    const spoof = await ctxB.request.put(`${base}/api/reading-progress`, { data: { slug: ARTICLE, completed: true, userId: 'someone-else' } });
    const missing = await ctxB.request.put(`${base}/api/reading-progress`, { data: { slug: 'no-such-article-xyz', percent: 10 } });
    const badSlug = await ctxB.request.get(`${base}/api/reading-progress?slug=${encodeURIComponent('{"$gt":""}')}`);
    check('reader B: API ignores client user ids and unknown articles', spoof.status() === 400 && missing.status() === 404 && badSlug.status() === 400, { spoof: spoof.status(), missing: missing.status(), badSlug: badSlug.status() });
  });

  if (standalone) {
    await run('article cards: each reader sees only their own status', async () => {
      await ctxA.request.put(`${base}/api/reading-progress`, { data: { slug: standalone, completed: true } });
      await ctxB.request.put(`${base}/api/reading-progress`, { data: { slug: standalone, percent: 30, resumePercent: 25 } });
      const badge = async (page) => {
        await open(page, `${base}/blog`);
        await page.waitForTimeout(1500);
        return page.evaluate((slug) => {
          const link = document.querySelector(`main a[href="/blog/${slug}"]`);
          return link ? link.querySelector('[data-reading-status]')?.textContent?.trim() ?? 'none' : 'card not on page 1';
        }, standalone);
      };
      const a = await badge(pageA);
      await shot(pageA, pageA.locator(`main a[href="/blog/${standalone}"]`), path.join(dir, 'blog-card-readerA.png'));
      const b = await badge(pageB);
      await shot(pageB, pageB.locator(`main a[href="/blog/${standalone}"]`), path.join(dir, 'blog-card-readerB.png'));
      const guestCtx = await browser.newContext();
      const g = await badge(await guestCtx.newPage());
      await guestCtx.close();
      check('article cards: each reader sees only their own status', a === 'Read' && b === '30% read' && g === 'none', { standalone, readerA: a, readerB: b, guest: g });
    });
  }

  await run('series page: part status follows the reader', async () => {
    await open(pageA, `${base}/blog/${ARTICLE}`);
    const seriesHref = await pageA.evaluate(async (slug) => {
      const res = await fetch('/api/series');
      const { series = [] } = await res.json();
      for (const s of series) {
        const html = await (await fetch(`/blog/series/${s.slug}`)).text();
        if (html.includes(`/blog/${slug}"`)) return `/blog/series/${s.slug}`;
      }
      return null;
    }, ARTICLE);
    if (!seriesHref) return check('series page: part status follows the reader', false, { error: 'series not found' });
    const status = async (page) => {
      await open(page, base + seriesHref);
      await page.waitForTimeout(1500);
      return page.evaluate((slug) => document.querySelector(`main a[href="/blog/${slug}"] [data-reading-status]`)?.textContent?.trim() ?? 'none', ARTICLE);
    };
    const a = await status(pageA);
    await shot(pageA, pageA.locator('main ol'), path.join(dir, 'series-readerA.png'));
    const b = await status(pageB);
    check('series page: part status follows the reader', a === 'Read' && b === 'none', { seriesHref, readerA: a, readerB: b });
  });

  // Reader A on a phone, in a third context.
  await run('reader A mobile: toggle and reload', async () => {
    const ctxM = await browser.newContext({ ...VIEWPORTS.mobile, reducedMotion: 'reduce' });
    const page = await login(ctxM, base, READERS[0], articleUrl);
    const first = await statusText(page);
    const button = page.getByRole('button', { name: /Mark (unread|complete)/ });
    const box = await button.boundingBox();
    await button.click();
    const toggled = await waitForStatus(page, /% read/);
    await page.getByRole('button', { name: 'Mark complete' }).click();
    await waitForStatus(page, /completed/);
    await page.waitForTimeout(800);
    await page.reload({ waitUntil: 'networkidle' });
    const after = await waitForStatus(page, /completed/, 15_000);
    await shot(page, page.locator('[data-testid="reading-progress"]'), path.join(dir, 'readerA-mobile.png'));
    check('reader A mobile: toggle and reload', /completed/i.test(first) && /% read/.test(toggled) && /completed/i.test(after) && (box?.height ?? 0) >= 44, { first, toggled, after, buttonHeight: box?.height });
    await ctxM.close();
  });

  await browser.close();
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ base, standalone, checks }, null, 2));
  const failed = checks.filter((c) => !c.ok);
  if (failed.length) {
    console.error(`${failed.length} reading-progress check(s) failed`);
    process.exit(1);
  }
  console.log(`All ${checks.length} reading-progress checks passed`);
}

function summary() {
  const read = (file) => { try { return JSON.parse(fs.readFileSync(path.join(OUT, file), 'utf8')); } catch { return null; } };
  const before = read('polish/before.json');
  const after = read('polish/after.json');
  const prog = read('progress/report.json');
  const fmt = (v) => (v == null ? '—' : typeof v === 'object' ? JSON.stringify(v).replace(/\|/g, '/') : String(v));
  const keys = ['articleTags', 'replyByEmail', 'subscribeCard', 'footerNewsletter', 'homeReadIt', 'homeSeeAllArticles', 'homeVisitShop', 'coursesVideoBlock', 'courseCard', 'courseSignIn'];
  const lines = [
    '',
    '## Site polish (before = production, after = this build)',
    '',
    '| Viewport | Item | Before | After |',
    '|---|---|---|---|',
    ...['desktop', 'mobile'].flatMap((vp) => keys.map((k) => `| ${vp} | ${k} | ${fmt(before?.results?.[vp]?.[k])} | ${fmt(after?.results?.[vp]?.[k])} |`)),
    '',
    '## Reading progress (this build; synthetic accounts in two browser contexts)',
    '',
    '| Check | Result | Detail |',
    '|---|---|---|',
    ...(prog?.checks ?? []).map((c) => `| ${c.name} | ${c.ok ? '✅' : '❌'} | ${fmt(c.detail)} |`),
  ];
  fs.appendFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

if (args.includes('--summary')) {
  summary();
} else if (args.includes('--visuals')) {
  const base = arg('base');
  const label = arg('label');
  visuals(base.replace(/\/$/, ''), label).catch((error) => { console.error(error); process.exit(1); });
} else if (args.includes('--progress')) {
  progress(arg('base').replace(/\/$/, '')).catch((error) => { console.error(error); process.exit(1); });
} else {
  console.error('Usage: --visuals --base <url> --label <before|after> | --progress --base <url> | --summary');
  process.exit(2);
}
