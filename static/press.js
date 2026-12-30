// Draws zine pages. The editor, the small previews and the finished pages all come from here, so what you lay out is what gets printed.
export const W = 1100, H = 1700;
export const FONTS = { Anton: ["Tall", 1.16], Bowl: ["Fat", 1.16], Marker: ["Marker", 1.22], Elite: ["Typewriter", 1.32], Dirt: ["Worn", 1.14] };
export const INK = "#1b1a18", PAPER = "#f1eee4";
export const uid = () => Math.random().toString(36).slice(2, 10);
export const rng = seed => { let s = 2166136261; for (const c of String(seed)) s = Math.imul(s ^ c.charCodeAt(0), 16777619); return () => { s = Math.imul(s ^ s >>> 15, 2246822507) + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 13, 3266489909); return ((t ^ t >>> 16) >>> 0) / 4294967296; }; };
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const pen = canvas(1, 1).getContext("2d");

/* ---------- words ---------- */
const scrapFont = r => ["Anton", "Bowl", "Marker", "Elite", "Dirt"][Math.floor(r() * 5)];
function scrap(el, i, ch) {              // one cut-out letter. The same letter in the same place always looks the same.
  const r = rng(el.id + i + ch), font = scrapFont(r), k = Math.floor(r() * 5), size = el.size * (.8 + r() * .22); pen.font = `${size}px ${font}`;
  const w = pen.measureText(ch).width; return { ch, font, size, w: w + el.size * .24, turn: (r() - .5) * .16, up: (r() - .5) * el.size * .12, look: k, wide: w, r };
}
export function setType(el) {            // breaks the words into lines
  const lh = el.size * (el.style == "cut" ? 1.24 : FONTS[el.font][1]), pad = el.style == "strip" ? el.size * .3 : 0, max = Math.max(el.size * .5, el.w - pad * 2); pen.font = `${el.size}px ${el.font}`; let at = 0;
  const width = s => { if (el.style != "cut") return pen.measureText(s).width; let w = 0; [...s].forEach((c, i) => w += c == " " ? el.size * .3 : scrap(el, at + i, c).w); return w; }, lines = [];
  for (const para of el.text.split("\n")) {
    let rest = para; do {
      let cut = rest.length, line = rest;
      if (width(line) > max) { const words = rest.split(/(?<= )/); line = ""; while (words.length && width((line + words[0]).trimEnd()) <= max) line += words.shift(); if (!line) { line = [...rest][0]; for (const c of [...rest].slice(1)) { if (width(line + c) > max) break; line += c; } } cut = line.length; }
      const shown = line.trimEnd(); lines.push({ text: shown, at, w: width(shown) }); at += cut; rest = rest.slice(cut);
    } while (rest); at++;
  }
  return { lines, lh, pad, h: lines.length * lh + pad * .6 };
}
export function fit(el) {                // after the words change: same top edge, new height
  if (el.type != "text") return el; const h = setType(el).h, d = (h - el.h) / 2, a = el.rot || 0; el.cx -= Math.sin(a) * d; el.cy += Math.cos(a) * d; el.h = h; return el;
}
function drawText(g, el) {
  const { lines, lh, pad } = setType(el), top = -el.h / 2 + pad * .3, x0 = l => el.align == "center" ? -l.w / 2 : el.align == "right" ? el.w / 2 - pad - l.w : -el.w / 2 + pad;
  g.textAlign = "left"; g.textBaseline = "alphabetic";
  lines.forEach((l, n) => {
    const y = top + n * lh; let x = x0(l);
    if (el.style == "cut") { [...l.text].forEach((c, i) => {
      if (c == " ") { x += el.size * .3; return; } const s = scrap(el, l.at + i, c), h = el.size * 1.12, w = s.w - el.size * .03, r = s.r; g.save(); g.translate(x + s.w / 2, y + lh / 2 + s.up); g.rotate(s.turn);
      const [bg, fg] = [[el.color, el.back], [el.back, el.color], [el.back, el.color], ["#bdb9ae", el.color], [el.color, el.back]][s.look], q = () => (r() - .5) * el.size * .1;
      g.beginPath(); g.moveTo(-w / 2 + q(), -h / 2 + q()); g.lineTo(w / 2 + q(), -h / 2 + q()); g.lineTo(w / 2 + q(), h / 2 + q()); g.lineTo(-w / 2 + q(), h / 2 + q()); g.closePath(); g.fillStyle = bg; g.fill();
      if (s.look == 1 || s.look == 2) { g.strokeStyle = el.color; g.lineWidth = Math.max(1.5, el.size * .012); g.setLineDash([el.size * .04, el.size * .04]); g.stroke(); g.setLineDash([]); }
      g.font = `${s.size}px ${s.font}`; const m = g.measureText(c); g.fillStyle = fg; g.fillText(c, -s.wide / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); g.restore(); x += s.w; }); return; }
    if (el.style == "strip" && l.text) { const r = rng(el.id + n), q = () => (r() - .5) * el.size * .07; g.fillStyle = el.back; g.beginPath(); g.moveTo(x - pad + q(), y + q() - pad * .1); g.lineTo(x + l.w + pad + q(), y + q() - pad * .1); g.lineTo(x + l.w + pad + q(), y + lh + q()); g.lineTo(x - pad + q(), y + lh + q()); g.fill(); }
    g.font = `${el.size}px ${el.font}`; const m = g.measureText("x"), a = m.fontBoundingBoxAscent, d = m.fontBoundingBoxDescent; g.fillStyle = el.color; g.fillText(l.text, x, y + (lh - a - d) / 2 + a);
  });
}

