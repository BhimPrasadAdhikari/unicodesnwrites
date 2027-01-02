/**
 * Captures viewport screenshots and "first useful content" measurements for public routes.
 *
 * Usage:
 *   node scripts/preview/screens.mjs --base https://www.unicodesnwrites.tech --label before
 *   node scripts/preview/screens.mjs --base http://127.0.0.1:3100 --label after
 *   node scripts/preview/screens.mjs --summary          # writes screens/summary.md from both reports
 *
 * Output: screens/<label>/<desktop|mobile>/<route>.png and screens/<label>/report.json
 * Read-only: only GET page loads, one Tab key press and opening the mobile menu.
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

const VIEWPORTS = {
  desktop: { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

const SEL = {
  listing: (prefix) => `main a[href^="${prefix}"]`,
  video: 'main iframe[src*="youtube"], main button[aria-label*="play" i], main a[aria-label*="play" i], main [data-video] button',
  article: 'main article .prose p, main article p, main .prose p',
  course: 'main a[href*="/learn/"], main a[href*="/courses/"][href*="lesson"], main button:not([aria-label*="menu" i])',
  product: 'main button:not([aria-label*="menu" i]), main a[href*="checkout"], main [data-price]',
  form: 'main form input:not([type="hidden"]), main form textarea, form input:not([type="hidden"])',
  prose: 'main article p, main .prose p, main p',
};

async function discover() {
  const picks = { standalone: null, noVideo: null, last: null, product: null, all: [] };
  try {
    const res = await fetch(`${SOURCE}/api/posts?limit=50`);
    const { posts = [] } = await res.json();
    picks.all = posts.map((p) => p.slug);
    picks.standalone = posts.find((p) => !p.seriesId)?.slug ?? null;
    const inSeries = posts.filter((p) => p.seriesId).sort((a, b) => (b.seriesPart || 0) - (a.seriesPart || 0));
    picks.last = inSeries[0]?.slug ?? null;
    // An article "has video" when its page embeds or links a YouTube part.
    for (const p of [...posts].reverse()) {
      const html = await (await fetch(`${SOURCE}/blog/${p.slug}`)).text();
      if (!/youtube\.com\/(embed|watch)|i\.ytimg\.com|youtube-nocookie|lite-youtube/i.test(html)) {
        picks.noVideo = p.slug;
        break;
      }
    }
  } catch (error) {
    console.warn('post discovery failed:', error.message);
  }
  try {
    const products = await (await fetch(`${SOURCE}/api/products`)).json();
    picks.product = products[0]?.slug ?? null;
  } catch (error) {
    console.warn('product discovery failed:', error.message);
  }
  return picks;
}

function routeList(picks) {
  const r = [
    ['/', 'main a[href^="/blog/"], main a[href^="/courses/"], main a[href^="/videos/"]'],
    ['/videos', `${SEL.video}, ${SEL.listing('/videos/')}`],
    ['/videos/llm-inference', SEL.video],
    ['/blog', 'main a[href^="/blog/"]:not([href^="/blog/series"])'],
    ['/blog/series', SEL.listing('/blog/series/')],
    ['/blog/series/how-a-chatbot-answers-you', 'main a[href^="/blog/"]:not([href^="/blog/series"])'],
    ['/blog/your-chatbot-writes-one-word-at-a-time', SEL.article],
    ['/blog/let-a-small-model-guess-and-a-big-model-check', SEL.article],
  ];
  const seen = new Set(r.map(([p]) => p));
  for (const slug of [picks.standalone, picks.noVideo, picks.last]) {
    if (slug && !seen.has(`/blog/${slug}`)) {
      r.push([`/blog/${slug}`, SEL.article]);
      seen.add(`/blog/${slug}`);
    }
  }
  r.push(
    ['/courses', SEL.listing('/courses/')],
    ['/courses/teach-a-small-ai-to-think', SEL.course],
    ['/projects', `${SEL.listing('/projects/')}, main h2, main h3`],
    ['/portfolio', `${SEL.listing('/portfolio/')}, ${SEL.listing('/projects/')}, main h2`],
    ['/products', SEL.listing('/products/')],
  );
  if (picks.product) r.push([`/products/${picks.product}`, SEL.product]);
  // Robin's pages are in the repository, and their figures only show further down.
  r.push(['/blog/introducing-robin', SEL.article], ['/projects/robin', SEL.prose], ['/products/robin', SEL.prose]);
  r.push(
    ['/newsletter', 'main input[type="email"], main a[href^="/newsletter/"]'],
    ['/about', SEL.prose],
    ['/contact', SEL.form],
    ['/search', 'main input'],
    ['/start', 'main a[href^="/blog/"], main a[href^="/courses/"], main a[href^="/videos/"]'],
    ['/privacy', SEL.prose],
    ['/terms', SEL.prose],
    ['/refund-policy', SEL.prose],
    ['/shipping-policy', SEL.prose],
    ['/login', SEL.form],
    ['/signup', SEL.form],
    ['/forgot-password', SEL.form],
  );
  return r;
}

const fileName = (route) => (route === '/' ? 'home' : route.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '_')) + '.png';

/** Article layout checks on this build: header, video card playback, Discussion sign-in, closing Next section. */
async function checkArticle(page, dir, route) {
  const out = {};
  const shell = page.locator('#blog-post-shell');
  out.watchItHeading = await shell.locator('h2', { hasText: /^Watch it$/ }).count();
  out.citeButton = await page.getByText('Cite this post').count();
  out.seriesCard = await page.getByText(/^Blog Series$/i).count();
  out.headerMeta = await shell.locator('header').evaluate((h) => /\bviews\b|min read|part \d+ of \d+/i.test(h.textContent || ''));
  out.byline = await shell.getByText(/^By .+ · Published/).count();
  const play = shell.locator('button[aria-label^="Play video"]:not([tabindex="-1"])').first();
  out.videoCard = (await play.count()) > 0;
  if (out.videoCard) {
    out.iframesBeforePlay = await shell.locator('iframe').count();
    await play.focus();
    await page.keyboard.press('Enter');
    const frame = shell.locator('iframe').first();
    await frame.waitFor({ timeout: 5000 }).catch(() => {});
    const src = (await frame.getAttribute('src').catch(() => null)) || '';
    out.playLoadsNocookie = src.includes('youtube-nocookie.com/embed/');
    out.playCaptionsOn = src.includes('cc_load_policy=1');
  }
  const signIn = page.locator('#comments a', { hasText: /^Sign in$/ }).first();
  await signIn.waitFor({ timeout: 8000 }).catch(() => {});
  if (await signIn.count()) {
    out.signInHref = await signIn.getAttribute('href');
    out.signInPrimary = /\bbg-primary\b/.test((await signIn.getAttribute('class')) || '');
    await signIn.focus();
    out.signInFocusable = await signIn.evaluate((a) => document.activeElement === a);
  }
  const next = page.locator('#article-next-heading');
  out.nextSection = (await next.count()) > 0;
  if (out.nextSection) {
    out.nextLinks = await page.locator('section[aria-labelledby="article-next-heading"] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    out.nextAfterComments = await page.evaluate(() => {
      const c = document.getElementById('comments');
      const n = document.getElementById('article-next-heading');
      return Boolean(c && n && (c.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
  }
  await page.locator(out.nextSection ? '#article-next-heading' : '#comments').first().scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(dir, fileName(route).replace(/\.png$/, '_end.png')), fullPage: false });
  return out;
}

/**
 * Article navigation clicks with real pointer events (Playwright refuses a click an
 * overlay would intercept). Runs on production (before) and this build (after).
 */
async function checkArticleNavigation(context, base, vpName) {
  const route = '/blog/your-chatbot-writes-one-word-at-a-time';
  const out = { route };
  const inView = (page, id) => page.evaluate((hid) => {
    const el = document.getElementById(hid);
    if (!el) return null;
    const top = el.getBoundingClientRect().top;
    return { top: Math.round(top), ok: top >= 0 && top < window.innerHeight * 0.5 };
  }, id);
  const fresh = async () => {
    const page = await context.newPage();
    await page.goto(base + route, { waitUntil: 'networkidle', timeout: 45_000 }).catch(() => page.waitForLoadState('domcontentloaded'));
    await page.waitForTimeout(800);
    return page;
  };
  const attempt = async (name, fn) => {
    const page = await fresh();
    try {
      out[name] = await fn(page);
    } catch (error) {
      out[name] = { ok: false, error: String(error.message || error).split('\n')[0].slice(0, 160) };
    }
    await page.close();
  };

  // 1. Contents: desktop side navigator, or the phone "In this article" sheet.
  await attempt('contents', async (page) => {
    const target = 'why-this-matters';
    if (vpName === 'mobile') {
      await page.getByRole('button', { name: 'Open table of contents' }).click({ timeout: 5000 });
      await page.getByRole('dialog', { name: 'Article table of contents' }).getByRole('button', { name: /Why this matters/ }).click({ timeout: 5000 });
    } else {
      await page.locator('aside').getByRole('button', { name: /Why this matters/ }).first().click({ timeout: 5000 });
    }
    await page.waitForTimeout(2500);
    const pos = await inView(page, target);
    const dialogOpen = await page.getByRole('dialog', { name: 'Article table of contents' }).count();
    return { ok: Boolean(pos?.ok) && dialogOpen === 0, headingTop: pos?.top ?? null, hash: new URL(page.url()).hash, dialogOpen };
  });

  // 2. Next in this series (old series card on production, closing section on this build).
  await attempt('nextArticle', async (page) => {
    const closing = page.locator('section[aria-labelledby="article-next-heading"] a[href^="/blog/"]');
    const link = (await closing.count()) ? closing.first() : page.locator('#blog-post-shell a[href^="/blog/"]', { hasText: /^NEXT/ }).first();
    const href = await link.getAttribute('href');
    await link.scrollIntoViewIfNeeded();
    await Promise.all([page.waitForURL((u) => u.pathname === href, { timeout: 15000 }), link.click({ timeout: 5000 })]);
    return { ok: new URL(page.url()).pathname === href, href, landed: new URL(page.url()).pathname };
  });

  // 3. The article's own video: Play loads the player in place.
  await attempt('playVideo', async (page) => {
    const play = page.locator('#blog-post-shell button[aria-label^="Play video"]:not([tabindex="-1"])').first();
    await play.scrollIntoViewIfNeeded();
    await play.click({ timeout: 5000 });
    const frame = page.locator('#blog-post-shell iframe[src*="youtube-nocookie.com/embed/"]').first();
    await frame.waitFor({ timeout: 5000 });
    return { ok: true, src: ((await frame.getAttribute('src')) || '').replace(/\?.*/, '') };
  });

  // 4. Next video (this build only): lands on that part of the series page.
  await attempt('nextVideo', async (page) => {
    const link = page.locator('section[aria-labelledby="article-next-heading"] a[href^="/videos/"]').first();
    if (!(await link.count())) return { ok: null, note: 'no next-video link on this page' };
    const href = await link.getAttribute('href');
    await link.scrollIntoViewIfNeeded();
    await Promise.all([page.waitForURL((u) => u.pathname === href.split('#')[0], { timeout: 15000 }), link.click({ timeout: 5000 })]);
    await page.waitForTimeout(1500);
    const anchor = href.split('#')[1];
    const pos = anchor ? await inView(page, anchor) : null;
    return { ok: Boolean(pos?.ok), href, landed: new URL(page.url()).pathname + new URL(page.url()).hash, partTop: pos?.top ?? null };
  });

  return out;
}

async function capture(base, label) {
  const { chromium } = await import('@playwright/test');
  const picks = await discover();
  console.log('Picked articles:', JSON.stringify({ standalone: picks.standalone, noVideo: picks.noVideo, lastInstallment: picks.last, product: picks.product }));
  const routes = routeList(picks);
  const browser = await chromium.launch();
  const report = { base, label, picks, results: {} };

  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    const dir = path.join(OUT, label, vpName);
    fs.mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ ...vp, reducedMotion: 'reduce', colorScheme: 'dark' });
    for (const [route, selector] of routes) {
      const page = await context.newPage();
      const row = { route, viewport: vpName, height: vp.viewport.height };
      try {
        const resp = await page.goto(base + route, { waitUntil: 'networkidle', timeout: 45_000 }).catch(async () => page.waitForLoadState('domcontentloaded'));
        row.status = resp?.status?.() ?? null;
        await page.waitForTimeout(800);
        const found = await page.evaluate((sel) => {
          const els = [...document.querySelectorAll(sel)].filter((e) => {
            const r = e.getBoundingClientRect();
            const style = getComputedStyle(e);
            return r.height > 0 && r.width > 0 && style.visibility !== 'hidden' && style.display !== 'none' && (e.tagName !== 'P' || (e.textContent || '').trim().length > 40);
          });
          els.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
          const e = els[0];
          if (!e) return null;
          return { top: Math.round(e.getBoundingClientRect().top + window.scrollY), what: `${e.tagName.toLowerCase()}: ${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('href') || '').trim().replace(/\s+/g, ' ').slice(0, 60)}` };
        }, selector);
        row.firstTop = found?.top ?? null;
        row.what = found?.what ?? 'NONE';
        row.inView = found ? found.top + 40 <= vp.viewport.height : false;
        await page.screenshot({ path: path.join(dir, fileName(route)), fullPage: route.endsWith('robin') });

        if (label === 'after' && /^\/blog\/(?!series)[^/]+$/.test(route)) {
          row.article = await checkArticle(page, dir, route);
        }

        if (route === '/') {
          await page.keyboard.press('Tab');
          row.firstTab = await page.evaluate(() => {
            const a = document.activeElement;
            return a ? `${a.tagName.toLowerCase()}: ${(a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40)} -> ${a.getAttribute('href') || ''}` : null;
          });
          if (vpName === 'mobile') {
            const menu = page.locator('header button[aria-label*="menu" i], header button[aria-expanded]').first();
            row.mobileMenuButton = (await menu.count()) > 0;
            if (row.mobileMenuButton) {
              await menu.click();
              await page.waitForTimeout(500);
              row.mobileMenuOpens = await page.evaluate(() => [...document.querySelectorAll('a[href="/blog"], a[href="/courses"]')].some((a) => {
                const r = a.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.top >= 0 && r.top < window.innerHeight;
              }));
              await page.screenshot({ path: path.join(dir, 'home_menu_open.png'), fullPage: false });
            }
          }
        }
      } catch (error) {
        row.error = String(error.message || error).slice(0, 200);
      }
      report.results[`${vpName} ${route}`] = row;
      console.log(`${label} ${vpName.padEnd(7)} ${String(row.inView).padEnd(5)} ${String(row.firstTop).padStart(5)}  ${route}  ${row.what || row.error || ''}`);
      await page.close();
    }
    report.navigation = report.navigation || {};
    report.navigation[vpName] = await checkArticleNavigation(context, base, vpName).catch((error) => ({ error: String(error.message || error).slice(0, 200) }));
    console.log(`${label} ${vpName} navigation`, JSON.stringify(report.navigation[vpName]));
    await context.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, label, 'report.json'), JSON.stringify(report, null, 2));
}

