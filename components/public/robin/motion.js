// The movement in the article is Robin's own: the same outlines, speeds and curves as in the program, redrawn in the browser.
let root, signal, observers = [];      // set by start(), for the one article on the page
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };

// ---- the bird, drawn from its pose exactly as the program draws it
const POSE = { ready: [-.76, .67, .63, .62, .12, .10, .170, -.180, .05, -.7853982, 1], glide: [-.68, .86, .40, .60, .13, .06, .185, -.165, .05, -.7853982, 1], circle: [-.70, .82, .46, .58, .13, .07, .185, -.170, .05, 0, .86], dive: [-.86, .40, .72, .74, .10, .34, .120, -.110, .04, -.7853982, 1.02] };
function arc(o, a, b, k) {
  const n = 22, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), s = k * L; if (Math.abs(s) < 1e-4) { o.push(a); return; }
  const R = (L * L / 4 + s * s) / (2 * Math.abs(s)), g = s > 0 ? 1 : -1, nx = dy / L, ny = -dx / L, cx = (a[0] + b[0]) / 2 - nx * g * (R - Math.abs(s)), cy = (a[1] + b[1]) / 2 - ny * g * (R - Math.abs(s)), t0 = Math.atan2(a[1] - cy, a[0] - cx); let d = Math.atan2(b[1] - cy, b[0] - cx) - t0; d -= Math.round(d / 6.2831853) * 6.2831853;
  for (let i = 0; i < n; i++) o.push([cx + R * Math.cos(t0 + d * i / n), cy + R * Math.sin(t0 + d * i / n)]);
}
// p: nose, wing tip x y, tail, where wing meets tail x y, the bend of the three edges, turn, size
function outline(p) { const h = []; arc(h, [0, p[0]], [p[1], p[2]], p[6]); arc(h, [p[1], p[2]], [p[4], p[5]], p[7]); arc(h, [p[4], p[5]], [0, p[3]], p[8]); h.push([0, p[3]]); for (let i = h.length; i-- > 1;) h.push([-h[i][0], h[i][1]]); return h; }
const beak = (() => { const p = POSE.ready, c = Math.cos(p[9]), s = Math.sin(p[9]); return outline(p).map(([x, y]) => { y -= p[0]; return [x * c - y * s, x * s + y * c]; }); })();
function pointer(g, x, y, k, pressed) {
  k *= pressed ? .91 : 1; const path = new Path2D(); beak.forEach(([a, b], i) => i ? path.lineTo(x + a * k, y + b * k) : path.moveTo(x + a * k, y + b * k)); path.closePath();
  if (pressed) { g.beginPath(); g.arc(x, y, k * .6, 0, 7); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); g.strokeStyle = 'rgba(23,23,26,.7)'; g.lineWidth = 1.6; g.stroke(); }
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 4.5; g.save(); g.translate(.6, 1.6); g.stroke(path); g.restore(); g.strokeStyle = '#FAF9F7'; g.lineWidth = 3.2; g.stroke(path); g.fillStyle = '#17171A'; g.fill(path);
}
function mark(svg, pose) { const p = POSE[pose], c = Math.cos(p[9]), s = Math.sin(p[9]), o = outline(p); let A = 0, m = 0; o.forEach((a, i) => { const b = o[(i + 1) % o.length], q = a[0] * b[1] - b[0] * a[1]; A += q; m += (a[1] + b[1]) * q; }); const ys = o.map(q => q[1]), mid = (m / (3 * A) + (Math.min(...ys) + Math.max(...ys)) / 2) / 2, h = o.map(([x, y]) => { y -= mid; return [x * c - y * s, x * s + y * c].map(v => (v * p[10] * 50).toFixed(1)); }); svg.setAttribute('viewBox', '-50 -50 100 100'); svg.innerHTML = '<path d="M' + h.map(q => q.join(' ')).join('L') + 'Z"/>'; }