/* ---------- stickers: each draws itself centred, w by h, in ink c and fill f ---------- */
const rough = (g, pts, seed, by) => { const r = rng(seed); g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x + (r() - .5) * by, y + (r() - .5) * by)); g.closePath(); };
const starPts = (n, w, h, inner) => Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI - Math.PI / 2, k = i % 2 ? inner : 1; return [Math.cos(a) * w / 2 * k, Math.sin(a) * h / 2 * k]; });
const line = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.stroke(); };
const disc = (g, x, y, r, c) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fillStyle = c; g.fill(); };
export const STICKERS = {
  record: ["Record", 420, 420, (g, w, h, c, f) => { g.scale(w / 100, h / 100); disc(g, 0, 0, 50, c); for (const a of [-.9, 2.24]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 47, a, a + .42); g.fillStyle = "#8a867c"; g.globalAlpha = .55; g.fill(); g.globalAlpha = 1; } g.strokeStyle = "#8a867c"; g.lineWidth = .35; for (let r = 20; r < 48; r += 2.3) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } disc(g, 0, 0, 17, f); disc(g, 0, 0, 1.7, c); }],
  cassette: ["Cassette", 520, 330, (g, w, h, c, f) => { g.scale(w / 160, h / 100); g.beginPath(); g.roundRect(-78, -48, 156, 96, 7); g.fillStyle = c; g.fill(); g.beginPath(); g.roundRect(-67, -39, 134, 60, 4); g.fillStyle = f; g.fill(); g.fillStyle = c; g.fillRect(-60, -30, 120, 1.6); g.fillRect(-60, -22, 120, 1.6); g.beginPath(); g.roundRect(-42, -13, 84, 25, 12); g.fill(); for (const x of [-26, 26]) { disc(g, x, -.5, 8.6, f); g.fillStyle = c; for (let i = 0; i < 6; i++) { g.save(); g.translate(x, -.5); g.rotate(i * Math.PI / 3); g.fillRect(-1.1, -8.8, 2.2, 3.6); g.restore(); } } g.fillStyle = f; g.fillRect(-12, -6.5, 24, 12); g.beginPath(); g.moveTo(-46, 48); g.lineTo(-40, 29); g.lineTo(40, 29); g.lineTo(46, 48); g.closePath(); line(g, f, 1.6); for (const x of [-26, 26]) disc(g, x, 40, 3, f); }],
  headphones: ["Headphones", 400, 400, (g, w, h, c, f) => { g.scale(w / 100, h / 100); g.beginPath(); g.arc(0, 4, 36, Math.PI, 0); line(g, c, 9); for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s * 36 - 11, 2, 22, 38, 9); g.fillStyle = c; g.fill(); g.beginPath(); g.roundRect(s * 27 - 4, 7, 8, 28, 4); g.fillStyle = f; g.fill(); line(g, c, 2); } }],
  note: ["Notes", 300, 340, (g, w, h, c) => { g.scale(w / 100, h / 110); g.fillStyle = c; for (const [x, y] of [[-26, 38], [26, 28]]) { g.save(); g.translate(x, y); g.rotate(-.35); g.beginPath(); g.ellipse(0, 0, 18, 12.5, 0, 0, 7); g.fill(); g.restore(); } g.beginPath(); g.moveTo(-16, 38); g.lineTo(-16, -38); g.lineTo(43, -52); g.lineTo(43, 26); g.lineTo(36, 26); g.lineTo(36, -28); g.lineTo(-9, -17); g.lineTo(-9, 38); g.fill(); }],
  cat: ["Reverb", 420, 380, (g, w, h, c, f) => { g.scale(w / 110, h / 100); g.fillStyle = c; g.beginPath(); g.moveTo(-34, 48); g.bezierCurveTo(-52, 10, -34, -4, -26, -10); g.lineTo(-30, -46); g.lineTo(-13, -31); g.quadraticCurveTo(0, -35, 13, -31); g.lineTo(30, -46); g.lineTo(26, -10); g.bezierCurveTo(34, -4, 52, 10, 34, 48); g.closePath(); g.fill(); g.beginPath(); g.moveTo(35, 44); g.bezierCurveTo(62, 40, 56, 8, 46, 12); line(g, c, 7); g.fillStyle = f; g.beginPath(); g.moveTo(0, -22); g.bezierCurveTo(4, -10, 16, -8, 11, 0); g.bezierCurveTo(6, 6, -6, 6, -11, 0); g.bezierCurveTo(-16, -8, -4, -10, 0, -22); g.fill(); g.beginPath(); g.moveTo(-9, 6); g.quadraticCurveTo(0, 11, 9, 6); g.quadraticCurveTo(13, 26, 0, 34); g.quadraticCurveTo(-13, 26, -9, 6); g.fill(); for (const x of [-13, 13]) { g.beginPath(); g.ellipse(x, 46, 9, 5, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x * 1.05, -15, 5, 5.6, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.ellipse(x * 1.05, -15, 1.7, 4.6, 0, 0, 7); g.fill(); g.fillStyle = f; } g.fillStyle = c; g.beginPath(); g.moveTo(-3, -8); g.lineTo(3, -8); g.lineTo(0, -4.5); g.fill(); g.beginPath(); for (const s of [-1, 1]) for (const y of [-5, -1]) { g.moveTo(s * 13, y); g.lineTo(s * 40, y * 1.8 + 1); } line(g, c, .9); }],
  block: ["Block", 520, 200, (g, w, h, c, f, s) => { rough(g, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], s, 8); g.fillStyle = c; g.fill(); }],
  frame: ["Box", 520, 360, (g, w, h, c, f, s) => { rough(g, [[-w / 2 + 5, -h / 2 + 5], [w / 2 - 5, -h / 2 + 5], [w / 2 - 5, h / 2 - 5], [-w / 2 + 5, h / 2 - 5]], s, 8); g.fillStyle = f; g.fill(); line(g, c, 7); }],
  circle: ["Circle", 340, 340, (g, w, h, c) => { g.beginPath(); g.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); g.fillStyle = c; g.fill(); }],
  ring: ["Hand-drawn circle", 420, 260, (g, w, h, c, f, s) => { const r = rng(s); g.beginPath(); for (let i = 0; i <= 44; i++) { const a = i / 40 * Math.PI * 2 - 2.2, k = .94 - i * .0025 + (r() - .5) * .02; g[i ? "lineTo" : "moveTo"](Math.cos(a) * w / 2 * k, Math.sin(a) * h / 2 * k); } line(g, c, 9); }],
  burst: ["Burst", 380, 380, (g, w, h, c) => { rough(g, starPts(14, w, h, .74), 3, 3); g.fillStyle = c; g.fill(); }],
  star: ["Star", 300, 300, (g, w, h, c, f, s) => { rough(g, starPts(5, w, h, .42), s, 6); g.fillStyle = c; g.fill(); }],
  heart: ["Heart", 300, 280, (g, w, h, c) => { g.scale(w / 100, h / 92); g.beginPath(); g.moveTo(0, 46); g.bezierCurveTo(-70, 0, -48, -46, -22, -46); g.bezierCurveTo(-8, -46, 0, -34, 0, -26); g.bezierCurveTo(0, -34, 8, -46, 22, -46); g.bezierCurveTo(48, -46, 70, 0, 0, 46); g.fillStyle = c; g.fill(); }],
  arrow: ["Arrow", 340, 170, (g, w, h, c) => { const x = w / 2 - 12, y = h / 2 - 12; g.beginPath(); g.moveTo(-x, y * .8); g.quadraticCurveTo(-w * .1, -y * 1.1, x, -y * .1); g.moveTo(x - 62, -y * .1 - 48); g.lineTo(x, -y * .1); g.lineTo(x - 66, -y * .1 + 34); line(g, c, 11); }],
  rule: ["Line", 700, 40, (g, w, h, c, f, s) => { const r = rng(s); g.beginPath(); g.moveTo(-w / 2 + 6, 0); for (let i = 1; i <= 14; i++) g.lineTo(-w / 2 + 6 + (w - 12) * i / 14, (r() - .5) * 6); line(g, c, 9); }],
  bubble: ["Speech bubble", 520, 340, (g, w, h, c, f) => { const b = h * .36; g.beginPath(); g.ellipse(0, -h * .1, w / 2 - 6, b, 0, 1.95, 1.45 + Math.PI * 2); g.lineTo(-w * .24, h / 2 - 6); g.closePath(); g.fillStyle = f; g.fill(); line(g, c, 8); }],
  scrap: ["Torn paper", 560, 300, (g, w, h, c, f, s) => { const r = rng(s), n = Math.max(8, Math.round(w / 22)), p = []; for (let i = 0; i <= n; i++) p.push([-w / 2 + w * i / n, -h / 2 + r() * 15]); p.push([w / 2, h / 2 - 10]); for (let i = n; i >= 0; i--) p.push([-w / 2 + w * i / n, h / 2 - r() * 20]); g.beginPath(); p.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.closePath(); g.save(); g.shadowColor = "#0006"; g.shadowBlur = 16; g.shadowOffsetY = 5; g.fillStyle = f; g.fill(); g.restore(); g.strokeStyle = "#8a867c"; g.lineWidth = 1.5; g.stroke(); }],
  tape: ["Tape", 300, 84, (g, w, h, c, f) => { const p = [], n = 7; for (let i = 0; i <= n; i++) p.push([-w / 2 + (i % 2) * 7, -h / 2 + h * i / n]); for (let i = n; i >= 0; i--) p.push([w / 2 - (i % 2) * 7, -h / 2 + h * i / n]); g.beginPath(); p.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.closePath(); g.globalAlpha *= .78; g.fillStyle = f == "#ffffff" ? "#e8dca0" : f; g.fill(); }],
  dots: ["Dots", 420, 420, (g, w, h, c) => { g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip(); g.fillStyle = c; const n = 26; for (let y = 0, k = 0; y <= h + n; y += n / 2, k++) for (let x = k % 2 * n / 2; x <= w + n; x += n) { const r = 1.5 + 9.5 * (1 - y / h); if (r > 0) { g.beginPath(); g.arc(x - w / 2, y - h / 2, r, 0, 7); g.fill(); } } }],
  checks: ["Checks", 700, 100, (g, w, h, c, f) => { const n = Math.max(1, Math.round(h / 50)), m = Math.max(1, Math.round(w / (h / n))); for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) { g.fillStyle = (x + y) % 2 ? f : c; g.fillRect(-w / 2 + x * w / m, -h / 2 + y * h / n, w / m + .6, h / n + .6); } }],
  barcode: ["Barcode", 300, 180, (g, w, h, c, f) => { g.fillStyle = f; g.fillRect(-w / 2, -h / 2, w, h); const r = rng("33"); g.fillStyle = c; let x = -w / 2 + w * .06; while (x < w / 2 - w * .08) { const b = w * (.008 + Math.floor(r() * 3) * .009); g.fillRect(x, -h / 2 + h * .08, b, h * .66); x += b + w * (.009 + Math.floor(r() * 3) * .008); } g.font = `${h * .16}px Elite`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText("33 45 78", 0, h / 2 - h * .06, w * .8); }],
};

