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
        await page.screenshot({ path: path.join(dir, fileName(route)), fullPage: false });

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
  ];
  fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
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