// ---- the pen
const PEN = { ink: '', black: '#17171A', white: '#FFFFFF', red: '#E5484D', darkred: '#A32A2F', orange: '#F2762E', amber: '#E8A33D', gold: '#E0A526', yellow: '#FACC15', lime: '#84CC16', green: '#2E9E5B', darkgreen: '#1E6B3E', lightgreen: '#9BD8A6', teal: '#14A89A', cyan: '#22B8D6', skyblue: '#8CCBF2', lightblue: '#A9D5F5', blue: '#3B7DE8', darkblue: '#1F3F8A', navy: '#1D2F5E', purple: '#8B5CD6', violet: '#8B5CD6', pink: '#F08BB4', magenta: '#D9469B', brown: '#8A5A3A', darkbrown: '#5B3A25', tan: '#D8B48A', beige: '#EBDCC3', cream: '#F7EFDD', skin: '#F2C7A5', grey: '#8E8E93', gray: '#8E8E93', lightgrey: '#D3D3D6', lightgray: '#D3D3D6', darkgrey: '#55555A', darkgray: '#55555A', silver: '#C4C4C8', maroon: '#7C2338' };
const tone = w => /^#[0-9a-f]{6}/i.test(w) ? w.slice(0, 7) : /^#[0-9a-f]{3}/i.test(w) ? '#' + [...w.slice(1, 4)].map(c => c + c).join('') : PEN[w];
function readStroke(line) {
  const s = { colour: null, width: 5, fill: null }; let t = line.trim(), got = false, bare = false;
  for (;;) {
    t = t.replace(/^[\s,;|]+/, ''); if (!t) return null;
    if (/^[Mm][\s\d.-]/.test(t)) { if (bare) s.width = 0; s.d = t; return s; }
    const w = t.match(/^[^\s,;|]+/)[0], l = w.toLowerCase(); t = t.slice(w.length); let f = l.match(/^fill[=:](.*)$/);
    if (l == 'text') { const m = t.match(/^[\s,]*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)\s+(.*)$/); if (!m) return null; s.x = +m[1]; s.y = +m[2]; s.size = +m[3]; s.text = m[4].replace(/^"(.*)"$/, '$1'); return s; }
    if (l == 'fill') { const m = t.match(/^\s*([^\s,]+)/); t = t.slice(m[0].length); f = [0, m[1].toLowerCase()]; }
    if (f) { if (!/^(none|transparent|no)$/.test(f[1])) s.fill = f[1] == 'ink' ? '#17171A' : tone(f[1]) || '#D3D3D6'; continue; }
    if (/^[\d.]/.test(l)) { s.width = Math.min(400, parseFloat(l)); continue; } if (l == 'none') { bare = got = true; continue; }
    if (!got && tone(l) !== undefined) { got = true; s.colour = tone(l) || null; continue; } got = true;
  }
}
let dice = 2463534242; const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return ((dice >>> 0) & 0xFFFF) / 65535; };
const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
function trace(d) {       // points 2.4 apart, a little unsteady: no hand draws a perfectly straight line
  probe.setAttribute('d', d); const T = probe.getTotalLength(), raw = []; let cur = [], last = null; if (!T) return [];
  for (let s = 0; s <= T + 2.39; s += 2.4) { const q = probe.getPointAtLength(Math.min(s, T)), p = [q.x, q.y]; if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) > 4.8) { if (cur.length > 1) raw.push(cur); cur = []; } cur.push(p); last = p; } if (cur.length > 1) raw.push(cur);
  return raw.map(p => { const at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const L = Math.max(.1, at[at.length - 1]), a = roll() * 6.28, b = roll() * 6.28, closed = Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 3;
    const q = p.length < 4 ? p : p.map((z, i) => { const u = p[Math.max(0, i - 1)], v = p[Math.min(p.length - 1, i + 1)], dx = v[0] - u[0], dy = v[1] - u[1], n = Math.max(.01, Math.hypot(dx, dy)), s = at[i], o = .75 * Math.min(1, s / 14, (L - s) / 14) * (Math.sin(s * .023 + a) + .55 * Math.sin(s * .061 + b)); return [z[0] - dy / n * o, z[1] + dx / n * o]; }); return { p: q, at, L, b, closed }; });
}
const thick = (l, s, w) => { let t = l.closed ? 1 : Math.max(0, Math.min(1, Math.min(s, l.L - s) / 11)); t *= 2 - t; if (l.L < 8) t = 1; return Math.max(.8, w * (.52 + .48 * t) * (1 + .11 * Math.sin(s * .017 + l.b))); };
const ease = t => t - .08 * Math.sin(6.2831853 * t);
const pale = c => { const n = parseInt(c.slice(1), 16); return (n >> 16 & 255) * 3 + (n >> 8 & 255) * 6 + (n & 255) > 1500; };
class Pen {
  constructor(stage, box, dark) { this.stage = stage; this.cv = $('canvas', stage); this.g = this.cv.getContext('2d'); this.low = document.createElement('canvas'); this.top = document.createElement('canvas'); this.dark = dark; this.box = box; this.s = []; this.size(); }
  size() { const W = this.stage.clientWidth, H = this.stage.clientHeight, d = Math.min(2, devicePixelRatio || 1); this.W = W; this.H = H; const [x, y, w, h] = this.box, k = Math.min(W / w, H / h); this.z = k * d; this.ox = (W * d - w * this.z) / 2 - x * this.z; this.oy = (H * d - h * this.z) / 2 - y * this.z; for (const c of [this.cv, this.low, this.top]) c.width = W * d, c.height = H * d; }
  load(lines) { dice = 2463534242; this.s = []; for (const x of lines) this.add(x); this.reset(); }
  add(x) { const s = readStroke(x); if (!s) return; s.col = s.colour || (this.dark ? '#FAF9F7' : '#17171A'); s.halo = pale(s.col) ? 'rgb(0,0,0)' : 'rgb(255,255,255)'; if (s.text) { s.tw = s.text.length * s.size * .46; s.L = s.tw * 1.6; s.l = []; } else { s.l = trace(s.d); s.L = s.l.reduce((a, l) => a + l.L, 0); if (!s.l.length) return; s.w = s.width <= 0 ? 0 : Math.max(1.3, s.width); } this.s.push(s); }
  reset() { this.cur = 0; this.at = -1; this.travel = 0; this.from = [this.box[0] + this.box[2] / 2, this.box[1] + this.box[3] / 2]; for (const c of [this.low, this.top]) c.getContext('2d').clearRect(0, 0, c.width, c.height); this.paint(); }
  todo() { let t = 0; for (let i = this.cur; i < this.s.length; i++) t += Math.max(70, this.s[i].L / 1.5) + 55; return t; }
  tip(s, d) { if (s.text) return [s.x + s.tw * Math.min(1, d / s.L), s.y + s.size * (.72 + .1 * Math.sin(d * .16))]; for (const l of s.l) { if (d <= l.L || l == s.l[s.l.length - 1]) { let i = l.at.findIndex(v => v >= Math.min(d, l.L)); return l.p[i < 0 ? l.p.length - 1 : i]; } d -= l.L; } }
  ink(c, s, a, b, halo) {
    const g = c.getContext('2d'); g.setTransform(this.z, 0, 0, this.z, this.ox, this.oy); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = halo ? s.halo : s.col;
    if (s.text) { g.save(); g.beginPath(); g.rect(s.x - s.size, s.y - s.size, s.size + s.tw * Math.min(1, b / s.L) + (b >= s.L ? s.size * 3 : 0), s.size * 3); g.clip(); g.font = `${s.size}px "Segoe Print","Ink Free","Bradley Hand","Comic Sans MS",cursive`; g.textBaseline = 'top'; if (halo) { g.lineWidth = 6.8; g.strokeText(s.text, s.x, s.y); } else g.fillText(s.text, s.x, s.y); g.restore(); return; }
    if (!s.w) return; for (const l of s.l) { if (b <= 0) break; if (a < l.L) for (let i = 0; i + 1 < l.p.length; i++) { if (l.at[i + 1] < a) continue; if (l.at[i] >= b) break; g.lineWidth = thick(l, (l.at[i] + l.at[i + 1]) / 2, s.w) + (halo ? 3.4 : 0); g.beginPath(); g.moveTo(...l.p[i]); g.lineTo(...l.p[i + 1]); g.stroke(); } a -= l.L; b -= l.L; }
  }
  flood(s) { const g = this.top.getContext('2d'); g.setTransform(this.z, 0, 0, this.z, this.ox, this.oy); g.fillStyle = s.fill; g.beginPath(); for (const l of s.l) l.p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.fill('evenodd'); }
  lay(s, a, b) { this.ink(this.low, s, a, b, true); if (b >= s.L && s.fill && !s.text) { this.flood(s); this.ink(this.top, s, 0, s.L, false); } else this.ink(this.top, s, a, b, false); }
  step(ms) {       // one moment of drawing, at the program's own pace: a long drawing goes faster, so nobody has to wait for it
    if (this.cur >= this.s.length) return false; ms *= Math.max(1, Math.min(9, this.todo() / 3200)); let pt = this.from;
    while (ms > 0 && this.cur < this.s.length) {
      const s = this.s[this.cur];
      if (this.at < 0) { const to = this.tip(s, 0), need = Math.max(25, Math.min(95, Math.hypot(to[0] - this.from[0], to[1] - this.from[1]) / 4.2)), take = Math.min(ms, need * (1 - this.travel)); this.travel += take / need; ms -= take; pt = [this.from[0] + (to[0] - this.from[0]) * this.travel, this.from[1] + (to[1] - this.from[1]) * this.travel]; if (this.travel < .999) break; this.at = 0; }
      const full = Math.max(70, s.L / 1.5), take = Math.min(ms, full * (1 - this.at)), a = this.at; this.at = Math.min(1, a + take / full); ms -= take; if (this.at > .9995) this.at = 1; const s0 = a <= 0 ? -1 : ease(a) * s.L, s1 = this.at >= 1 ? s.L + 1 : ease(this.at) * s.L; this.lay(s, s0, s1); pt = this.tip(s, Math.min(s1, s.L)); if (this.at >= 1) { this.from = pt; this.cur++; this.at = -1; this.travel = 0; }
    }
    this.paint(pt); return true;
  }
  finish() { while (this.cur < this.s.length) { this.lay(this.s[this.cur], -1, this.s[this.cur].L + 1); this.cur++; } this.paint(); }
  paint(pt) { const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.globalAlpha = .89; g.drawImage(this.low, 0, 0); g.globalAlpha = 1; g.drawImage(this.top, 0, 0); if (pt) { const d = this.cv.width / this.W; g.setTransform(d, 0, 0, d, 0, 0); pointer(g, (this.ox + pt[0] * this.z) / d, (this.oy + pt[1] * this.z) / d, 17, false); } }
}