/* ---------- the copier: turns a drawing into two colors, with dots for the shades in between ---------- */
const N = 512; let warpX, warpY, patch, grit;
function noises() {
  if (warpX) return; const r = rng("glass"), soft = (cell) => { const n = N / cell, g = Float32Array.from({ length: n * n }, () => r()), out = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / cell, Y = y / cell, i = X | 0, j = Y | 0, s = t => t * t * (3 - 2 * t), a = s(X - i), b = s(Y - j), i2 = (i + 1) % n, j2 = (j + 1) % n; out[y * N + x] = (g[j * n + i] * (1 - a) + g[j * n + i2] * a) * (1 - b) + (g[j2 * n + i] * (1 - a) + g[j2 * n + i2] * a) * b; } return out; };
  warpX = soft(16); warpY = soft(16); patch = soft(64); grit = Float32Array.from({ length: N * N }, () => r());
}
export function copier(c, ink, paper, { q = 1, hard = false, worn = true } = {}) {
  noises(); const w = c.width, h = c.height, g = c.getContext("2d", { willReadFrequently: true }), src = g.getImageData(0, 0, w, h), s = src.data, out = g.createImageData(w, h), o = out.data, L = new Uint8Array(w * h), [ir, ig, ib] = rgb(ink), [pr, pg, pb] = rgb(paper);
  for (let i = 0, k = 0; i < L.length; i++, k += 4) L[i] = (s[k] * 77 + s[k + 1] * 150 + s[k + 2] * 29) >> 8;
  const P = Math.max(5, Math.round(13 * q)), wave = Float32Array.from({ length: P }, (_, i) => Math.cos(i / P * Math.PI * 2) * .25), sh = worn ? 4.4 * q : 0, st = 1 / q;
  for (let y = 0, i = 0, k = 0; y < h; y++) { const Y = ((y * st) | 0) % N * N; for (let x = 0; x < w; x++, i++, k += 4) {
    const n = Y + (((x * st) | 0) % N); let X = x, Z = y; if (sh) { X += Math.round((warpX[n] - .5) * sh); Z += Math.round((warpY[n] - .5) * sh); X = X < 0 ? 0 : X >= w ? w - 1 : X; Z = Z < 0 ? 0 : Z >= h ? h - 1 : Z; }
    const v = L[Z * w + X] / 255; let on;
    if (hard) on = v < .5; else if (v < .2) on = true; else if (v > .915) on = false; else on = (v - .2) / .715 * .86 + .07 < .5 + wave[(x + y) % P] + wave[((x - y) % P + P) % P];
    if (worn) { const e = grit[n]; if (on) { if (e > 1 - .035 * patch[n] * patch[n] * 2.4) on = false; } else if (e < .0011) on = true; }
    if (on) { o[k] = ir; o[k + 1] = ig; o[k + 2] = ib; } else { o[k] = pr; o[k + 1] = pg; o[k + 2] = pb; } o[k + 3] = s[k + 3];
  } }
  g.putImageData(out, 0, 0); return c;
}