function summary() {
  const load = (label) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(OUT, label, 'report.json'), 'utf8'));
    } catch {
      return { results: {} };
    }
  };
  const before = load('before');
  const after = load('after');
  const keys = [...new Set([...Object.keys(after.results), ...Object.keys(before.results)])];
  const cell = (r) => (!r ? '—' : r.error ? `error` : `${r.inView ? '✅' : '❌'} ${r.firstTop ?? '—'}px`);
  const lines = [
    '## First useful content in the initial viewport',
    '',
    'Desktop 1366×768, mobile 390×844. ✅ = the first useful element starts at least 40px above the fold. Before = production, after = this branch with real published content.',
    '',
    `Picked: standalone \`${after.picks?.standalone ?? before.picks?.standalone}\`, no-video \`${after.picks?.noVideo ?? before.picks?.noVideo}\`, last installment \`${after.picks?.last ?? before.picks?.last}\``,
    '',
    '| Viewport | Route | Before | After | After: first element |',
    '|---|---|---|---|---|',
    ...keys.map((k) => {
      const [vp, route] = k.split(' ');
      return `| ${vp} | \`${route}\` | ${cell(before.results[k])} | ${cell(after.results[k])} | ${(after.results[k]?.what || '').replace(/\|/g, '/')} |`;
    }),
    '',
    '### Keyboard and mobile nav (after)',
    '',
    `- Desktop first Tab: ${after.results['desktop /']?.firstTab ?? '—'}`,
    `- Mobile first Tab: ${after.results['mobile /']?.firstTab ?? '—'}`,
    `- Mobile menu button: ${after.results['mobile /']?.mobileMenuButton ?? '—'}, opens: ${after.results['mobile /']?.mobileMenuOpens ?? '—'}`,
    '',
    '### Article navigation clicks (`/blog/your-chatbot-writes-one-word-at-a-time`)',
    '',
    '| Viewport | Control | Before (production) | After (this build) |',
    '|---|---|---|---|',
    ...['desktop', 'mobile'].flatMap((vp) => ['contents', 'nextArticle', 'playVideo', 'nextVideo'].map((k) => {
      const fmt = (r) => { const v = r?.navigation?.[vp]?.[k]; if (!v) return '—'; const { ok, ...rest } = v; return `${ok === true ? '✅' : ok === null ? '·' : '❌'} ${JSON.stringify(rest).replace(/\|/g, '/')}`; };
      return `| ${vp} | ${k} | ${fmt(before)} | ${fmt(after)} |`;
    })),
    '',
    '### Article checks (after)',
    '',
    '| Viewport | Article | Checks |',
    '|---|---|---|',
    ...Object.values(after.results).filter((r) => r.article).map((r) => `| ${r.viewport} | \`${r.route}\` | ${Object.entries(r.article).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(' ') : v}`).join(', ')} |`),
  ];
  fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
}

if (args.includes('--assert-navigation')) {
  const after = JSON.parse(fs.readFileSync(path.join(OUT, 'after', 'report.json'), 'utf8'));
  const failures = Object.entries(after.navigation || {}).flatMap(([vp, checks]) =>
    checks?.error ? [`${vp}: ${checks.error}`] : Object.entries(checks).filter(([, v]) => v && typeof v === 'object' && v.ok === false).map(([k, v]) => `${vp} ${k}: ${JSON.stringify(v)}`));
  if (!after.navigation) failures.push('no navigation results');
  if (failures.length) {
    console.error(['Article navigation failures:', ...failures].join(String.fromCharCode(10)));
    process.exit(1);
  }
  console.log('Article navigation: all clicks passed');
  process.exit(0);
}

if (args.includes('--summary')) {
  summary();
} else {
  const base = arg('base');
  const label = arg('label');
  if (!base || !label) {
    console.error('Usage: node scripts/preview/screens.mjs --base <url> --label <before|after>');
    process.exit(2);
  }
  capture(base.replace(/\/$/, ''), label).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