// ---- the captions: a line appears at the bottom, older ones roll up and fade
class Captions {
  constructor(strip) { this.strip = strip; this.list = $('.cc-rows', strip); this.rows = []; }
  clear() { this.rows = []; this.list.textContent = ''; this.strip.classList.remove('on'); }
  put(kind, text) { const r = el('div', 'cc-row ' + kind, kind == 'you' ? '\u201C' + text + '\u201D' : text); this.list.append(r); this.rows.push(r); while (this.rows.length > 3) this.rows.shift().remove(); this.rows.forEach((x, i) => x.classList.toggle('old', i < this.rows.length - 1)); this.strip.classList.add('on'); if (!calm.matches) r.animate([{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: getComputedStyle(r).opacity }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const seen = (e, f, at = .35) => { const o = new IntersectionObserver(x => f(x[x.length - 1].isIntersecting), { threshold: at }); o.observe(e); observers.push(o); };
const on = (e, k, f, more) => e.addEventListener(k, f, { signal, ...more });

// ---- the opening: a real request, its real strokes, at the real pace
function opening(stage, show) {
  const pen = new Pen(stage, show[0].box, true), cc = new Captions($('.cc', stage)), button = $('.play', stage.parentElement); let run = 0, paused = false, visible = false, frame = 0, last = 0, n = 0;
  const say = t => { button.textContent = t; };
  const still = () => { cc.clear(); pen.box = show[n].box; pen.size(); pen.load(show[n].strokes); pen.finish(); cc.put('you', show[n].say); cc.put('saying', show[n].said); };
  async function play() {
    const me = ++run; paused = false; say('Pause'); await rest(1600, me);      // the finished picture first, then how it came about
    for (;; n = (n + 1) % show.length) {
      const s = show[n]; if (!s.more) { cc.clear(); pen.box = s.box; pen.size(); pen.load(s.strokes); } else { s.strokes.forEach(x => pen.add(x)); }
      await rest(s.more ? 500 : 150, me); if (me != run) return; cc.put('you', s.say); await rest(450, me); if (me != run) return; cc.put('doing', 'Thinking'); await rest(700, me); if (me != run) return; cc.put('doing', s.doing);
      last = performance.now(); await new Promise(done => { const go = t => { if (me != run) return done(); const dt = Math.min(50, t - last); last = t; if (paused || !visible) { frame = requestAnimationFrame(go); return; } pen.step(dt) ? frame = requestAnimationFrame(go) : done(); }; frame = requestAnimationFrame(go); }); if (me != run) return; pen.paint();
      cc.put('saying', s.said); await rest(4200, me); if (me != run) return;
    }
  }
  const rest = async (ms, me) => { for (let t = 0; t < ms && me == run;) { await wait(50); if (!paused && visible) t += 50; } };
  signal.addEventListener('abort', () => { run++; });
  on(button, 'click', () => { if (!run || calm.matches && !run) { play(); return; } paused = !paused; say(paused ? 'Play' : 'Pause'); });
  seen(stage, v => { visible = v; if (v && !run && !calm.matches) play(); }, .2); still(); if (calm.matches) say('Play'); let w = 0; on(window, 'resize', () => { if (stage.clientWidth == w) return; w = stage.clientWidth; const c = pen.cur; pen.size(); const all = pen.cur >= pen.s.length; for (const k of [pen.low, pen.top]) k.getContext('2d').clearRect(0, 0, k.width, k.height); pen.cur = 0; const s = pen.s; for (; pen.cur < (all ? s.length : c); pen.cur++) pen.lay(s[pen.cur], -1, s[pen.cur].L + 1); pen.paint(); });
}

// ---- pointers: how each one flies, and how many can
function flock(stage) {
  const cv = $('canvas', stage), g = cv.getContext('2d'), birds = []; let W, H, d, busy = false, count = 1; const size = () => { d = Math.min(2, devicePixelRatio || 1); W = stage.clientWidth; H = stage.clientHeight; cv.width = W * d; cv.height = H * d; }; size(); on(window, 'resize', () => { size(); draw(performance.now()); });
  const fly = (i, x, y) => { let b = birds[i]; if (!b) b = birds[i] = { x: W / 2, y: H / 2 }; Object.assign(b, { x0: b.x, y0: b.y, x1: x, y1: y, t0: performance.now(), hit: 0 }); const far = Math.hypot(x - b.x, y - b.y); b.dur = calm.matches ? 1 : Math.min(260, 90 + far * .14); if (!busy) busy = true, requestAnimationFrame(draw); };
  function draw(t) { g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); let more = false; for (const b of birds) { const k = Math.max(0, Math.min(1, (t - b.t0) / b.dur)), e = 1 - Math.pow(1 - k, 3), up = Math.sin(k * Math.PI) * Math.min(40, Math.abs(b.x1 - b.x0) * .12); b.x = b.x0 + (b.x1 - b.x0) * e; b.y = b.y0 + (b.y1 - b.y0) * e - up; if (k >= 1 && !b.hit) b.hit = t; const p = b.hit && t - b.hit < 180; if (k < 1 || p) more = true; pointer(g, b.x, b.y, birds.length > 60 ? 12 : 17, p); } busy = more; if (more) requestAnimationFrame(draw); }
  const spread = n => { birds.length = Math.min(birds.length, n); const c = Math.ceil(Math.sqrt(n * W / H)), r = Math.ceil(n / c); for (let i = 0; i < n; i++) fly(i, (i % c + .5) * W / c - 6, (Math.floor(i / c) + .5) * H / r - 6); };
  $$('button[data-n]', stage.parentElement).forEach(b => on(b, 'click', () => { count = +b.dataset.n; $$('button[data-n]', stage.parentElement).forEach(x => x.setAttribute('aria-pressed', x == b)); spread(count); }));
  on(stage, 'pointerdown', e => { const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (count == 1) fly(0, x, y); else birds.forEach((b, i) => { const a = i * 2.39996, q = 9 * Math.sqrt(i); fly(i, x + Math.cos(a) * q, y + Math.sin(a) * q); }); });
  let once = false; seen(stage, v => { if (v && !once) once = true, spread(count); });
}

// ---- a real run, one picture a step. Where Robin pointed at a spot in the picture, its bird flies there first
function film(fig, f) {
  const img = $('img', fig), cap = $('.film-step', fig), clock = $('.film-time', fig), range = $('input', fig), button = $('.play', fig), bird = $('.film-bird', fig), n = f.steps.length; let i = 0, going = false, timer = 0, swap = 0; range.max = n - 1;
  const show = k => {
    i = k; const s = f.steps[k], still = calm.matches; clearTimeout(swap); cap.textContent = s.text; clock.textContent = s.t.toFixed(1) + ' s'; range.value = k; range.setAttribute('aria-valuetext', `${s.t.toFixed(1)} seconds: ${s.text}`); img.alt = s.text; fig.classList.toggle('asks', !!s.ask);
    if (s.at) { bird.style.left = s.at[0] / f.w * 100 + '%'; bird.style.top = s.at[1] / f.h * 100 + '%'; bird.classList.add('on'); bird.classList.remove('hit'); swap = setTimeout(() => { bird.classList.add('hit'); img.src = s.img; }, still ? 0 : 300); } else { img.src = s.img; bird.classList.remove('hit'); if (!k || k == n - 1) bird.classList.remove('on'); }
  };
  const stop = () => { going = false; clearTimeout(timer); button.textContent = 'Play'; }, next = () => { if (i >= n - 1) return stop(); const gap = Math.max(900, (f.steps[i + 1].t - f.steps[i].t) * 1000 + (f.steps[i].ask ? 1800 : 0)); timer = setTimeout(() => { show(i + 1); next(); }, gap); };
  signal.addEventListener('abort', () => { stop(); clearTimeout(swap); });
  on(button, 'click', () => { if (going) return stop(); going = true; button.textContent = 'Pause'; if (i >= n - 1) show(0); next(); }); on(range, 'input', () => { stop(); show(+range.value); }); for (const s of f.steps) { const p = new Image(); p.src = s.img; } show(calm.matches ? n - 1 : 0); let once = false; seen(fig, v => { if (v && !once && !calm.matches) { once = true; button.click(); } else if (!v && going) stop(); }, .6);
}

/** Starts everything that moves inside `element`. Returns a function that stops it all. */
export function start(element, DATA) {
  const stop = new AbortController(); root = element; signal = stop.signal; observers = [];
  const watching = observers; signal.addEventListener('abort', () => watching.forEach(o => o.disconnect()));
  $$('svg[data-bird]').forEach(s => mark(s, s.dataset.bird));
  const box = $('#films'); box.textContent = '';
  for (const f of DATA.films) {
    const fig = el('figure'), h = el('h3', '', f.title), p = el('p', 'say', '\u201C' + f.say + '\u201D'), c = el('div', 'film'); c.style.setProperty('--shape', f.shape || '16 / 10');
    const img = el('img'); img.width = f.w; img.height = f.h; const foot = el('div', 'film-foot'), b = el('button', 'play', 'Play'), s = el('span', 'film-step'), t = el('span', 'film-time'), r = el('input'); b.type = 'button'; r.type = 'range'; r.min = 0; r.step = 1; r.setAttribute('aria-label', 'Step through: ' + f.title); foot.append(b, s, t, r); const view = el('div', 'film-view'), fly = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fly.setAttribute('class', 'film-bird'); fly.setAttribute('viewBox', '-2 -2 34 34'); fly.setAttribute('aria-hidden', 'true'); fly.innerHTML = '<path d="M' + beak.map(p => p.map(v => (v * 17).toFixed(1)).join(' ')).join('L') + 'Z"/>'; view.append(img, fly); c.append(view, foot); fig.append(h, p, c); if (f.after) fig.append(el('figcaption', '', f.after)); box.append(fig); film(fig, f);
  }
  { const box = $('#player'), v = box.querySelector('video'), list = box.querySelector('ul'); list.textContent = ''; const pick = (f, play) => {
    v.pause(); v.poster = '/robin/video/' + f.k + '.jpg'; v.src = '/robin/video/' + f.k + '.mp4'; v.setAttribute('aria-label', f.title + ', a video with music and no speech');
    box.querySelector('h3').textContent = f.title; box.querySelector('.say').textContent = f.exact ? '\u201C' + f.say + '\u201D' : 'Asked for ' + f.say + '.'; box.querySelector('.under').textContent = f.after;
    for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.k === f.k); if (play) v.play().catch(() => {});
  };
  for (const f of DATA.watch) { const li = el('li'), b = el('button'), img = el('img'); b.type = 'button'; b.dataset.k = f.k; img.src = '/robin/video/' + f.k + '.jpg'; img.alt = ''; img.width = 1280; img.height = 720; img.loading = 'lazy'; b.append(img, el('span', '', f.title)); b.onclick = () => pick(f, true); li.append(b); list.append(li); }
  pick(DATA.watch[0]); }
  opening($('#opening'), DATA.show); flock($('#flock'));
  const tip = el('div', 'robin-tip'); tip.setAttribute('role', 'status'); document.body.append(tip); const hint = e => { const c = e.target.closest?.('[data-tip]'); if (!c) { tip.classList.remove('on'); return; } const q = c.getBoundingClientRect(); tip.textContent = c.dataset.tip; const w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, q.left + q.width / 2 - w / 2)) + 'px'; tip.style.top = (q.top > 60 ? q.top - tip.offsetHeight - 8 : q.bottom + 8) + 'px'; tip.classList.add('on'); };
  for (const k of ['pointerover', 'focusin']) on(document, k, hint); on(window, 'scroll', () => tip.classList.remove('on'), { passive: true });
  signal.addEventListener('abort', () => tip.remove());
  return () => stop.abort();
}