/* ---------- pictures ---------- */
const loaded = new Map(); let redraw = () => {};
export const onPicture = fn => { redraw = fn; };
export function picture(url) { let p = loaded.get(url); if (!p) { const im = new Image(); p = { im, ok: false }; p.ready = new Promise(done => { im.onload = () => { p.ok = true; done(true); redraw(url); }; im.onerror = () => { p.bad = true; done(false); redraw(url); }; }); im.src = url; loaded.set(url, p); if (loaded.size > 120) loaded.delete(loaded.keys().next().value); } return p; }
const looks = new Map();
function developed(el, p, url, q, bg) {  // the picture, cropped to its box, with its look applied
  const w = Math.max(2, Math.round(el.w * q)), h = Math.max(2, Math.round(el.h * q)), key = [url, w, h, el.look, el.ink, bg, el.zoom, el.px, el.py].join(); let c = looks.get(key); if (c) { looks.delete(key); looks.set(key, c); return c; }
  c = canvas(w, h); const g = c.getContext("2d", { willReadFrequently: true }), k = Math.max(w / p.im.width, h / p.im.height) * (el.zoom || 1), iw = p.im.width * k, ih = p.im.height * k; g.imageSmoothingQuality = "high"; if (el.look && el.look != "photo") { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); } g.drawImage(p.im, (w - iw) * (el.px ?? .5), (h - ih) * (el.py ?? .5), iw, ih);
  if (el.look == "dots") copier(c, el.ink, bg, { q, worn: false }); else if (el.look == "hard") copier(c, el.ink, bg, { q, hard: true, worn: false });
  else if (el.look == "wash") { const d = g.getImageData(0, 0, w, h), a = d.data, i = rgb(el.ink), b = rgb(bg); for (let n = 0; n < a.length; n += 4) { const v = Math.min(1, Math.max(0, ((a[n] * 77 + a[n + 1] * 150 + a[n + 2] * 29) / 65280 - .06) * 1.12)); for (let m = 0; m < 3; m++) a[n + m] = i[m] + (b[m] - i[m]) * v; } g.putImageData(d, 0, 0); }
  looks.set(key, c); if (looks.size > 60) looks.delete(looks.keys().next().value); return c;
}
function drawPic(g, el, o) {
  const w = el.w, h = el.h, url = el.src && o.base + el.src, p = url && picture(url), bg = el.edge == "border" || el.edge == "torn" ? "#ffffff" : o.under;
  if (!p?.ok) { if (!o.guides) return; g.fillStyle = "#8a867c33"; g.fillRect(-w / 2, -h / 2, w, h); g.setLineDash([16, 12]); g.strokeStyle = "#8a867c"; g.lineWidth = 4; g.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4); g.setLineDash([]); g.fillStyle = "#6b675e"; const s = Math.min(38, w / 9); g.font = `${s}px Marker`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p?.bad ? "picture missing" : el.src ? "developing..." : "picture here", 0, 0, w - 20); return; }
  const c = developed(el, p, url, o.q, bg), r = rng(el.id); g.save();
  if (el.edge == "border") { const b = Math.max(10, Math.min(w, h) * .04); g.shadowColor = "#0005"; g.shadowBlur = 14; g.shadowOffsetY = 4; g.fillStyle = "#fff"; g.fillRect(-w / 2 - b, -h / 2 - b, w + b * 2, h + b * 2); g.shadowColor = "transparent"; }
  if (el.edge == "torn") { const edge = by => { const step = 19, pts = [], j = () => r() * by; for (let x = -w / 2; x < w / 2; x += step) pts.push([x, -h / 2 + j()]); for (let y = -h / 2; y < h / 2; y += step) pts.push([w / 2 - j(), y]); for (let x = w / 2; x > -w / 2; x -= step) pts.push([x, h / 2 - j()]); for (let y = h / 2; y > -h / 2; y -= step) pts.push([-w / 2 + j(), y]); g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.closePath(); }; edge(12); g.shadowColor = "#0005"; g.shadowBlur = 12; g.shadowOffsetY = 4; g.fillStyle = "#fff"; g.fill(); g.shadowColor = "transparent"; g.save(); g.scale(1 - 16 / Math.max(17, w), 1 - 16 / Math.max(17, h)); edge(16); g.clip(); g.drawImage(c, -w / 2, -h / 2, w, h); g.restore(); }
  else g.drawImage(c, -w / 2, -h / 2, w, h); g.restore();
  if (el.edge == "taped") for (const s of [-1, 1]) { g.save(); g.translate(s * w * .47, -h * .47); g.rotate(s * .75); STICKERS.tape[3](g, Math.min(200, w * .42), Math.min(62, w * .13), INK, "#e8dca0"); g.restore(); }
}

/* ---------- marker lines: points are kept from -.5 to .5 of the box ---------- */
export function trace(g, el) { const p = el.pts, X = i => p[i][0] * el.w, Y = i => p[i][1] * el.h; g.beginPath(); g.moveTo(X(0), Y(0)); if (p.length == 1) g.lineTo(X(0) + .1, Y(0)); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2); if (p.length > 1) g.lineTo(X(p.length - 1), Y(p.length - 1)); }

/* ---------- a whole page ---------- */
export const underOf = p => p.finish == "copier" ? "#ffffff" : p.paper;
const work = canvas(1, 1);
export function drawPage(target, page, { base = "", guides = false, q = 1, hide = null, raw = false } = {}) {      // target: a canvas of any size
  const copy = page.finish == "copier" && !raw, c = copy || q != 1 ? work : target, w = Math.round(W * q), h = Math.round(H * q); if (c === work && (c.width != w || c.height != h)) { c.width = w; c.height = h; }
  const g = c.getContext("2d", { willReadFrequently: copy }); const k = c === target ? target.width / W : q; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = page.finish == "copier" ? page.solid ? "#1b1a18" : "#ffffff" : page.paper; g.fillRect(0, 0, c.width, c.height);
  const later = [], one = (g, k, el) => {
    g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.translate(el.cx, el.cy); g.rotate(el.rot || 0); if (el.starter) g.globalAlpha = .55;
    if (el.type == "text") drawText(g, el); else if (el.type == "pic") drawPic(g, el, { base, guides, q: k, under: underOf(page) }); else if (el.type == "ink") { trace(g, el); line(g, el.color, el.size); } else STICKERS[el.kind]?.[3](g, el.w, el.h, el.color, el.fill || "#ffffff", el.id); g.restore();
  };
  for (const el of page.els) if (el.id !== hide && (!el.starter || guides)) copy && (el.starter || el.type == "pic" && !el.src) ? later.push(el) : one(g, k, el);      // sample words stay out of the copier, so they're readable
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (copy) { const r = rng(page.id); g.fillStyle = page.solid ? "#fff" : "#1b1a18"; const x = Math.round(w * (.15 + r() * .7)); for (let y = r() * h * .3; y < h; y += 9 * q) g.fillRect(x, y, 2 * q, 4 * q); copier(c, page.ink, page.paper, { q }); }
  if (c !== target) { const t = target.getContext("2d"); t.imageSmoothingQuality = "high"; t.setTransform(1, 0, 0, 1, 0, 0); t.drawImage(c, 0, 0, target.width, target.height); for (const el of later) one(t, target.width / W, el); }
}
export async function finished(page, base) {      // the page as a finished picture
  await Promise.all(page.els.filter(e => e.src).map(e => picture(base + e.src).ready)); const c = canvas(W, H); drawPage(c, page, { base });
  return c.toDataURL("image/jpeg", page.finish == "copier" ? .82 : .9).split(",")[1];
}

/* ---------- making things ---------- */
export const words = (text, font, size, x, y, w, more = {}) => { const el = { id: uid(), type: "text", text, font, size, w, h: 0, cx: x + w / 2, cy: y, rot: 0, color: INK, align: "left", style: "plain", back: "#ffffff", ...more }; el.h = 0; const rot = el.rot; el.rot = 0; fit(el); el.rot = rot; return el; };
export const pic = (x, y, w, h, more = {}) => ({ id: uid(), type: "pic", src: "", cx: x + w / 2, cy: y + h / 2, w, h, rot: 0, look: "photo", ink: INK, edge: "none", zoom: 1, px: .5, py: .5, ...more });
export const sticker = (kind, x, y, w, h, more = {}) => ({ id: uid(), type: "sticker", kind, cx: x + w / 2, cy: y + h / 2, w, h, rot: 0, color: INK, fill: "#ffffff", ...more });
export const blankPage = (more = {}) => ({ id: uid(), finish: "copier", paper: PAPER, ink: INK, solid: false, els: [], ...more });
const S = { starter: true };

/* ---------- starting layouts ---------- */
export const LAYOUTS = {
  cover: ["Cover", () => [words("NAME OF IT", "Bowl", 190, 60, 90, 980, { style: "cut", align: "center", ...S }), words("a zine about something", "Elite", 46, 150, 560, 800, { align: "center", style: "strip", rot: -.012, ...S }), pic(140, 690, 820, 740, { rot: .015 }), words("ISSUE 1", "Anton", 74, 80, 1490, 330, { style: "strip", color: "#ffffff", back: INK, rot: -.02, ...S }), words("free, take one", "Marker", 48, 560, 1510, 460, { align: "right", ...S })]],
  story: ["Story", () => [words("BIG HEADLINE", "Anton", 190, 80, 80, 940, S), words("a line that says what it's about", "Marker", 46, 80, 320, 940, S), sticker("rule", 80, 390, 940, 36), words("Start here. Say it the way you'd say it to somebody leaning on the counter.\n\nPress return for a new paragraph. The words wrap on their own, and you can pull the side of the box to make the column wider or thinner.", "Elite", 46, 80, 470, 450, S), pic(580, 480, 440, 560, { edge: "taped", rot: .02 }), words("The rest of it goes down here.", "Elite", 46, 580, 1100, 440, S)]],
  photo: ["One picture", () => [pic(0, 0, 1100, 1700), words("what this is", "Marker", 56, 80, 1530, 700, { style: "strip", rot: -.015, ...S })]],
  four: ["Four pictures", () => [...[[80, 80, -.02], [570, 100, .015], [80, 860, .012], [570, 840, -.015]].flatMap(([x, y, r]) => [pic(x, y, 450, 560, { rot: r, edge: "border" }), words("caption", "Elite", 44, x, y + 610, 450, { align: "center", ...S })])]],
  list: ["Top five", () => [sticker("block", 80, 90, 940, 230, { rot: -.012 }), words("TOP FIVE", "Anton", 170, 80, 110, 940, { align: "center", color: "#ffffff", rot: -.012, ...S }), ...[1, 2, 3, 4, 5].flatMap(n => [sticker("circle", 80, 200 + n * 235, 130, 130), words(String(n), "Bowl", 76, 80, 218 + n * 235, 130, { align: "center", color: "#ffffff" }), words("name of the thing", "Marker", 56, 260, 190 + n * 235, 760, S), words("and why it's on the list", "Elite", 44, 260, 264 + n * 235, 760, S)])]],
  review: ["Record review", () => [pic(80, 100, 600, 600, { rot: -.025, edge: "border" }), sticker("record", 640, 180, 400, 400), words("RECORD TITLE", "Bowl", 96, 80, 790, 940, S), words("who made it, and when", "Marker", 50, 80, 1030, 940, S), words("What does it sound like? Where were you when you first heard it? Which song do you skip?", "Elite", 48, 80, 1140, 940, S), words("best on side B", "Anton", 60, 80, 1500, 700, { style: "strip", color: "#ffffff", back: INK, rot: .01, ...S })]],
  classifieds: ["Small ads", () => [words("SMALL ADS", "Anton", 190, 60, 50, 980, { align: "center", ...S }), sticker("rule", 60, 285, 980, 36), ...[[60, 350, 470, 380, 0], [570, 350, 470, 380, 1], [60, 770, 980, 330, 0], [60, 1140, 540, 450, 1], [640, 1140, 400, 450, 0]].flatMap(([x, y, w, h, d]) => [sticker("frame", x, y, w, h, { fill: d ? INK : "#ffffff" }), words("WANTED", "Bowl", 62, x + 32, y + 30, w - 64, { color: d ? "#ffffff" : INK, ...S }), words("Say what, and where to find you.", "Elite", 44, x + 32, y + 120, w - 64, { color: d ? "#ffffff" : INK, ...S })])]],
  quote: ["Loud page", () => [sticker("burst", 90, 290, 920, 920), words("SAY IT LOUD", "Bowl", 170, 200, 460, 700, { align: "center", color: "#ffffff", rot: -.06, ...S }), words("and say the rest down here", "Marker", 58, 150, 1360, 800, { align: "center", ...S })]],
  back: ["Back cover", () => [sticker("record", 250, 300, 600, 600), words("THE END", "Bowl", 40, 440, 548, 220, { align: "center" }), words("NEXT ISSUE: SOON", "Marker", 80, 150, 1120, 800, { align: "center", ...S }), words("Made by you. Copied on the machine by the stairs.", "Elite", 44, 150, 1500, 800, { align: "center", ...S })]],
};
