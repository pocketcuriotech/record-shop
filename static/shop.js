// The 3D shop: room, bins, crates, turntable and every animation. Knows nothing about
// where music comes from; app.js tells it what to show and listens through `on`.
import { createStreet } from "./street.js";
import { createCat, spotAt } from "./cat.js";
import * as T from "three";
import { RoomEnvironment } from "./vendor/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "./vendor/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "./vendor/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "./vendor/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "./vendor/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "./vendor/jsm/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "./vendor/jsm/geometries/RoundedBoxGeometry.js";

export async function createShop({ canvas, art, on, shopName, night, low }) {
await Promise.all(["Marker", "Dirt", "Bowl", "Elite", "Anton"].map(f => document.fonts.load(`40px ${f}`).catch(() => {})));
let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
const lerp = (a, b, t) => a + (b - a) * t, HALF = Math.PI / 2;
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- renderer ---------- */
const S = new T.Scene(); S.background = new T.Color("#050403");
const ren = new T.WebGLRenderer({ canvas, antialias: true });
ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; ren.toneMapping = T.ACESFilmicToneMapping;
S.environment = new T.PMREMGenerator(ren).fromScene(new RoomEnvironment(), .04).texture;

/* ---------- small helpers ---------- */
const canvasOf = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); return c; };
const texOf = (c, rep) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t; };
const tex = (w, h, f, rep) => texOf(canvasOf(w, h, f), rep);
const M = (color, roughness = .8, o = {}) => new T.MeshStandardMaterial({ color, roughness, ...o });
const add = (g, m, x = 0, y = 0, z = 0, p = S) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
const box = (w, h, d, m, x, y, z, p) => add(new T.BoxGeometry(w, h, d), m, x, y, z, p);
const rbox = (w, h, d, r, m, x, y, z, p) => add(new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z, p);
const cyl = (a, b, h, m, x, y, z, p, s = 32) => add(new T.CylinderGeometry(a, b, h, s), m, x, y, z, p);
const plane = (w, h, m, x, y, z, ry = 0, rz = 0, p = S) => { const o = add(new T.PlaneGeometry(w, h), m, x, y, z, p); o.rotation.set(0, ry, rz); o.castShadow = false; return o; };
const speck = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${R() < .6 ? "0,0,0" : "255,255,255"},${R() * a})`; const s = rr(.5, 2.6); g.fillRect(R() * w, R() * h, s, s); } };
const hit = (o, type, id) => { o.traverse(c => { c.userData.hit = { type, id }; }); return o; };
const glow = [];   // materials that light up under the blacklight: [material, day, night]
const paper = (t, n = .28) => { const m = M("#fff", .95, { map: t, side: T.DoubleSide, transparent: true, emissive: "#fff", emissiveMap: t, emissiveIntensity: 0 }); glow.push([m, 0, n]); return m; };

/* ---------- sleeves ---------- */
const PAL = [["#f2b632", "#d2402a", "#28305c"], ["#0f5b5e", "#f4e3c1", "#ee7c3a"], ["#e9dfcb", "#1c1c1c", "#c4342b"], ["#4a1d4f", "#f59bb0", "#f6d24c"], ["#1c3f94", "#f1efe6", "#ff5a36"], ["#26402b", "#c9d36b", "#f3ead2"], ["#151515", "#e8e4da", "#8f8a80"], ["#f07ba4", "#fff2d8", "#4056c9"], ["#c9b48a", "#5a2d1c", "#e26d2f"], ["#0d1b2a", "#5fc9d8", "#f4d35e"], ["#d8d2c4", "#e03c78", "#20201f"], ["#7b8f3a", "#f7efe0", "#a83b1e"]];
const wear = (g, w) => {
  g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = w * .012; g.beginPath(); g.arc(w / 2, w / 2, w * .455, 0, 7); g.stroke(); speck(g, w, w, 350, .09);
  g.strokeStyle = "rgba(255,250,235,.4)";
  for (let i = 0; i < 44; i++) { const e = R() * w, q = e + rr(4, 26), s = i % 4; g.lineWidth = rr(.5, 2.4); g.beginPath(); s < 2 ? (g.moveTo(e, s ? w - 1 : 1), g.lineTo(q, s ? w - 1 : 1)) : (g.moveTo(s > 2 ? w - 1 : 1, e), g.lineTo(s > 2 ? w - 1 : 1, q)); g.stroke(); }
};
const abstract = (g, w, k) => {   // textless sleeves for bins you haven't opened
  const [a, b, c] = PAL[k % 12], disc = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; g.fillStyle = a; g.fillRect(0, 0, w, w); const u = w / 10;
  if (k % 6 == 0) for (let r = 6; r > 0; r--) disc(w / 2, w * .55, r * u * .75, [b, c, a][r % 3]);
  if (k % 6 == 1) { g.fillStyle = b; g.fillRect(0, w * .55, w, w * .45); for (let x = 0; x < 8; x++) { g.fillStyle = x % 2 ? c : a; g.fillRect(u * (.8 + x * 1.1), u * (2 + x * .5), u * .8, u * (6 - x * .4)); } }
  if (k % 6 == 2) { disc(w * .5, w * .42, u * 2.6, c); g.fillStyle = b; g.fillRect(0, w * .74, w, u * .5); g.fillRect(0, w * .84, w, u * .25); }
  if (k % 6 == 3) { for (let p = 0; p < 14; p++) { g.save(); g.translate(w / 2, w / 2); g.rotate(p * Math.PI / 7); g.fillStyle = p % 2 ? b : c; g.beginPath(); g.ellipse(0, -u * 2.6, u * .45, u * 1.7, 0, 0, 7); g.fill(); g.restore(); } disc(w / 2, w / 2, u * .8, c); }
  if (k % 6 == 4) { g.strokeStyle = b; g.lineWidth = u * .13; for (let r = 0; r < 7; r++) { g.beginPath(); g.ellipse(w / 2, w / 2, u * 4.4, u * (.8 + r * .6), r * .45, 0, 7); g.stroke(); } disc(w / 2, w / 2, u * 1.1, c); }
  if (k % 6 == 5) for (let y = 0; y < 11; y++) { g.fillStyle = y % 2 ? b : a; g.beginPath(); g.moveTo(0, u * (3 + y * .66)); for (let x = 0; x <= w; x += u / 3) g.lineTo(x, u * (3 + y * .66) + Math.sin(x / u + y * .7) * u * .4); g.lineTo(w, w); g.lineTo(0, w); g.fill(); }
};
const hash = s => { let h = 0; for (const c of String(s)) h = h * 31 + c.charCodeAt(0) | 0; return Math.abs(h); };
const wrap = (g, s, max) => { const out = [""]; for (const w of String(s).split(/\s+/)) { const l = out.at(-1), n = l ? l + " " + w : w; if (l && g.measureText(n).width > max) out.push(w); else out[out.length - 1] = n; } return out; };
const covers = new Map();
function cover(r) {
  let m = covers.get(r.id); if (m) { covers.delete(r.id); covers.set(r.id, m); return m; }
  const [a, b] = PAL[hash(r.id) % 12], W = 512;
  const c = canvasOf(W, W, g => { g.fillStyle = a; g.fillRect(0, 0, W, W); g.fillStyle = b; g.font = "54px Bowl"; const l = wrap(g, r.title, 430).slice(0, 5); l.forEach((s, i) => g.fillText(s, 40, 100 + i * 62, 432)); g.font = "30px Elite"; g.fillText(r.artist || "", 40, 470, 432); wear(g, W); });
  m = M("#fff", .55, { map: texOf(c) }); covers.set(r.id, m);
  if (r.cover) { const i = new Image(); i.onload = () => { const g = c.getContext("2d"), s = Math.min(i.naturalWidth, i.naturalHeight) || W; g.drawImage(i, (i.naturalWidth - s) / 2, (i.naturalHeight - s) / 2, s, s, 0, 0, W, W); wear(g, W); m.map.needsUpdate = true; wake(); }; i.src = art(r.cover); }
  if (covers.size > 220) { const [k, old] = covers.entries().next().value; old.map.dispose(); old.dispose(); covers.delete(k); }
  return m;
}
const edgeM = M("#cfc5ae", .9), backM = M("#fff", .7, { map: tex(512, 512, (g, w) => { g.fillStyle = "#d9cfb8"; g.fillRect(0, 0, w, w); g.fillStyle = "#8d8371"; for (let i = 0; i < 9; i++) g.fillRect(40, 70 + i * 38, 120 + (i * 53) % 110, 7); for (let i = 0; i < 7; i++) g.fillRect(300, 300 + i * 20, 170, 3); wear(g, w); }) });
const sleeveG = new T.BoxGeometry(1, 1, .018); sleeveG.translate(0, .5, 0); sleeveG.clearGroups(); sleeveG.addGroup(0, 24, 0); sleeveG.addGroup(24, 6, 1); sleeveG.addGroup(30, 6, 2);
const sleeve = (r, p = S) => { const o = new T.Mesh(sleeveG, [edgeM, cover(r), backM]); o.castShadow = o.receiveShadow = true; p.add(o); return o; };

/* ---------- the room ---------- */
const W = 18, D = 15, H = 6.1, BACKZ = 12.2, COUCH = -2, RUG = ["#a8481f", "#e0a030", "#5a3a1c"];
const wood = rx => tex(1024, 512, (g, w, h) => { for (let x = 0; x < 16; x++) { g.fillStyle = pick(["#8d5c33", "#80502b", "#96653a", "#875730"]); g.fillRect(x * 64, 0, 64, h); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(50,22,6,${rr(.05, .25)})`; g.lineWidth = rr(.5, 2); const X = x * 64 + R() * 64; g.beginPath(); g.moveTo(X, 0); g.bezierCurveTo(X + rr(-7, 7), h * .3, X + rr(-7, 7), h * .7, X, h); g.stroke(); } g.fillStyle = "rgba(25,10,3,.75)"; g.fillRect(x * 64, 0, 4, h); } }, [rx, 1]);
for (const [w, x, z, ry] of [[W, 0, -D / 2, 0], [D, -W / 2, 0, HALF], [D, W / 2, 0, -HALF]]) plane(w, H, M("#fff", .85, { map: wood(w / 12) }), x, H / 2, z, ry);
const flat = (w, d, m, x, y, z) => { const o = add(new T.PlaneGeometry(w, d), m, x, y, z); o.rotation.x = -HALF; o.castShadow = false; return o; };
const ground = flat(W, D, M("#fff", .95, { map: tex(1024, 1024, (g, w, h) => { g.fillStyle = "#7d5a34"; g.fillRect(0, 0, w, h); speck(g, w, h, 60000, .22); }) }), 0, 0, 0);
const drawRug = ([a, b, c]) => (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 12; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 4; g.strokeRect(44, 44, w - 88, h - 88); for (let y = 0; y < 4; y++) for (let x = 0; x < 13; x++) { const X = 102 + x * 78, Y = 90 + y * 80; g.fillStyle = (x + y) % 2 ? c : b; g.beginPath(); g.moveTo(X, Y - 32); g.lineTo(X + 32, Y); g.lineTo(X, Y + 32); g.lineTo(X - 32, Y); g.fill(); g.fillStyle = a; g.fillRect(X - 8, Y - 8, 16, 16); } speck(g, w, h, 40000, .2); };
const rugC = canvasOf(1140, 420, drawRug(RUG)), rugT = texOf(rugC); flat(11.4, 4.2, paper(rugT, .1), -.4, .012, 3.0);
const joist = M("#5c3a20", .9); for (let i = 0; i < 9; i++) box(.22, .5, D, joist, -8 + i * 2, H - .1, 0); box(W, .1, D, M("#1c1714", 1), 0, H + .3, 0);
const metal = M("#a9adb0", .42, { metalness: .75 }); box(W, .62, 1.15, metal, 0, H - .68, -3.6); for (let i = 0; i < 7; i++) box(.07, .7, 1.23, metal, -7.5 + i * 2.5, H - .68, -3.6);
cyl(.09, .09, W, M("#a05a35", .4, { metalness: .7 }), 0, H - .5, -6.9).rotation.z = HALF;
plane(3.4, .42, paper(tex(680, 84, (g, w, h) => { g.fillStyle = "#e8d23a"; g.fillRect(0, 0, w, h); g.fillStyle = "#161616"; g.font = "54px Marker"; g.textAlign = "center"; g.fillText("mind your head!", w / 2, 60); })), .4, H - .68, -3.01, 0, -.012);
const signC = canvasOf(1640, 300, () => {}), signT = texOf(signC), sign = hit(plane(8.2, 1.5, paper(signT, .75), -1.2, 4.48, -7.44), "sign"); sign.scale.setScalar(.84);
function setName(name) {
  const g = signC.getContext("2d"), w = 1640; g.clearRect(0, 0, w, 300); g.textAlign = "center"; let z = 214; do g.font = `${z -= 4}px Anton`; while (g.measureText(name).width > w - 60 && z > 40);
  g.fillStyle = "rgba(0,0,0,.5)"; g.fillText(name, w / 2 + 8, 194); g.fillStyle = "#f3e3b8"; g.fillText(name, w / 2, 186); g.font = "60px Marker"; g.fillStyle = "#ffb347"; g.fillText("new, used and slightly warped", w / 2, 276); signT.needsUpdate = true; wake();
}
// Flyers: one of each, all invented. [title, small print, paper, ink, second color, font, picture]
const FLYERS = (() => {
  const T2 = Math.PI * 2; let g, K, C;
  const c = (x, y, q, f = K) => { g.beginPath(); g.arc(x, y, q, 0, T2); g.fillStyle = f; g.fill(); }, e = (x, y, a, b, f = K, t = 0) => { g.beginPath(); g.ellipse(x, y, a, b, t, 0, T2); g.fillStyle = f; g.fill(); }, b = (x, y, w, h, f = K, q = 0) => { g.beginPath(); g.roundRect(x, y, w, h, q); g.fillStyle = f; g.fill(); }, p = (f, ...a) => { g.beginPath(); for (let i = 0; i < a.length; i += 2) i ? g.lineTo(a[i], a[i + 1]) : g.moveTo(a[0], a[1]); g.closePath(); g.fillStyle = f; g.fill(); };
  const l = (w, fn, col = K) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = g.lineJoin = "round"; g.beginPath(); fn(); g.stroke(); }, m = (x, y) => g.moveTo(x, y), n = (x, y) => g.lineTo(x, y), qd = (...a) => g.quadraticCurveTo(...a), arc = (x, y, q, a, z) => { g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); g.arc(x, y, q, a, z); }, heart = (x, y, k, f) => { g.beginPath(); g.moveTo(x, y + 9 * k); g.bezierCurveTo(x - 16 * k, y - 2 * k, x - 7 * k, y - 13 * k, x, y - 4 * k); g.bezierCurveTo(x + 7 * k, y - 13 * k, x + 16 * k, y - 2 * k, x, y + 9 * k); g.fillStyle = f; g.fill(); };
  const list = [
    ["VELCRO SUNDAY", "all ages  $5", "#fff04a", "#16140f", "#ff5a2a", "Anton", () => { c(0, 30, 62, C); b(-110, 30, 220, 80, "#fff04a"); for (let k = 0; k < 9; k++) l(7, () => { const a = Math.PI + k * Math.PI / 8; m(Math.cos(a) * 74, 30 + Math.sin(a) * 74); n(Math.cos(a) * 104, 30 + Math.sin(a) * 104); }); for (let k = 0; k < 11; k++) l(5, () => arc(-100 + k * 20, 36, 9, Math.PI, 0)); for (const x of [-22, 22]) c(x, 4, 6); }],
    ["THE DAMP CELLARS", "bring boots", "#6fd8ff", "#10202c", "#fff", "Dirt", () => { for (let k = 0; k < 6; k++) b(-90 + k * 26, -80 + k * 24, 34, 150 - k * 24); for (let k = 0; k < 4; k++) l(8, () => { m(-104, 50 + k * 15); for (let x = -104; x < 104; x += 26) qd(x + 13, 36 + k * 15, x + 26, 50 + k * 15); }, k % 2 ? K : C); }],
    ["LUNCH MONEY RIOT", "bring lunch money", "#ff9a3c", "#1a120a", "#ffe9a8", "Anton", () => { c(0, 0, 88); c(0, 0, 78, C); l(9, () => { m(-44, -34); n(-14, -20); m(44, -34); n(14, -20); }); c(-26, -8, 8); c(26, -8, 8); l(9, () => arc(0, 56, 30, Math.PI + .4, -.4)); for (let k = 0; k < 40; k++) { const a = k / 40 * T2; l(3, () => { m(Math.cos(a) * 78, Math.sin(a) * 78); n(Math.cos(a) * 86, Math.sin(a) * 86); }, C); } }],
    ["GRAVY PLANET", "one night only", "#f4f1e6", "#2b1708", "#b5651d", "Bowl", () => { c(0, -8, 62, C); for (const [x, h] of [[-44, 40], [-20, 74], [6, 50], [30, 86], [50, 34]]) b(x - 8, 10, 17, h, C, 9); l(9, () => g.ellipse(0, -8, 100, 24, -.25, -.2, Math.PI + .2)); for (const [x, y] of [[-88, -80], [80, -78], [92, 60]]) c(x, y, 5); }],
    ["MOTH PARADE", "lights will be on", "#dcd3ff", "#211a3d", "#8a78e0", "Dirt", () => { for (const s of [-1, 1]) { p(C, 0, -20, s * 104, -78, s * 92, 10, s * 26, 18); p(K, 0, 6, s * 74, 26, s * 52, 86, s * 10, 50); c(s * 66, -32, 17, "#fff"); c(s * 66, -32, 8); l(5, () => { m(s * 4, -46); qd(s * 14, -90, s * 44, -96); }); } e(0, 6, 13, 56); }],
    ["SOFT PARKING", "$4 or a snack", "#7dff70", "#0f2410", "#fff", "Marker", () => { g.beginPath(); m(-104, 36); qd(-100, -2, -60, -8); qd(-40, -58, 6, -54); qd(50, -50, 62, -8); qd(108, 0, 104, 42); qd(70, 74, 44, 44); qd(10, 90, -22, 46); qd(-70, 76, -104, 36); g.fillStyle = K; g.fill(); p(C, -44, -12, -28, -40, 2, -42, 2, -12); p(C, 14, -12, 14, -42, 38, -36, 48, -12); e(-58, 56, 24, 15); e(58, 60, 28, 12); }],
    ["HAM RADIO ROMANCE", "over and out", "#ff6fae", "#2a0a1a", "#fff", "Elite", () => { l(8, () => { m(-44, 92); n(0, -50); n(44, 92); m(-30, 48); n(30, 48); m(-17, 4); n(17, 4); m(-30, 48); n(17, 4); }); for (const q of [30, 54, 78]) l(6, () => { arc(0, -54, q, -.7, .5); arc(0, -54, q, Math.PI - .5, Math.PI + .7); }, C); heart(0, -56, 2, C); heart(-76, 40, 1.5, K); heart(76, 30, 1.5, K); }],
    ["TUESDAY VOLCANO", "loud and early", "#ffd23c", "#1c0f08", "#e8321f", "Bowl", () => { p(K, -104, 90, -30, -24, 30, -24, 104, 90); p(C, -30, -24, 30, -24, 40, 10, 18, 0, 8, 40, -8, 4, -24, 26); for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * .28; l(8, () => { m(Math.cos(a) * 26, -30 + Math.sin(a) * 20); n(Math.cos(a) * (60 + k % 3 * 12), -30 + Math.sin(a) * (50 + k % 3 * 14)); }, C); } }],
    ["WET CARDBOARD", "acoustic set", "#e2c79a", "#2c1c0c", "#4f8fc0", "Marker", () => { p("#b98a4e", -80, -10, 0, 20, 0, 92, -80, 56); p("#9c6f38", 80, -10, 0, 20, 0, 92, 80, 56); p(K, -80, -10, 0, -36, 80, -10, 0, 20); l(5, () => { m(-80, -10); n(-104, 18); m(80, -10); n(104, 18); }); for (let k = 0; k < 14; k++) l(6, () => { const x = -96 + k * 15, y = -92 + (k * 37) % 46; m(x, y); n(x - 5, y + 18); }, C); }],
    ["THE POLITE GHOSTS", "doors at midnight, please", "#1d1b2b", "#f4f1e6", "#b9a6ff", "Elite", () => { g.beginPath(); m(-58, 90); n(-58, -6); g.arc(0, -6, 58, Math.PI, 0); n(58, 90); qd(40, 64, 20, 88); qd(0, 62, -20, 88); qd(-40, 64, -58, 90); g.fillStyle = K; g.fill(); b(-52, -64, 104, 12, C); b(-34, -110, 68, 50, C); for (const x of [-22, 22]) e(x, -6, 9, 14, "#1d1b2b"); p(C, 0, 40, -26, 28, -26, 54); p(C, 0, 40, 26, 28, 26, 54); }],
    ["DJ THERMOSTAT", "he will not turn it down", "#f4f1e6", "#1a1a1a", "#e23b2e", "Anton", () => { c(0, 0, 92); c(0, 0, 80, "#fff"); for (let k = 0; k < 21; k++) { const a = Math.PI * .8 + k * Math.PI * 1.4 / 20; l(k % 5 ? 3 : 7, () => { m(Math.cos(a) * 74, Math.sin(a) * 74); n(Math.cos(a) * 60, Math.sin(a) * 60); }, k > 13 ? C : K); } l(9, () => { m(0, 0); n(46, -30); }, C); c(0, 0, 12); g.fillStyle = K; g.font = "34px Anton"; g.textAlign = "center"; g.fillText("88°", 0, 60); }],
    ["FAX MACHINE DREAMS", "press start", "#a8f0e0", "#0d2b28", "#fff", "Elite", () => { b(-88, 16, 176, 68, K, 10); b(-52, -92, 104, 116, C); for (let k = 0; k < 4; k++) for (let z = 0; z < 6; z++) if ((k * 3 + z * 5) % 4) c(-38 + z * 15, -72 + k * 18, 3 + (k + z) % 4, K); for (let k = 0; k < 6; k++) c(-66 + k % 3 * 17, 42 + Math.floor(k / 3) * 18, 6, C); b(10, 36, 62, 26, "#7dff70", 3); }],
    ["NIGHT SHIFT FLORIST", "open til 4 am", "#2a1f5c", "#ffe48a", "#ff8ac0", "Marker", () => { c(10, -20, 78); c(44, -36, 64, "#2a1f5c"); for (const [x, y, f] of [[-34, 36, C], [6, 20, "#fff"], [44, 40, "#6fd8ff"]]) { l(5, () => { m(x, y); qd(x * .6, 70, 4, 100); }, "#5fd070"); for (let k = 0; k < 6; k++) c(x + Math.cos(k) * 15, y + Math.sin(k) * 15, 11, f); c(x, y, 9, "#ffb020"); } }],
    ["MICROWAVE CHOIR", "3 min on high", "#ffb7d0", "#2a1018", "#fff04a", "Bowl", () => { b(-100, -58, 200, 124, K, 10); b(-86, -44, 126, 96, C, 6); for (const [x, h] of [[-62, 26], [-24, 34], [14, 24]]) { c(x, 10, 15); e(x, 14, 6, 9, C); b(x - 13, 26, 26, 24); } for (let k = 0; k < 9; k++) c(58 + k % 3 * 15, -6 + Math.floor(k / 3) * 17, 5, C); for (const x of [-50, 10, 66]) { l(5, () => { m(x, -72); n(x, -102); n(x + 16, -96); }); c(x - 6, -72, 8); } }],
    ["THE LOOSE TEETH", "floss first", "#e8f4ff", "#14284a", "#ff5a6e", "Dirt", () => { e(0, 0, 100, 66, C); e(0, 4, 84, 46); for (let k = 0; k < 6; k++) { b(-72 + k * 25, -40 + Math.abs(k - 2.5) * 7, 21, 32, "#fff", 6); if (k != 3) b(-60 + k * 21, 14 - Math.abs(k - 2.5) * 4, 18, 28, "#fff", 6); } g.save(); g.translate(40, 84); g.rotate(.7); b(-10, -14, 20, 30, "#fff", 6); g.restore(); }],
    ["GRANDMA'S AMPLIFIER", "she wants it louder", "#d8f0a8", "#22300c", "#c85a8a", "Marker", () => { b(-80, -52, 160, 140, K, 8); b(-66, -8, 132, 82, C, 4); for (let y = 0; y < 6; y++) l(2, () => { m(-66, 4 + y * 13); n(66, 4 + y * 13); }); for (let k = 0; k < 5; k++) c(-50 + k * 25, -30, 7, "#d8f0a8"); for (let k = 0; k < 9; k++) c(-72 + k * 18, -54, 11, "#fff"); for (const x of [-24, 24]) l(6, () => arc(x, 30, 19, 0, T2), "#fff"); l(6, () => { m(-5, 30); n(5, 30); }, "#fff"); }],
    ["PIGEON COURT", "all rise", "#cfd6de", "#1d2430", "#7a5cff", "Elite", () => { g.translate(0, -14); g.scale(.84, .84); e(4, 30, 62, 44); p(K, 50, 20, 108, 44, 52, 54); c(-44, -34, 30); p("#ff9a3c", -70, -36, -96, -28, -70, -22); c(-52, -38, 6, "#ff9a3c"); e(-28, -4, 20, 26, C); for (let k = 0; k < 7; k++) c(-66 + k * 8, -62 + Math.abs(k - 3) * 5, 10, "#fff"); c(-22, -36, 10, "#fff"); c(-20, -20, 9, "#fff"); l(5, () => { m(-6, 72); n(-6, 96); m(18, 72); n(18, 96); }, "#ff9a3c"); }],
    ["SLOW ELEVATOR", "going down", "#f4f1e6", "#26201a", "#d8a02a", "Anton", () => { b(-76, -92, 152, 186); b(-60, -58, 58, 142, C); b(2, -58, 58, 142, C); p("#fff", -18, -72, -8, -86, 2, -72); p("#e23b2e", 8, -84, 28, -84, 18, -70); for (const [x, y] of [[-32, -6], [32, 18]]) { c(x, y, 11); b(x - 13, y + 13, 26, 52, K, 9); } }],
    ["LASER HEN", "eye protection advised", "#fff04a", "#17140a", "#ff2038", "Bowl", () => { e(6, 34, 66, 46, "#fff"); l(6, () => g.ellipse(6, 34, 66, 46, 0, 0, T2)); p("#fff", 46, 20, 104, -24, 82, 48); l(6, () => { m(50, 6); n(104, -24); n(76, 58); }); c(-34, -20, 28, "#fff"); l(6, () => arc(-34, -20, 28, 0, T2)); for (const x of [-48, -34, -20]) c(x, -50, 10, C); p("#ff9a1f", -60, -18, -82, -8, -60, 0); c(-40, -24, 6); l(9, () => { m(-44, -26); n(-110, -80); m(-44, -22); n(-112, -46); }, C); l(6, () => { m(-6, 78); n(-6, 100); m(20, 78); n(20, 100); }, "#ff9a1f"); }],
    ["NEON CASSEROLE", "potluck to follow", "#1a1030", "#ff4fb0", "#35f0d0", "Dirt", () => { l(9, () => { m(-88, 10); n(-74, 70); n(74, 70); n(88, 10); m(-104, 10); n(104, 10); }); l(8, () => { for (let k = 0; k < 6; k++) arc(-66 + k * 26, 8, 13, Math.PI, 0); }, "#fff04a"); for (const x of [-44, 0, 44]) l(8, () => { m(x, -24); g.bezierCurveTo(x + 22, -44, x - 22, -64, x, -92); }, C); }],
    ["SWAMP TELEPHONE", "nobody's calling", "#a9c77a", "#16260f", "#fff", "Marker", () => { for (let k = 0; k < 7; k++) { const x = -96 + k * 32; l(5, () => { m(x, 96); qd(x + 6, 20, x + 14, -40 - k % 3 * 18); }); e(x + 14, -44 - k % 3 * 18, 7, 19); } b(-52, 6, 104, 66, K, 14); c(0, 38, 24, C); c(0, 38, 9); g.save(); g.translate(0, -12); g.rotate(-.12); b(-66, -14, 132, 20, K, 10); b(-70, -16, 32, 38, K, 10); b(38, -16, 32, 38, K, 10); g.restore(); e(0, 92, 104, 12, "#5f8a3a"); }],
    ["EXTRA PICKLES", "no substitutions", "#f4f1e6", "#163818", "#6fae3a", "Bowl", () => { for (const [x, t] of [[-56, -.3], [0, .05], [56, .35]]) { g.save(); g.translate(x, 0); g.rotate(t); e(0, 0, 27, 82); e(0, 0, 21, 76, C); for (let k = 0; k < 9; k++) c(-9 + k * 7 % 20, -58 + k * 14, 4); g.restore(); } for (const x of [-10, 10]) c(x, -18, 5, "#fff"); l(5, () => arc(0, -2, 10, .2, Math.PI - .2), "#fff"); }],
    ["MOON JANITOR", "sweeping up since '94", "#1b2a52", "#f7edc4", "#ff8a3c", "Elite", () => { g.translate(0, -18); g.scale(.84, .84); c(-14, -6, 78); for (const [x, y, q] of [[-44, -30, 15], [6, 26, 19], [-34, 34, 10], [10, -44, 9]]) c(x, y, q, "#d8cc98"); l(9, () => { m(88, -90); n(34, 60); }, C); p("#fff", 16, 50, 52, 66, 40, 104, -14, 86); for (const [x, y] of [[88, 30], [-100, 70], [70, -20]]) c(x, y, 4); }],
    ["DIAL-UP PRAYER", "please hold the line", "#c9f0ff", "#122a38", "#2d6cdb", "Elite", () => { b(-84, -78, 168, 124, K, 10); b(-70, -64, 140, 96, C, 4); b(-20, 46, 40, 22); b(-56, 66, 112, 14, K, 6); b(-10, -24, 20, 44, "#fff", 3); e(0, -40, 7, 14, "#ffc83c"); for (const s of [-1, 1]) for (const q of [28, 44]) l(4, () => arc(0, -36, q, s > 0 ? -.6 : Math.PI - .6, s > 0 ? .6 : Math.PI + .6), "#fff"); }],
    ["BEIGE THUNDER", "sensible volume", "#e3d5b8", "#3a2f1e", "#a88f5e", "Anton", () => { for (const [x, y, q] of [[-54, -22, 38], [-8, -46, 48], [46, -26, 42]]) c(x, y, q); b(-88, -26, 172, 38, K, 19); p(C, 14, 6, -34, 58, -4, 58, -22, 104, 40, 40, 8, 40, 30, 6); }],
    ["DRUMMER WANTED", "must own drums", "#f4f1e6", "#141414", "#e23b2e", "Marker", () => { c(0, 34, 50); c(0, 34, 40, "#fff"); b(-88, 4, 44, 36, C, 5); b(44, 4, 44, 36, C, 5); b(-42, -42, 38, 30, C, 5); b(4, -42, 38, 30, C, 5); l(5, () => { m(-92, 84); n(-84, -56); m(92, 84); n(84, -56); }); e(-84, -58, 32, 6, K, -.15); e(84, -58, 32, 6, K, .15); }, "tabs"],
    ["LOST CAT", "answers to Reverb. 555-0142", "#fff", "#161616", "#8d8d8d", "Anton", () => { b(-84, -84, 168, 168, "#d9d9d9"); p(K, -50, -20, -44, -74, -14, -42, 14, -42, 44, -74, 50, -20); e(0, 0, 54, 46); e(0, 74, 44, 30); for (const x of [-20, 20]) { e(x, -4, 12, 14, "#fff04a"); e(x, -4, 4, 12); } e(0, 22, 21, 14, "#fff"); e(0, 72, 17, 21, "#fff"); p("#ff9ac0", -7, 14, 7, 14, 0, 22); b(-110, 84, 220, 30, "#fff"); }],
    ["OPEN MIC", "mondays. mercy.", "#ff8a5c", "#241008", "#fff", "Bowl", () => { g.translate(0, 34); g.scale(.78, .78); g.save(); g.rotate(.4); c(0, -48, 38, C); l(3, () => { for (let k = -30; k <= 30; k += 12) { m(k, -78); n(k, -18); m(-36, -48 + k); n(36, -48 + k); } }); b(-34, -16, 68, 13, K, 5); p(K, -26, 0, 26, 0, 14, 108, -14, 108); g.restore(); for (const a of [-2.6, -2.1, -1.6]) l(7, () => { m(20 + Math.cos(a) * 66, -44 + Math.sin(a) * 56); n(20 + Math.cos(a) * 92, -44 + Math.sin(a) * 78); }); }],
    ["ROLLER DISCO", "skates $1, knees free", "#8a4fd0", "#fff04a", "#ff8ac0", "Bowl", () => { p("#b4b4b4", -58, -90, 6, -90, 10, -20, 74, 0, 82, 40, -58, 40); b(-66, 38, 156, 13, K, 5); for (const x of [-42, 0, 44, 74]) { c(x, 68, 17, C); c(x, 68, 6); } l(6, () => { for (let k = 0; k < 4; k++) { m(2, -72 + k * 17); n(26, -78 + k * 17); } }, C); p(C, -58, -8, -14, -8, -40, 24, -58, 24); }],
    ["RECORD SWAP", "sun 10 to 4. bring a crate", "#ffb020", "#1c1206", "#e23b2e", "Anton", () => { for (const [x, y, f] of [[-40, -26, C], [40, 28, "#2d6cdb"]]) { c(x, y, 58); for (const q of [48, 38]) l(2, () => arc(x, y, q, 0, T2), "#6a5a48"); c(x, y, 22, f); c(x, y, 5, "#ffb020"); } l(9, () => { m(26, -80); qd(86, -78, 88, -44); m(74, -56); n(88, -42); n(102, -58); m(-26, 82); qd(-86, 80, -88, 46); m(-102, 60); n(-88, 44); n(-74, 58); }); }],
    ["BATTLE OF THE BANDS", "winner gets the van", "#ff4a3c", "#1a0806", "#fff04a", "Dirt", () => { for (const s of [-1, 1]) { g.save(); g.rotate(s * .62); e(0, 62, 36, 29, s > 0 ? C : "#b4b4b4"); e(0, 28, 26, 22, s > 0 ? C : "#b4b4b4"); c(0, 46, 10); b(-6, -86, 12, 122); b(-12, -108, 24, 28, K, 4); g.restore(); } }],
    ["ZINE FEST", "staples provided", "#6fe0b8", "#0e2a20", "#fff", "Marker", () => { for (const [t, f] of [[-.32, "#ff8ac0"], [.02, "#ffe04a"], [.34, C]]) { g.save(); g.translate(t * 130, Math.abs(t) * 26); g.rotate(t); b(-44, -66, 88, 126, f); l(4, () => g.rect(-44, -66, 88, 126)); b(-32, -52, 64, 30); for (let k = 0; k < 5; k++) b(-32, -10 + k * 12, 64 - k % 3 * 14, 5); g.restore(); } }],
    ["THEREMIN LESSONS", "hands off. 555-0177", "#e6d8ff", "#1f1440", "#ff5a8a", "Elite", () => { b(-74, 20, 148, 48, K, 6); l(6, () => { m(56, 20); n(56, -92); m(-74, 40); n(-104, 40); n(-104, 62); n(-74, 62); }); for (const x of [-46, -18, 10]) c(x, 44, 9, C); for (const q of [20, 38, 56]) l(5, () => arc(52, -36, q, Math.PI - .6, Math.PI + .6), C); e(-34, -34, 26, 17, "#b4b4b4"); for (let k = 0; k < 4; k++) b(-14, -50 + k * 9, 32, 7, "#b4b4b4", 3); }],
    ["FREE COUCH", "smells mostly fine", "#c8f078", "#1b2a08", "#d2622f", "Bowl", () => { b(-92, -44, 184, 74, C, 18); b(-104, -14, 36, 74, C, 14); b(68, -14, 36, 74, C, 14); b(-70, 10, 68, 34, "#e88a52", 9); b(2, 10, 68, 34, "#e88a52", 9); b(-84, 58, 14, 18); b(70, 58, 14, 18); l(4, () => { m(24, -28); n(44, -8); m(44, -28); n(24, -8); }); l(5, () => { for (const x of [-40, -20]) { m(x, -60); qd(x + 12, -74, x, -88); } }, "#6a8a2a"); }],
  ];
  // Every flyer is pasted up by hand, run through a tired photocopier (black toner only), and trimmed. A few got colored paper.
  const STOCK = { 0: "#f4e04e", 5: "#a5e08c", 6: "#f49cbf", 10: "#f6b061", 14: "#9bd3ea", 17: "#f49cbf", 21: "#a5e08c", 24: "#f4e04e", 29: "#f6b061", 31: "#f4e04e" }, TABS = { "DRUMMER WANTED": "555-0119", "LOST CAT": "555-0142", "THEREMIN LESSONS": "555-0177", "FREE COUCH": "555-0163" };
  const WHEN = ["fri  8pm  the rec room", "sat nite  9ish", "thurs!! all ages", "behind the laundromat", "fri 13th  $3 at the door", "w/ very special guests", "sunday 2pm  bring a chair", "one set. no encore.", "basement on 4th st", "sat  doors 7  loud at 8"], SCRAWL = ["ALL AGES!", "FREE!!", "TONITE", "$3", "LOUD", "be there", "last one ever?", "1 nite only", "byo earplugs", "new songs!"];
  const lum = f => { const n = parseInt(f.length == 4 ? f.slice(1).replace(/./g, "$&$&") : f.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; };
  // the copier's wobble and dots, worked out once: taking these sines for every dot of every flyer was a big part of opening the shop
  const wave = f => Float64Array.from({ length: 640 }, (_, n) => f(n)), sy1 = wave(n => Math.sin(n * .21) * .9), cy1 = wave(n => Math.cos(n * .21) * .9), sx1 = wave(n => Math.sin(n * .05)), cx1 = wave(n => Math.cos(n * .05)), sx2 = wave(n => Math.sin(n * .19) * .9), cx2 = wave(n => Math.cos(n * .19) * .9), sy2 = wave(n => Math.sin(n * .06)), cy2 = wave(n => Math.cos(n * .06)), dot = wave(n => Math.cos(n * Math.SQRT1_2 * Math.PI / 2.9));
  return list.map(([title, sub, bg0, ink0, accent, font, art], i) => {
    let sd = i * 7919 + 17; const rnd = () => (sd = (sd * 16807 + 11) % 2147483647) / 2147483647, rv = (a, z) => a + rnd() * (z - a), dark = lum(bg0) < .42, bg = dark ? "#0c0c0c" : "#fff", ink = dark ? "#fff" : "#0c0c0c", tel = TABS[title], style = tel ? 0 : i % 5, low = !tel && i % 3 == 1, k = 1.6, W = 480, H = 640;
    const src = canvasOf(W, H, ctx => {
      if (!dark && lum(accent) > .86) accent = "#a8a8a8"; g = ctx; K = ink; C = accent; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.scale(k, k); g.translate(150, 200); g.rotate(rv(-.028, .028)); g.scale(.97, .97); g.translate(-150, -200);
      // the picture: sometimes a cut-out stuck on crooked, with the edge of the paste-up showing
      const boxed = !dark && !tel && i % 4 == 3, ay = tel ? 208 : low ? 138 : 226; g.save(); g.translate(150 + rv(-8, 8), ay); g.rotate(rv(-.09, .09)); const z0 = tel ? .92 : .88; g.scale(z0, z0); if (boxed) { b(-118, -112, 236, 222, "#d2d2d2"); l(2, () => { m(-118, 110); n(118, 110); n(118, -112); }, "#555"); } K = ink; C = accent; art(); g.restore();
      // the title: marker, ransom note, cut strips, typewriter or rub-on letters
      const fonts = ["Marker", "Anton", "Elite", "Bowl", "Dirt"], face = [["Marker"], null, [font == "Marker" ? "Anton" : font], ["Elite"], ["Dirt"]][style]; let z = 68, rows; const f = face?.[0] || "Anton", room = 272; do { g.font = `${z -= 2}px ${f}`; rows = wrap(g, title, room); } while ((rows.length > 2 || rows.some(t => g.measureText(t).width * (style == 1 ? 1.32 : 1) > room)) && z > 22);
      const lh = z * (style == 1 ? 1.08 : .98), top = low ? 330 - rows.length * lh : 12; g.textAlign = "center"; g.textBaseline = "alphabetic";
      rows.forEach((t, r) => { const y = top + z * .86 + r * lh; g.save();
        if (style == 1) { const ws = [...t].map((c, q) => { g.font = `${z * .86}px ${fonts[(q * 3 + i + r) % 5]}`; return c == " " ? z * .26 : g.measureText(c).width + 7; }); let x = 150 - ws.reduce((a, c) => a + c, 0) / 2; [...t].forEach((c, q) => { if (c != " ") { const inv = rnd() < .4, gray = rnd() < .3; g.save(); g.translate(x + ws[q] / 2, y - z * .36 + rv(-3, 3)); g.rotate(rv(-.13, .13)); b(-ws[q] / 2, -z * .5, ws[q] - 1, z * 1.0, inv ? "#0c0c0c" : gray ? "#c4c4c4" : "#fff"); g.lineWidth = 1.2; g.strokeStyle = "#444"; g.strokeRect(-ws[q] / 2, -z * .5, ws[q] - 1, z * 1.0); g.font = `${z * .86}px ${fonts[(q * 3 + i + r) % 5]}`; g.fillStyle = inv ? "#fff" : "#0c0c0c"; g.fillText(c, 0, z * .32); g.restore(); } x += ws[q]; }); }
        else if (style == 2) { const w = g.measureText(t).width; g.translate(150 + rv(-7, 7), y); g.rotate(rv(-.035, .035)); b(-w / 2 - 7, -z * .86, w + 14, z * 1.0, ink); g.fillStyle = bg; g.font = `${z}px ${f}`; g.fillText(t, 0, 0); }
        else if (style == 0) { let x = 150 - g.measureText(t).width / 2; g.textAlign = "left"; g.fillStyle = ink; for (const c of t) { const w = g.measureText(c).width; g.save(); g.translate(x, y + rv(-3, 3)); g.rotate(rv(-.06, .06)); g.fillText(c, 0, 0); g.restore(); x += w; } }
        else { g.fillStyle = ink; g.fillText(t, 150, y); if (style == 3) { g.fillText(t, 151.4, y + .8); } }
        g.restore(); });
      if (style == 3 && !low) l(3.5, () => { m(40, top + rows.length * lh + 5); qd(150, top + rows.length * lh + rv(-2, 12), 262, top + rows.length * lh + 3); }, ink);
      // the small print, typed on a strip or written on afterwards
      g.textAlign = "center"; const by = tel ? 326 : 384; g.font = "19px Elite"; if (i % 3 == 0 && !tel && !dark) { const w = Math.min(272, g.measureText(sub).width + 16); g.save(); g.translate(150, by - 6); g.rotate(rv(-.03, .03)); b(-w / 2, -14, w, 21, "#fff"); g.lineWidth = 1.1; g.strokeStyle = "#555"; g.strokeRect(-w / 2, -14, w, 21); g.restore(); } g.fillStyle = ink; g.fillText(sub, 150, by, 268);
      if (!tel && i < 25) { g.font = i % 2 ? "20px Marker" : "17px Elite"; g.fillText(WHEN[(i * 7 + (i / 10 | 0)) % 10], 150, 361, 272); if (i % 3 != 1) { g.save(); g.translate(i % 2 ? 50 : 250, low ? 60 : rv(262, 322)); g.rotate(rv(.12, .3) * (i % 2 ? -1 : 1)); g.font = "21px Marker"; g.fillStyle = ink; g.fillText(SCRAWL[(i * 3 + (i / 10 | 0)) % 10], 0, 0, 84); g.restore(); } }
      if (!dark && !tel && i % 5 == 4) { g.lineWidth = 5; g.strokeStyle = ink; g.strokeRect(6, 6, 288, 388); }
      if (tel) { g.setTransform(k, 0, 0, k, 0, 0); for (let q = 0; q < 9; q++) { l(1.4, () => { m(q * 33.4, 342); n(q * 33.4, 400); }, "#222"); g.save(); g.translate(q * 33.4 + 22, 394); g.rotate(-HALF); g.font = "13px Elite"; g.textAlign = "left"; g.fillStyle = "#0c0c0c"; g.fillText(tel, 0, 0, 48); g.restore(); } }
    });
    const gone = tel ? [[4], [1, 6], [2, 3, 7], []][i % 4] : [];
    return paper(tex(W, H, (o, w, h) => {
      const A = src.getContext("2d").getImageData(0, 0, w, h).data, out = o.createImageData(w, h), D = out.data, st = STOCK[i] || ["#f2efe6", "#e9e7df", "#f0ebdc"][i % 3], sn = parseInt(st.slice(1), 16), P = [sn >> 16, sn >> 8 & 255, sn & 255], p1 = rv(0, 6), p2 = rv(0, 6), streak = rv(.1, .9) * w, side = i % 2 ? 0 : w, wear = rv(.02, .09), bendX = wave(n => Math.sin(n * .055 + p1) * 1.5), bendY = wave(n => Math.sin(n * .047 + p2) * 1.6), wornX = wave(n => Math.sin(n * .02 + p1)), wornY = wave(n => Math.sin(n * .017 + p2));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const X = Math.max(0, Math.min(w - 1, Math.round(x + bendX[y] + sy1[y] * cx1[x] + cy1[y] * sx1[x]))), Y = Math.max(0, Math.min(h - 1, Math.round(y + bendY[x] + sx2[x] * cy2[y] + cx2[x] * sy2[y]))), q = (Y * w + X) * 4; let v = (A[q] * .3 + A[q + 1] * .59 + A[q + 2] * .11) / 255; const no = Math.random();
        const edge = Math.abs(x - side); if (edge < 13) v -= (1 - edge / 13) * .55 * (.6 + .4 * Math.sin(y * .03 + p1)); if (Math.abs(x - streak) < 1.1 && Math.sin(y * .02 + p2) > -.2) v -= .3;
        let t; if (v > .86) t = no < .0035 ? .75 : 0; else if (v < .2) t = 1 - (no < wear * (1.2 + wornX[x] + wornY[y]) ? .8 : 0); else t = .5 + .5 * dot[x] * dot[y] + (no - .5) * .3 > v ? .92 : 0;
        const e = (y * w + x) * 4; for (let c = 0; c < 3; c++) D[e + c] = P[c] * (1 - t) + (24 + c) * t; D[e + 3] = 255;
      }
      o.putImageData(out, 0, 0); o.fillStyle = "rgba(60,50,30,.13)"; if (i % 3 == 0) o.fillRect(0, h / 2 - 1, w, 2); if (i % 6 == 0) o.fillRect(w / 2 - 1, 0, 2, h);
      for (const q of gone) o.clearRect(q * 33.4 * k, 342 * k, 33.4 * k, 100); if (i % 7 == 3) { o.save(); o.globalCompositeOperation = "destination-out"; o.beginPath(); o.moveTo(w, h); o.lineTo(w - 62, h); o.lineTo(w - 38, h - 22); o.lineTo(w, h - 54); o.fill(); o.restore(); }
      o.fillStyle = "rgba(222,205,140,.72)"; if (i % 2) { o.fillRect(w / 2 - 44, 0, 88, 26); } else for (const s of [-1, 1]) { o.save(); o.translate(s < 0 ? 16 : w - 16, 16); o.rotate(s * Math.PI / 4); o.fillRect(-44, -12, 88, 24); o.restore(); }
    }), .3);
  });
})();
for (let i = 0; i < 18; i++) plane(.72, .96, FLYERS[i], -8.96 + i * .003, rr(2.5, 4.9), -5 + rr(-.8, .6) + Math.floor(i / 3) * .92 + (i % 3) * .1, HALF, rr(-.12, .12));
for (let i = 0; i < 8; i++) plane(.64, .85, FLYERS[18 + i], 3.25 + (i % 4) * .7 + rr(-.05, .05), 3.42 + Math.floor(i / 4) * .95 + rr(-.08, .08), -7.47 + i * .003, 0, rr(-.1, .1));
// H_Alchemist's flyer: his logo, drawn by hand in marker
const friend = paper(tex(600, 800, (g, w, h) => {
  const P = (n = 1.6) => rr(-n, n), K = 1.28, X = x => 300 + (x - 208) * K, Y = y => 318 + (y - 214) * K;
  const trace = (pts, n = 1.6) => { const p = pts.map(([x, y]) => [X(x) + P(n), Y(y) + P(n)]); g.beginPath(); p.forEach(([x, y], i) => { const [a, b] = p[(i + 1) % p.length]; if (!i) g.moveTo((p.at(-1)[0] + x) / 2, (p.at(-1)[1] + y) / 2); g.lineTo(x * .8 + ((p.at(i - 1)[0] + x) / 2) * .2, y * .8 + ((p.at(i - 1)[1] + y) / 2) * .2); g.quadraticCurveTo(x, y, x * .8 + (x + a) / 2 * .2, y * .8 + (y + b) / 2 * .2); }); g.closePath(); };
  const scribble = (color, gap, wide, tilt) => { g.save(); g.clip(); g.strokeStyle = color; g.lineWidth = wide; g.lineCap = "round"; for (let k = -h; k < w + h; k += gap) { g.beginPath(); g.moveTo(k + P(4), -10); g.quadraticCurveTo(k + tilt * h / 2 + P(9), h / 2, k + tilt * h + P(4), h + 10); g.stroke(); } g.restore(); };
  g.fillStyle = "#3a3468"; g.fillRect(0, 0, w, h); g.beginPath(); g.rect(0, 0, w, h); scribble("rgba(20,16,50,.28)", 13, 8, .25);
  // the city behind him
  for (let i = 0, x = -10; x < w; i++) { const bw = rr(46, 88), top = rr(150, 470); g.fillStyle = i % 2 ? "#1b1838" : "#25204a"; g.beginPath(); g.moveTo(x + P(3), h); g.lineTo(x + P(3), top); if (i % 3 == 1) g.lineTo(x + bw / 2, top - 58); g.lineTo(x + bw + P(3), top + P(3)); g.lineTo(x + bw + P(3), h); g.fill(); g.strokeStyle = "#0c0a1c"; g.lineWidth = 3; g.stroke(); for (let y = top + 16; y < h; y += 19) for (let q = 9; q < bw - 8; q += 14) if (R() < .5) { g.fillStyle = pick(["#ffd98a", "#ffb8a0", "#f4e3ff"]); g.fillRect(x + q + P(1), y + P(1), 5, 7); } x += bw; }
  g.strokeStyle = "#2f49e0"; g.lineCap = g.lineJoin = "round"; g.lineWidth = 15; for (const l of [[[430, -5], [452, 180], [436, 420], [470, 640]], [[600, 96], [520, 88], [470, 104]], [[120, -5], [168, 40], [230, -5]], [[-5, 560], [60, 500], [96, 610], [50, 700]], [[540, 90], [556, 300], [600, 420]]]) { g.beginPath(); g.moveTo(...l[0]); for (const p of l.slice(1)) g.lineTo(p[0] + P(5), p[1] + P(5)); g.stroke(); }
  const ring = [...Array(40)].map((_, i) => [208 + Math.cos(i / 40 * Math.PI * 2) * 198, 214 + Math.sin(i / 40 * Math.PI * 2) * 198]);
  g.save(); trace(ring); g.clip(); g.fillStyle = "#111014"; g.fillRect(0, 0, w, h);
  const blue = [[[152, 24], [178, 38], [198, 65], [205, 65], [240, 45], [264, 27], [264, -10], [152, -10]], [[264, 27], [272, 50], [281, 76], [294, 84], [315, 76], [345, 71], [390, 40], [300, -10]], [[372, 101], [361, 118], [378, 126], [391, 140], [425, 130], [400, 92]], [[361, 174], [385, 174], [405, 183], [425, 200], [406, 222], [392, 202], [375, 182]], [[373, 247], [390, 238], [405, 239], [425, 260], [390, 296], [385, 270]],
    [[338, 279], [352, 276], [372, 282], [389, 295], [425, 300], [425, 430], [0, 430], [43, 323], [70, 307], [95, 312], [117, 323], [133, 375], [141, 400], [150, 364], [180, 376], [153, 339], [210, 358], [266, 330], [259, 345], [261, 388], [280, 352], [290, 363], [306, 373], [298, 360], [297, 350], [304, 302], [320, 303], [334, 290]], [[10, 198], [45, 222], [74, 257], [55, 282], [37, 316], [-10, 330], [-10, 190]], [[29, 129], [50, 134], [70, 152], [81, 173], [55, 173], [13, 186], [-10, 170], [10, 120]], [[110, 42], [123, 62], [126, 90], [123, 111], [100, 101], [70, 97], [46, 99], [10, 80], [70, 10]]];
  for (const b of blue) { g.save(); trace(b); g.fillStyle = "#1f5f8b"; g.fill(); scribble("rgba(90,170,215,.26)", 11, 5, -.3); g.restore(); }
  const skin = [[[131, 225], [150, 235], [144, 214], [165, 228], [164, 198], [175, 212], [180, 190], [199, 226], [221, 183], [227, 215], [244, 186], [246, 221], [270, 195], [260, 223], [270, 219], [280, 218], [281, 235], [275, 290], [268, 321], [210, 356], [153, 337], [138, 315], [130, 290], [129, 258]], [[115, 260], [102, 264], [98, 285], [102, 305], [114, 308]], [[311, 257], [325, 260], [334, 272], [332, 290], [320, 301], [305, 303]]];
  for (const f of skin) { g.save(); trace(f, 1); g.fillStyle = "#9a7c76"; g.fill(); scribble("rgba(196,160,150,.24)", 12, 5, .35); g.restore(); for (let k = 0; k < 2; k++) { trace(f, 1.8); g.strokeStyle = "#0b0a0d"; g.lineWidth = 4.5; g.stroke(); } }
  for (const [x, y, a, b] of [[173, 275, 20, 34], [237, 274, 19, 33]]) for (let k = 0; k < 2; k++) { g.beginPath(); g.ellipse(X(x) + P(1), Y(y) + P(1), a * K, b * K, P(.04), 0, 7); if (!k) { g.fillStyle = "#ecebe6"; g.fill(); } g.strokeStyle = "#0b0a0d"; g.lineWidth = 6; g.stroke(); }
  g.strokeStyle = "rgba(255,255,255,.10)"; g.lineWidth = 4; for (const l of [[[120, 150], [180, 105], [215, 120]], [[250, 100], [300, 130], [330, 175]], [[95, 205], [120, 185], [150, 190]], [[300, 215], [325, 200], [345, 215]]]) { g.beginPath(); g.moveTo(X(l[0][0]), Y(l[0][1])); g.quadraticCurveTo(X(l[1][0]), Y(l[1][1]), X(l[2][0]), Y(l[2][1])); g.stroke(); } g.restore();
  for (let k = 0; k < 2; k++) { trace(ring, 2.4); g.strokeStyle = "#0b0a0d"; g.lineWidth = 5; g.stroke(); }
  g.save(); g.translate(300, 686); g.rotate(-.025); g.fillStyle = "#0d0c10"; g.beginPath(); g.moveTo(-262, -60); g.lineTo(258, -66); g.lineTo(264, 56); g.lineTo(-256, 62); g.fill(); g.fillStyle = "#fffaf0"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "82px Marker"; g.fillText("H_Alchemist", 0, 2, 480); g.restore();
  g.fillStyle = "rgba(255,255,235,.55)"; for (const [x, y, a] of [[50, 16, -.6], [550, 16, .6]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-52, -14, 104, 28); g.restore(); } speck(g, w, h, 5000, .12);
}), .5);
hit(plane(.84, 1.12, friend, 6.175, 1.2, .5, -HALF, .04), "flyer");
box(8.4, .07, .22, joist, -1.2, 3.06, -7.36);
// The window up at street level. What goes on out there is in street.js.
const winC = canvasOf(1280, 620, () => {}), winT = texOf(winC), // Lightning: a beam that falls in through the glass and down across the floor, under the vent, and a small glow on the wall
  storm = new T.SpotLight("#c3d3ff", 0, 22, .47, .85, 1.1), halo = new T.PointLight("#c3d3ff", 0, 2.6), glass = new T.MeshBasicMaterial({ map: winT }), street = createStreet({ calm }); let raining = false, flashAt = -1e9, painted = -1e9;
for (let i = 0; i < 345; i++) R();          // the old window drew this many random numbers; stickers and flyers stay where they were
const paintWindow = (now, f = 0, close = false) => { street.paint(winC.getContext("2d"), 1280, 620, Math.min(.25, Math.max(0, (now - painted) / 1000)), { raining, flash: f, close }); painted = now; winT.needsUpdate = true; };
const win = new T.Group(); win.position.set(7.35, 4.35, -7.44); S.add(win); { const f = M("#dcd4c0", .8); box(2.7, 1.42, .1, f, 0, 0, 0, win); plane(2.44, 1.18, glass, 0, 0, .06, 0, 0, win); for (const x of [-.355, .235]) box(.03, 1.2, .05, f, x, 0, .09, win); box(2.9, .09, .26, f, 0, -.74, .1, win); } hit(win, "window"); paintWindow(performance.now()); storm.position.set(7.35, 4.35, -7.3); storm.target.position.set(3.1, -.6, .2); halo.position.set(7.35, 4.2, -6.85); S.add(storm, storm.target, halo);
{ const m = M("#7a5a3a", .85); for (let i = 0; i < 9; i++) box(1.9, .12, .62, m, -7.9, .5 + i * .62, -1.8 - i * .55); for (const x of [-8.85, -6.95]) box(.1, .34, 8.2, m, x, 2.75, -3.9).rotation.x = .845; }

/* ---------- bins ---------- */
const slots = new Map(), fill = [...Array(12)].map(() => []);
const ply = M("#fff", .75, { map: tex(512, 256, (g, w, h) => { g.fillStyle = "#c99a62"; g.fillRect(0, 0, w, h); for (let i = 0; i < 150; i++) { g.strokeStyle = `rgba(90,45,15,${rr(.03, .16)})`; g.lineWidth = rr(.6, 2.5); const y = R() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rr(-14, 14), w * .6, y + rr(-14, 14), w, y); g.stroke(); } speck(g, w, h, 600, .1); }) });
const tag = (s, c = "#e9dcc0") => paper(tex(400, 130, (g) => { g.fillStyle = c; g.beginPath(); g.moveTo(6, 10); for (let x = 6; x < 394; x += 16) g.lineTo(x, rr(4, 12)); for (let y = 8; y < 122; y += 14) g.lineTo(rr(388, 396), y); for (let x = 394; x > 6; x -= 16) g.lineTo(x, rr(118, 126)); g.fill(); g.fillStyle = "#1b1a18"; g.textAlign = "center"; g.font = "58px Marker"; if (g.measureText(s).width < 372) return g.fillText(s, 200, 86); g.font = "46px Marker"; const l = wrap(g, s, 350).slice(0, 2); l.length < 2 ? g.fillText(s, 200, 82, 366) : l.forEach((x, i) => g.fillText(x, 200, 56 + i * 50, 366)); }), .2);
// one sheet of 64 stickers, each die-cut with a pale border; the bins share it
const STICKERS = (() => {
  const T2 = Math.PI * 2, K = "#17150f", W = "#fbf6e6";
  const circ = (g, x, y, r, f) => { g.beginPath(); g.arc(x, y, r, 0, T2); if (f) { g.fillStyle = f; g.fill(); } }, poly = (g, p, f) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (f) { g.fillStyle = f; g.fill(); } }, rr2 = (g, x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } }, line = (g, w, c, fn) => { g.lineWidth = w; g.strokeStyle = c; g.lineCap = g.lineJoin = "round"; g.beginPath(); fn(); g.stroke(); };
  const say = (g, t, y, z, f, c, m = 200) => { g.fillStyle = c; g.font = `${z}px ${f}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 0, y, m); };
  const label = (bg, ink, l, h = 60) => g => { rr2(g, -112, -h - 8, 224, h * 2 + 16, 14, W); rr2(g, -104, -h, 208, h * 2, 9, bg); l.forEach(([t, y, z, f]) => say(g, t, y, z, f, ink, 190)); };
  const star = (n, a, b) => [...Array(n * 2)].map((_, i) => { const q = i / n * Math.PI - Math.PI / 2, d = i % 2 ? b : a; return [Math.cos(q) * d, Math.sin(q) * d]; });
  return [
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, "#ffd92e"); for (const x of [-32, 32]) { g.beginPath(); g.ellipse(x, -24, 10, 21, 0, 0, T2); g.fillStyle = K; g.fill(); } line(g, 10, K, () => g.arc(0, 4, 56, .35, Math.PI - .35)); },
    g => { rr2(g, -114, -80, 228, 160, 18, W); rr2(g, -106, -72, 212, 144, 14, "#d8262c"); say(g, "HELLO", -50, 34, "Anton", W); say(g, "my name is", -22, 19, "Elite", W); g.fillStyle = W; g.fillRect(-106, -6, 212, 62); say(g, "Vinyl", 26, 48, "Marker", "#1a3fae"); },
    g => { const p = [[26, -112], [-58, 14], [-6, 14], [-30, 112], [62, -26], [8, -26]]; g.lineWidth = 22; g.lineJoin = "round"; g.strokeStyle = W; poly(g, p); g.stroke(); poly(g, p, "#ffb31a"); line(g, 5, K, () => { p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }); },
    g => { rr2(g, -114, -78, 228, 156, 16, W); rr2(g, -106, -70, 212, 140, 12, "#2b2a33"); rr2(g, -88, -56, 176, 76, 6, "#ff8ac0"); rr2(g, -58, -36, 116, 40, 20, "#2b2a33"); for (const x of [-34, 34]) { circ(g, x, -16, 15, W); circ(g, x, -16, 6, "#2b2a33"); } poly(g, [[-62, 70], [62, 70], [50, 36], [-50, 36]], "#4a4856"); },
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 101, K); for (const q of [88, 76, 64]) line(g, 2, "#4c4a48", () => g.arc(0, 0, q, 0, T2)); circ(g, 0, 0, 50, "#e8402a"); say(g, "33⅓", -6, 34, "Bowl", W, 90); say(g, "RPM", 22, 17, "Anton", W); },
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, K); g.beginPath(); g.arc(0, 0, 98, -Math.PI / 2, Math.PI / 2); g.arc(0, 49, 49, Math.PI / 2, -Math.PI / 2, true); g.arc(0, -49, 49, Math.PI / 2, -Math.PI / 2); g.fillStyle = W; g.fill(); circ(g, 0, -49, 15, W); circ(g, 0, 49, 15, K); line(g, 5, K, () => g.arc(0, 0, 98, 0, T2)); },
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, "#121214"); circ(g, 0, -8, 46, W); say(g, "8", -6, 70, "Bowl", K); circ(g, -52, -58, 12, "rgba(255,255,255,.4)"); },
    label("#17150f", "#fff04a", [["PLAY IT", -24, 50, "Anton"], ["LOUD", 28, 56, "Anton"]]),
    g => { g.save(); g.rotate(-.1); poly(g, [[-116, -48], [40, -48], [40, -86], [118, 0], [40, 86], [40, 48], [-116, 48]], W); poly(g, [[-106, -38], [50, -38], [50, -62], [104, 0], [50, 62], [50, 38], [-106, 38]], "#ff5a8a"); g.translate(-22, 0); say(g, "dig here", 2, 38, "Marker", W, 140); g.restore(); },
    g => { circ(g, 0, 0, 108, W); poly(g, star(5, 100, 42), "#e23b2e"); },
    g => { g.beginPath(); g.ellipse(0, 0, 84, 112, 0, 0, T2); g.fillStyle = W; g.fill(); g.beginPath(); g.moveTo(0, 100); g.bezierCurveTo(-60, 60, -76, 0, -72, -36); g.bezierCurveTo(-66, -112, 66, -112, 72, -36); g.bezierCurveTo(76, 0, 60, 60, 0, 100); g.fillStyle = "#6fe04a"; g.fill(); for (const x of [-1, 1]) { g.beginPath(); g.ellipse(x * 32, -8, 18, 34, x * .55, 0, T2); g.fillStyle = K; g.fill(); } line(g, 5, K, () => { g.moveTo(-12, 62); g.lineTo(12, 62); }); },
    g => { for (let k = 0; k < 7; k++) circ(g, Math.cos(k / 7 * T2) * 62, Math.sin(k / 7 * T2) * 62, 48, W); for (let k = 0; k < 7; k++) circ(g, Math.cos(k / 7 * T2) * 58, Math.sin(k / 7 * T2) * 58, 38, "#ff77b7"); circ(g, 0, 0, 36, "#ffd92e"); },
    g => { rr2(g, -110, -104, 220, 208, 40, W); g.beginPath(); g.arc(0, -4, 90, Math.PI, 0); g.quadraticCurveTo(90, 16, 60, 16); g.lineTo(-60, 16); g.quadraticCurveTo(-90, 16, -90, -4); g.fillStyle = "#d8262c"; g.fill(); for (const [x, y, q] of [[-44, -34, 16], [8, -62, 14], [48, -26, 17], [-4, -14, 10]]) circ(g, x, y, q, W); rr2(g, -34, 16, 68, 74, 22, "#f0d9a8"); for (const x of [-13, 13]) circ(g, x, 42, 5, K); line(g, 4, K, () => g.arc(0, 50, 9, .3, Math.PI - .3)); },
    label("#2356b8", W, [["SUPPORT YOUR", -30, 27, "Anton"], ["LOCAL", 4, 38, "Bowl"], ["RECORD DEALER", 38, 23, "Anton"]], 62),
    g => { poly(g, [[-88, -108], [-32, -70], [32, -70], [88, -108], [104, 0], [62, 92], [-62, 92], [-104, 0]], W); poly(g, [[-80, -88], [-36, -58], [36, -58], [80, -88], [90, 0], [54, 80], [-54, 80], [-90, 0]], "#23222a"); for (const x of [-1, 1]) { g.beginPath(); g.ellipse(x * 38, -4, 19, 22, 0, 0, T2); g.fillStyle = "#ffe04a"; g.fill(); g.beginPath(); g.ellipse(x * 38, -4, 5, 19, 0, 0, T2); g.fillStyle = K; g.fill(); line(g, 3, W, () => { g.moveTo(x * 36, 40); g.lineTo(x * 84, 32); g.moveTo(x * 36, 48); g.lineTo(x * 82, 54); }); } poly(g, [[-9, 26], [9, 26], [0, 38]], "#ff8ac0"); },
    g => { rr2(g, -100, -66, 200, 132, 10, W); rr2(g, -92, -58, 184, 116, 5, "#ff7a1a"); say(g, "$3.99", -10, 60, "Bowl", K, 170); say(g, "as is", 34, 26, "Marker", K); },
    g => { const h2 = (k, f) => { g.beginPath(); g.moveTo(0, 88 * k); g.bezierCurveTo(-150 * k, -10 * k, -70 * k, -122 * k, 0, -44 * k); g.bezierCurveTo(70 * k, -122 * k, 150 * k, -10 * k, 0, 88 * k); g.fillStyle = f; g.fill(); }; h2(1.12, W); h2(.98, "#e8234a"); g.rotate(-.12); rr2(g, -96, -26, 192, 44, 6, "#ffd92e"); say(g, "WAX", -3, 38, "Marker", K); },
    g => { poly(g, star(14, 112, 92), W); poly(g, star(14, 102, 82), "#1fae7a"); say(g, "STAFF", -18, 42, "Anton", W, 130); say(g, "PICK", 24, 42, "Anton", "#fff04a", 130); },
    g => { rr2(g, -116, -74, 232, 148, 16, W); rr2(g, -108, -66, 216, 132, 10, "#8f959c"); for (const x of [-64, 64]) { circ(g, x, 14, 38, K); circ(g, x, 14, 25, "#4a4a50"); circ(g, x, 14, 9, W); } rr2(g, -22, -8, 44, 44, 4, K); rr2(g, -96, -54, 192, 18, 4, "#e23b2e"); for (let k = 0; k < 6; k++) circ(g, -76 + k * 30, -45, 5, W); },
    g => { circ(g, 0, 0, 108, W); for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 98, k / 12 * T2, (k + 1) / 12 * T2); g.fillStyle = k % 2 ? "#7a2bd6" : "#22d3c5"; g.fill(); } line(g, 9, W, () => { for (let a = 0; a < 17; a += .15) g.lineTo(Math.cos(a) * a * 5, Math.sin(a) * a * 5); }); },
    g => { circ(g, 0, 6, 110, W); line(g, 9, "#3d7a34", () => { g.moveTo(-38, 34); g.quadraticCurveTo(-24, -50, 34, -76); g.moveTo(42, 40); g.quadraticCurveTo(44, -30, 34, -76); }); g.beginPath(); g.ellipse(58, -70, 28, 12, .3, 0, T2); g.fillStyle = "#57a944"; g.fill(); for (const [x, y] of [[-40, 52], [42, 58]]) { circ(g, x, y, 36, "#d8162c"); circ(g, x - 11, y - 12, 8, "rgba(255,255,255,.65)"); } },
    label("#fff04a", K, [["CAUTION", -30, 46, "Anton"], ["heavy bass", 22, 36, "Marker"]], 58),
    g => { g.beginPath(); g.ellipse(0, 0, 114, 78, 0, 0, T2); g.fillStyle = W; g.fill(); g.beginPath(); g.moveTo(-104, 0); g.quadraticCurveTo(0, -96, 104, 0); g.quadraticCurveTo(0, 96, -104, 0); g.fillStyle = "#ffe9f1"; g.fill(); line(g, 6, K, () => { g.moveTo(-104, 0); g.quadraticCurveTo(0, -96, 104, 0); g.quadraticCurveTo(0, 96, -104, 0); }); circ(g, 0, 0, 38, "#2d9cdb"); circ(g, 0, 0, 18, K); circ(g, -11, -12, 7, W); },
    g => { rr2(g, -92, -112, 184, 224, 12, W); rr2(g, -84, -104, 168, 208, 8, "#ff6a2a"); say(g, "MADE", -70, 38, "Anton", W); say(g, "IN A", -30, 30, "Marker", K); say(g, "BASE-", 14, 48, "Anton", W); say(g, "MENT", 64, 48, "Anton", W); },
    // forty more, so no two on the floor are the same
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, "#2fa86a"); line(g, 13, W, () => { g.arc(0, 0, 66, 0, T2); g.moveTo(0, -66); g.lineTo(0, 66); g.moveTo(0, 0); g.lineTo(-46, 46); g.moveTo(0, 0); g.lineTo(46, 46); }); },
    g => { g.beginPath(); g.arc(0, 50, 112, Math.PI, 0); g.closePath(); g.fillStyle = W; g.fill(); ["#e23b2e", "#ff9a2e", "#ffd92e", "#38a169", "#2d6cdb", "#8a4fd0"].forEach((c, i) => { g.beginPath(); g.arc(0, 42, 100 - i * 13, Math.PI, 0); g.closePath(); g.fillStyle = c; g.fill(); }); g.beginPath(); g.arc(0, 42, 22, Math.PI, 0); g.closePath(); g.fillStyle = W; g.fill(); },
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, "#1d2a5c"); circ(g, 0, 0, 62, "#ffe48a"); circ(g, 28, -14, 54, "#1d2a5c"); for (const [x, y, q] of [[48, -44, 9], [64, 18, 6], [-66, -46, 6]]) { g.save(); g.translate(x, y); poly(g, star(4, q * 1.8, q * .6), W); g.restore(); } },
    g => { poly(g, star(16, 114, 84), W); poly(g, star(16, 102, 74), "#ff9a1f"); circ(g, 0, 0, 62, "#ffd92e"); for (const x of [-20, 20]) circ(g, x, -10, 7, K); line(g, 6, K, () => g.arc(0, 6, 26, .4, Math.PI - .4)); },
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 100, "#2a1a4a"); poly(g, [[-30, 14], [30, 14], [62, 88], [-62, 88]], "rgba(255,240,120,.75)"); g.beginPath(); g.ellipse(0, -28, 34, 32, 0, Math.PI, 0); g.fillStyle = "#8fe6ff"; g.fill(); g.beginPath(); g.ellipse(0, -10, 76, 25, 0, 0, T2); g.fillStyle = "#b9bec6"; g.fill(); for (const x of [-46, 0, 46]) circ(g, x, -6, 8, "#ff5a5a"); },
    g => { rr2(g, -92, -108, 184, 214, 78, W); g.beginPath(); g.ellipse(0, -22, 74, 70, 0, 0, T2); g.fillStyle = "#26242c"; g.fill(); rr2(g, -44, 26, 88, 58, 12, "#26242c"); for (const x of [-28, 28]) circ(g, x, -18, 20, W); poly(g, [[0, 4], [-9, 24], [9, 24]], W); line(g, 5, W, () => { for (const x of [-20, 0, 20]) { g.moveTo(x, 50); g.lineTo(x, 80); } }); },
    g => { g.lineJoin = "round"; const p = [[-92, -66], [92, -66], [0, 104]]; g.lineWidth = 24; g.strokeStyle = W; poly(g, p, W); g.stroke(); poly(g, p, "#ffc84a"); rr2(g, -100, -86, 200, 34, 17, "#c9803a"); for (const [x, y] of [[-34, -22], [32, -26], [2, 26]]) circ(g, x, y, 18, "#d8262c"); },
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 100, "#e0a868"); circ(g, 0, 0, 88, "#ff8ac0"); circ(g, 0, 0, 32, W); ["#fff04a", "#6fd8ff", "#fff", "#7dff70"].forEach((c, i) => { for (let k = 0; k < 5; k++) { const a = k * 1.257 + i * .31, d = 48 + (k * 7 + i * 11) % 30; g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a * 2); rr2(g, -9, -3, 18, 6, 3, c); g.restore(); } }); },
    g => { rr2(g, -96, -112, 192, 224, 50, W); rr2(g, -28, -92, 56, 140, 28, "#3fa05a"); rr2(g, -78, -40, 30, 58, 15, "#3fa05a"); rr2(g, -70, 0, 60, 26, 13, "#3fa05a"); rr2(g, 48, -58, 30, 62, 15, "#3fa05a"); rr2(g, 10, -14, 62, 26, 13, "#3fa05a"); poly(g, [[-52, 40], [52, 40], [38, 98], [-38, 98]], "#d2622f"); circ(g, 0, -90, 13, "#ff6fae"); },
    g => { g.rotate(.2); rr2(g, -96, -96, 192, 192, 30, W); rr2(g, -86, -86, 172, 172, 24, "#d8262c"); for (const [x, y] of [[-46, -46], [46, -46], [0, 0], [-46, 46], [46, 46]]) circ(g, x, y, 17, W); },
    g => { for (const x of [-1, 1]) for (const [y, a, b] of [[-32, 58, 52], [44, 44, 40]]) { g.beginPath(); g.ellipse(x * 50, y, a, b, x * .3, 0, T2); g.fillStyle = W; g.fill(); } for (const x of [-1, 1]) for (const [y, a, b, c] of [[-32, 48, 42, "#ff8a1f"], [44, 34, 30, "#ffd92e"]]) { g.beginPath(); g.ellipse(x * 50, y, a, b, x * .3, 0, T2); g.fillStyle = c; g.fill(); circ(g, x * 56, y, 11, K); } rr2(g, -8, -62, 16, 132, 8, K); },
    g => { const fl = k => { g.beginPath(); g.moveTo(0, 104 * k); g.bezierCurveTo(-96 * k, 96 * k, -84 * k, 4 * k, -38 * k, -34 * k); g.quadraticCurveTo(-34 * k, 0, -14 * k, 4 * k); g.quadraticCurveTo(-30 * k, -62 * k, 24 * k, -108 * k); g.quadraticCurveTo(18 * k, -46 * k, 58 * k, -14 * k); g.bezierCurveTo(92 * k, 34 * k, 70 * k, 98 * k, 0, 104 * k); g.fill(); }; g.lineWidth = 20; g.lineJoin = "round"; g.strokeStyle = g.fillStyle = W; fl(1); g.stroke(); g.fillStyle = "#ff4a1f"; fl(1); g.translate(0, 38); g.fillStyle = "#ffd22e"; fl(.58); },
    g => { const gh = (d, f) => { g.beginPath(); g.moveTo(-70 - d, 92 + d); g.lineTo(-70 - d, -20); g.arc(0, -20, 70 + d, Math.PI, 0); g.lineTo(70 + d, 92 + d); g.quadraticCurveTo(46, 60 + d, 24, 90 + d); g.quadraticCurveTo(0, 60 + d, -24, 90 + d); g.quadraticCurveTo(-46, 60 + d, -70 - d, 92 + d); g.fillStyle = f; g.fill(); }; gh(12, K); gh(2, W); for (const x of [-26, 26]) { g.beginPath(); g.ellipse(x, -24, 11, 17, 0, 0, T2); g.fillStyle = K; g.fill(); } circ(g, 0, 14, 11, K); },
    g => { rr2(g, -116, -76, 232, 152, 34, W); g.beginPath(); g.moveTo(-96, 34); g.lineTo(-96, -40); g.quadraticCurveTo(-70, -24, -42, -44); g.lineTo(18, 0); g.quadraticCurveTo(92, 4, 98, 34); g.closePath(); g.fillStyle = "#2d6cdb"; g.fill(); rr2(g, -100, 32, 202, 22, 11, "#e8e2d0"); line(g, 6, W, () => { for (const x of [-30, -12, 6]) { g.moveTo(x, -26 + (x + 30) * .6); g.lineTo(x + 18, -36 + (x + 30) * .6); } }); poly(g, [[-84, 22], [-52, 22], [-30, -10], [-62, -4]], "#ffd92e"); },
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 100, "#ffb020"); line(g, 16, K, () => g.arc(0, 6, 60, Math.PI, 0)); for (const x of [-62, 62]) { rr2(g, x - 20, 0, 40, 60, 14, K); rr2(g, x - 10, 10, 20, 40, 8, "#e23b2e"); } },
    g => { g.rotate(.5); rr2(g, -44, -112, 88, 224, 44, W); circ(g, 0, -62, 36, "#9aa0a8"); line(g, 3, "#5c6066", () => { for (let k = -24; k <= 24; k += 12) { g.moveTo(k, -92); g.lineTo(k, -34); g.moveTo(-32, -62 + k); g.lineTo(32, -62 + k); } }); rr2(g, -34, -32, 68, 15, 6, "#e23b2e"); poly(g, [[-26, -16], [26, -16], [15, 98], [-15, 98]], K); },
    g => { rr2(g, -98, -98, 196, 196, 14, W); rr2(g, -88, -88, 176, 176, 8, "#2b4fd0"); rr2(g, -44, -88, 88, 58, 4, "#c9ccd2"); rr2(g, 8, -80, 22, 42, 2, "#2b4fd0"); rr2(g, -66, 0, 132, 88, 4, W); say(g, "mixes", 34, 38, "Marker", K); },
    g => { rr2(g, -114, -72, 228, 144, 62, W); rr2(g, -104, -62, 208, 124, 54, "#6a5acd"); rr2(g, -80, -12, 60, 22, 4, K); rr2(g, -61, -31, 22, 60, 4, K); for (const [x, y, c] of [[38, 14, "#ffd92e"], [70, -14, "#e23b2e"]]) circ(g, x, y, 17, c); },
    g => { g.beginPath(); g.arc(0, -46, 114, 0, Math.PI); g.closePath(); g.fillStyle = W; g.fill(); for (const [q, c] of [[102, "#2f8a45"], [88, "#e9f5d0"], [78, "#ff4a5a"]]) { g.beginPath(); g.arc(0, -40, q, 0, Math.PI); g.closePath(); g.fillStyle = c; g.fill(); } for (const [x, y] of [[-42, -18], [0, -10], [42, -18], [-20, 14], [22, 14]]) { g.beginPath(); g.ellipse(x, y, 5, 9, 0, 0, T2); g.fillStyle = K; g.fill(); } },
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, "#ff9ac0"); g.beginPath(); g.ellipse(0, 30, 42, 34, 0, 0, T2); g.fillStyle = K; g.fill(); for (const [x, y] of [[-54, -12], [-20, -46], [20, -46], [54, -12]]) { g.beginPath(); g.ellipse(x, y, 16, 22, x * .006, 0, T2); g.fill(); } },
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 100, "#141238"); for (const [x, y] of [[-60, -50], [54, -62], [70, 40], [-50, 62]]) circ(g, x, y, 4, W); circ(g, 0, 0, 46, "#ffb35a"); g.save(); g.rotate(-.35); line(g, 12, "#ff6fae", () => g.ellipse(0, 0, 82, 22, 0, -.35, Math.PI + .35)); g.restore(); },
    g => { circ(g, 0, 10, 98, W); circ(g, 0, 10, 88, "#aeb6c4"); g.save(); circ(g, 0, 10, 88); g.clip(); ["#e8f0ff", "#8a94a8", "#ff9ad0", "#cfd8e8", "#7fd8ff", "#6c7488"].forEach((c, i) => { for (let k = 0; k < 14; k++) { const n = k * 6 + i, x = n % 9, y = Math.floor(n / 9); g.fillStyle = c; g.fillRect(-88 + x * 20, -76 + y * 20, 17, 17); } }); g.restore(); rr2(g, -4, -112, 8, 38, 3, K); },
    g => { circ(g, 0, 0, 108, W); circ(g, 0, 0, 98, "#e23b2e"); circ(g, 0, 0, 70, "#ffd92e"); circ(g, 0, 0, 14, "#e23b2e"); for (let k = 0; k < 3; k++) { g.save(); g.rotate(k * T2 / 3); g.beginPath(); g.moveTo(-12, -72); g.quadraticCurveTo(34, -52, 24, -20); g.quadraticCurveTo(52, -40, 38, -70); g.fillStyle = "#e23b2e"; g.fill(); g.restore(); } },
    g => { rr2(g, -78, -112, 156, 224, 14, W); rr2(g, -68, -102, 136, 204, 8, "#3b2a22"); circ(g, 0, 40, 50, K); circ(g, 0, 40, 38, "#55504c"); circ(g, 0, 40, 15, K); circ(g, 0, -58, 27, K); circ(g, 0, -58, 13, "#8a8580"); },
    g => { g.lineJoin = "round"; g.lineWidth = 20; g.strokeStyle = W; const p = [[-16, -100], [16, -100], [58, 74], [-58, 74]]; poly(g, p, W); g.stroke(); rr2(g, -92, 66, 184, 38, 12, W); poly(g, p, "#ff6a1f"); poly(g, [[-29, -46], [29, -46], [39, -6], [-39, -6]], W); poly(g, [[-46, 24], [46, 24], [53, 52], [-53, 52]], W); rr2(g, -82, 74, 164, 22, 8, "#ff6a1f"); },
    g => { g.lineJoin = "round"; g.lineWidth = 22; g.strokeStyle = W; const p = [[-92, -52], [-46, 0], [0, -82], [46, 0], [92, -52], [74, 70], [-74, 70]]; poly(g, p, W); g.stroke(); poly(g, p, "#ffc22e"); for (const [x, c] of [[-44, "#e23b2e"], [0, "#2d6cdb"], [44, "#38a169"]]) circ(g, x, 42, 13, c); },
    g => { rr2(g, -116, -54, 232, 108, 10, W); for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { g.fillStyle = (x + y) % 2 ? W : K; g.fillRect(-108 + x * 24, -46 + y * 23, 24, 23); } },
    g => { rr2(g, -62, -114, 124, 184, 58, W); rr2(g, -24, 40, 48, 74, 18, W); rr2(g, -50, -102, 100, 160, 46, "#ff5a8a"); g.save(); rr2(g, -50, -102, 100, 160, 46); g.clip(); g.fillStyle = "#ffb020"; g.fillRect(-50, -46, 100, 52); g.fillStyle = "#6fd8ff"; g.fillRect(-50, 6, 100, 60); g.restore(); rr2(g, -10, 58, 20, 46, 8, "#e0b070"); },
    g => { rr2(g, -104, -100, 208, 200, 40, W); rr2(g, -66, -20, 104, 96, 18, "#7a4a2a"); line(g, 13, "#7a4a2a", () => g.arc(42, 22, 26, -1.3, 1.3)); line(g, 7, "#b9aa98", () => { for (const x of [-42, -14, 14]) { g.moveTo(x, -34); g.quadraticCurveTo(x + 14, -52, x, -64); g.quadraticCurveTo(x - 12, -76, x + 2, -88); } }); },
    label("#e23b2e", W, [["NO", -30, 48, "Bowl"], ["SKIPS", 24, 50, "Bowl"]], 60),
    label("#8a4fd0", "#fff04a", [["B-SIDES", -20, 50, "Bowl"], ["ARE BETTER", 28, 34, "Anton"]], 56),
    label("#38a169", W, [["BE KIND", -24, 42, "Bowl"], ["return the good ones", 24, 22, "Marker"]], 50),
    label(W, "#d8262c", [["FRAGILE", -16, 56, "Anton"], ["handle like a baby", 34, 21, "Marker"]], 58),
    label("#ff9ac0", K, [["DO NOT", -26, 38, "Anton"], ["BEND", 24, 54, "Bowl"]], 58),
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 100, "#1fb8b0"); circ(g, 0, 0, 34, W); say(g, "45", -64, 48, "Bowl", K); say(g, "RPM", 66, 34, "Anton", K); },
    label("#1a1a1e", "#7dff70", [["I BRAKE FOR", -28, 34, "Anton"], ["RECORDS", 20, 40, "Bowl"]], 52),
    label("#c9b48a", K, [["MONO", 0, 70, "Anton"]], 44),
    label("#2b3f73", "#ffd92e", [["STEREO", -6, 58, "Anton"], ["both ears required", 38, 20, "Elite"]], 56),
    g => { circ(g, 0, 0, 110, W); circ(g, 0, 0, 100, "#ff7a1a"); line(g, 5, K, () => g.arc(0, 0, 86, 0, T2)); say(g, "DJ", -22, 70, "Bowl", K); say(g, "ON DUTY", 36, 32, "Anton", W, 140); },
    label("#fbd3e0", "#8a1f4a", [["my other bag", -26, 28, "Marker"], ["is a crate", 16, 36, "Marker"]], 48),
  ];
})();
const stickM = paper(tex(2048, 2048, g => STICKERS.forEach((draw, i) => { g.save(); g.translate(128 + i % 8 * 256, 128 + Math.floor(i / 8) * 256); draw(g); g.restore(); })), .3); stickM.roughness = .45; stickM.alphaTest = .06;
const stickG = STICKERS.map((_, i) => { const q = new T.PlaneGeometry(1, 1), u = q.attributes.uv; for (let k = 0; k < 4; k++) u.setXY(k, (i % 8 + u.getX(k)) / 8, 1 - (Math.floor(i / 8) + 1 - u.getY(k)) / 8); return q; }); let deal = [];
const shuffleStickers = () => { deal = STICKERS.map((_, k) => k); for (let k = deal.length - 1; k; k--) { const q = Math.floor(R() * (k + 1)); [deal[k], deal[q]] = [deal[q], deal[k]]; } };      // dealt once each, so none repeats
function slap(g, n) {                 // stick n of them on the front of a bin, wherever there's room
  const placed = []; for (let i = 0; i < n; i++) { if (!deal.length) return; const size = rr(.32, .46); for (let t = 0; t < 40; t++) { const x = rr(-.6 + size * .52, .6 - size * .52), y = rr(.12 + size * .5, 1.33 - size * .5); if (placed.some(p => Math.hypot(p[0] - x, p[1] - y) < (p[2] + size) * .43)) continue; placed.push([x, y, size]); const m = add(stickG[deal.pop()], stickM, x, y, 1.119 + i * .0012, g); m.scale.setScalar(size); m.rotation.z = rr(-.42, .42); m.castShadow = false; break; } }
}
const sideG = () => { const s = new T.Shape([[-1.12, 0], [1.12, 0], [1.12, .34], [.5, .5], [-1.12, .92]].map(p => new T.Vector2(...p))); return new T.ExtrudeGeometry(s, { depth: .06, bevelEnabled: false }); };
let nBin = 0; const dummy = new T.Object3D();
function bin(id, name, x, z, c, lift = 0) {
  const g = new T.Group(), y = 1.45; g.position.set(x, lift, z); S.add(g);
  box(1.3, .08, 2.3, ply, 0, y, 0, g); box(1.3, 1.4, .07, ply, 0, .72, 1.08, g); for (const s of [-.62, .62]) { box(.07, 1.4, 2.2, ply, s, .72, 0, g); const m = add(sideG(), ply, s + .03, y + .02, 0, g); m.rotation.y = -HALF; }
  box(1.3, .34, .07, ply, 0, y + .2, 1.12, g); box(1.3, .95, .07, ply, 0, y + .45, -1.12, g);
  plane(lift ? 1.24 : 1.12, lift ? .44 : .36, tag(name, c), 0, y + (lift ? .1 : .12), 1.165, 0, rr(-.03, .03), g);
  slap(g, nBin < 7 ? 5 : 3);
  const slot = { id, x, y: y + .05 + lift, z, dz: 0, items: [], rim: [1.085, 1.82 + lift], base: .02, stand: 13 }; slots.set(id, hit(g, "bin", id) && slot);
  const hb = new T.Mesh(new T.BoxGeometry(1.3, 2.7, 2.4), new T.MeshBasicMaterial({ visible: false })); hb.position.y = 1.35; g.add(hb); hit(hb, "bin", id);
  nBin++; for (let i = 0; i < 17; i++) { const k = i ? Math.floor(R() * 12) : nBin * 5 % 12; dummy.position.set(x + rr(-.03, .03), y + .05 + lift + rr(0, .02), z + .72 - i * .098); dummy.rotation.set(-.2 + rr(-.03, .03), 0, 0); dummy.updateMatrix(); slot.items.push([k, fill[k].push(dummy.matrix.clone()) - 1]); }
}
let fillers = [], binGs = [];
const fillMats = fill.map((_, k) => [edgeM, M("#fff", .55, { map: tex(256, 256, (g, w) => { abstract(g, w, k); wear(g, w); }) }), backM]);
const LIFT = .72;                      // the back row stands on a platform, so its signs show over the front row
{ const deck = M("#6d3d1e", .6), w = 11.75, x = -.63; box(w, LIFT, 2.75, ply, x, LIFT / 2 - .03, -5.95); box(w + .12, .07, 2.87, deck, x, LIFT - .035, -5.95); for (let i = 0; i < 9; i++) box(.05, LIFT - .08, .03, deck, x - w / 2 + .06 + i * (w - .12) / 8, LIFT / 2 - .04, -4.56); }
const FRONT = 6;                       // 6 bins and the clerk's in front, 8 along the back wall
function setBins(bins) {
  for (const g of binGs) { S.remove(g); slots.delete(g.userData.id); g.traverse(o => { if (!o.geometry || o.material === stickM) return; o.geometry.dispose(); const i = glow.findIndex(x => x[0] === o.material); if (i >= 0) { glow.splice(i, 1); o.material.map.dispose(); o.material.dispose(); } }); }
  for (const o of fillers) { S.remove(o); o.dispose(); } binGs = []; fill.forEach(l => l.length = 0); nBin = 0; shuffleStickers();
  const put = (id, name, x, z, c, lift) => { bin(id, name, x, z, c, lift); const g = S.children.at(-1); g.userData.id = id; binGs.push(g); };
  bins.slice(0, FRONT).forEach((b, i) => put(b.id, b.name, -4.35 + i * 1.42, -.6)); put("clerk", "Clerk's pulls", -4.35 + FRONT * 1.42, -.6, "#ffe04a");
  bins.slice(FRONT, FRONT + 8).forEach((b, i) => put(b.id, b.name, -5.6 + i * 1.42, -5.9, undefined, LIFT));
  fillers = fill.map((ms, k) => { const o = new T.InstancedMesh(sleeveG, fillMats[k], ms.length || 1); o.count = ms.length; ms.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.raycast = () => {}; S.add(o); return o; }); light(mood);
  wake(true);
}
const ZERO = new T.Matrix4().makeScale(0, 0, 0);
function showFill(slot, show) { if (slot.meshes) slot.meshes.forEach(m => m.visible = show); for (const [k, i] of slot.items || []) { fillers[k].setMatrixAt(i, show ? fill[k][i] : ZERO); fillers[k].instanceMatrix.needsUpdate = true; } }

/* ---------- your milk crates ---------- */
const CC = ["#d23a2a", "#2356b8", "#e8b51e", "#2c8f58", "#e8702a", "#8a4fb0"]; let crateGs = [];
const crateLabel = new Map();
const crateBody = (g, m, y) => {
  box(1.3, .06, 1.8, m, 0, y - .06, 0, g);
  for (const s of [-1, 1]) { for (const h of [.05, .38, .74]) { box(1.34, h > .7 ? .12 : .06, .05, m, 0, h, s * .9, g); box(.05, h > .7 ? .12 : .06, 1.84, m, s * .65, h, 0, g); } for (let k = 0; k < 7; k++) box(.05, .75, .05, m, -.65 + k * .2166, .39, s * .9, g); for (let k = 0; k < 9; k++) box(.05, .75, .05, m, s * .65, .39, -.9 + k * .225, g); }
}, boxed = new T.MeshBasicMaterial({ visible: false });
function setCrates(all) {
  for (const g of crateGs) { S.remove(g); slots.delete("crate:" + g.userData.id); g.traverse(o => { if (o.geometry && o.geometry !== sleeveG) o.geometry.dispose(); }); }
  const tint = c => all.indexOf(c) % CC.length, crates = all.filter(c => !c.away), away = all.filter(c => c.away);
  crateGs = crates.slice(0, 6).map((c, n) => {
    const g = new T.Group(), y = .42; g.userData.id = c.id; g.position.set(-4.7 + n * 1.7, 0, 2.35 + (n % 2) * .12); S.add(g); const m = M(CC[tint(c)], .5); crateBody(g, m, y);
    const key = c.name; if (!crateLabel.has(key)) crateLabel.set(key, tag(key, "#f6efdc")); plane(1.0, .32, crateLabel.get(key), 0, .44, .935, 0, rr(-.03, .03), g);
    const meshes = c.records.slice(0, 9).map((r, i) => { const s = sleeve(r, g); s.position.set(rr(-.03, .03), y, .42 - i * .12); s.rotation.x = -.16; return s; });
    const hb = new T.Mesh(new T.BoxGeometry(1.4, 1.5, 1.9), new T.MeshBasicMaterial({ visible: false })); hb.position.y = .75; g.add(hb); hit(g, "crate", c.id);
    const slot = { id: "crate:" + c.id, x: g.position.x, y, z: g.position.z, dz: -.22, meshes, rim: [.875, .8], base: .14, stand: 9 }; slots.set(slot.id, slot); if (digging?.slot.id === slot.id) { digging.slot = slot; showFill(slot, false); }
    return g;
  });
  away.slice(0, 6).forEach((c, n) => {          // two tidy piles under the stairs
    const g = new T.Group(); g.userData.id = c.id; g.scale.setScalar(.62); g.position.set(-7.55 + rr(-.03, .03), Math.floor(n / 2) * .55, -3.4 - (n % 2) * 1.25); g.rotation.y = HALF + rr(-.05, .05); S.add(g); crateBody(g, M(CC[tint(c)], .5), .42);
    c.records.slice(0, 5).forEach((r, i) => { const s = sleeve(r, g); s.position.set(rr(-.03, .03), .42, .5 - i * .2); s.rotation.x = -.16; if (n + 2 < Math.min(6, away.length)) s.scale.y = .4; });
    const hb = new T.Mesh(new T.BoxGeometry(1.4, 1.3, 1.9), boxed); hb.position.y = .65; g.add(hb); hit(g, "store", away.length); crateGs.push(g);
  }); wake(true);
}

/* ---------- the record clock ---------- */
const clock = new T.Group(); clock.position.set(-5.98, 4.22, -7.41); S.add(clock); let clockAt = -1; const clockHands = [], pend = new T.Group();
{ const face = tex(512, 512, (c, W) => { c.fillStyle = "#0d0d0e"; c.fillRect(0, 0, W, W); for (let r = 96; r < 246; r += 3) { c.strokeStyle = `rgba(255,255,255,${.05 + (r % 9 ? 0 : .07)})`; c.beginPath(); c.arc(256, 256, r, 0, 7); c.stroke(); } const q = c.createConicGradient(.6, 256, 256); for (let i = 0; i <= 16; i++) q.addColorStop(i / 16, `rgba(255,250,240,${i % 8 == 2 ? .34 : 0})`); c.fillStyle = q; c.beginPath(); c.arc(256, 256, 248, 0, 7); c.fill(); c.fillStyle = "#e0301e"; c.beginPath(); c.arc(256, 256, 88, 0, 7); c.fill(); c.fillStyle = "#f6efdc"; c.textAlign = "center"; c.font = "26px Bowl"; c.fillText("SPIN AGAIN", 256, 222, 150); c.font = "19px Elite"; c.fillText("side one, all day", 256, 316, 150);
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; c.save(); c.translate(256 + Math.sin(a) * 212, 256 - Math.cos(a) * 212); c.rotate(a); c.fillStyle = "#ffe04a"; c.fillRect(-(k % 3 ? 4 : 8), -16, k % 3 ? 8 : 16, 32); c.restore(); } });
  cyl(.62, .62, .03, M("#0c0c0c", .4), 0, 0, 0, clock, 64).rotation.x = HALF; const faceM = M("#fff", .32, { map: face, emissive: "#fff", emissiveMap: face, emissiveIntensity: 0 }); glow.push([faceM, 0, .3]); add(new T.CircleGeometry(.615, 64), faceM, 0, 0, .017, clock);
  const cream = M("#f6efdc", .4, { emissive: "#f6efdc", emissiveIntensity: 0 }), red = M("#e0301e", .4); glow.push([cream, 0, .35]); for (const [l, w, m, z] of [[.33, .05, cream, .032], [.48, .034, cream, .046], [.52, .013, red, .06]]) { const h = new T.Group(); h.position.z = z; clock.add(h); box(w, l, .012, m, 0, l / 2 - .03, 0, h).castShadow = false; clockHands.push(h); } cyl(.03, .03, .03, M("#111", .4), 0, 0, .066, clock).rotation.x = HALF;
  pend.position.set(0, -.15, -.02); clock.add(pend); box(.022, .74, .012, M("#c9a24a", .3, { metalness: .9 }), 0, -.37, 0, pend).castShadow = false; const s = new T.Shape(); s.moveTo(-.13, .1); s.quadraticCurveTo(0, .16, .13, .1); s.quadraticCurveTo(.12, -.06, 0, -.17); s.quadraticCurveTo(-.12, -.06, -.13, .1); add(new T.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelSize: .01, bevelThickness: .006 }), M("#d23a2a", .25), 0, -.74, 0, pend).castShadow = false; hit(clock, "clock"); }
function tellTime(now) {
  const d = new Date(), s = d.getSeconds(), m = d.getMinutes() + s / 60, h = d.getHours() % 12 + m / 60; if (clockAt !== s) { clockAt = s; [h / 12, m / 60, s / 60].forEach((k, i) => clockHands[i].rotation.z = -k * Math.PI * 2); }
  pend.rotation.z = calm ? 0 : Math.sin(now / 1000 * Math.PI) * .2;      // one swing a second
}

/* ---------- Reverb, the shop cat (cat.js) ---------- */
let reverb = null, reverbBox = null; const frustum = new T.Frustum(), viewM = new T.Matrix4(), near1 = new T.Sphere();
function setCat(where) {                 // null: he's off somewhere
  if (reverb) { S.remove(reverb.group, reverbBox); reverb.dispose(); reverbBox.geometry.dispose(); reverb = null; } if (!where) return wake(true);
  reverb = createCat(where, calm); S.add(reverb.group); reverb.group.updateMatrixWorld(true); const b = new T.Box3().setFromObject(reverb.group), c = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()); reverb.group.traverse(o => { o.raycast = () => {}; });
  reverbBox = add(new T.BoxGeometry(z.x, z.y, z.z), boxed, c.x, c.y, c.z); reverbBox.castShadow = reverbBox.receiveShadow = false; hit(reverbBox, "cat"); wake(true);
}
// Could you see this spot right now? He only ever comes or goes when the answer is no.
const sees = where => { if (moving) return true; const [x, y, z] = spotAt(where); near1.center.set(x, y + .4, z); near1.radius = 1.1; return frustum.setFromProjectionMatrix(viewM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsSphere(near1); };

/* ---------- the zine rack, between the ladder and the first bin ---------- */
const RACK = new T.Group(), pockets = []; RACK.position.set(-6.06, 0, -1.7); RACK.rotation.y = .16; S.add(RACK);
{ const w = M("#23242a", .35, { metalness: .7 }), rod = (x, y, z, h, r = .014) => cyl(r, r, h, w, x, y, z, RACK, 8), bar = (y, z, len = .98, r = .011) => { rod(0, y, z, len, r).rotation.z = HALF; };
  for (const x of [-.5, .5]) { rod(x, 1.6, -.1, 3.2, .022); rod(x, .03, .06, .62, .022).rotation.x = HALF; } for (const y of [.12, 3.18]) bar(y, -.1, 1.02, .018); for (let i = 1; i < 6; i++) rod(-.5 + i / 6, 1.65, -.11, 3.06, .006);
  for (let row = 0; row < 4; row++) { const y = 2.32 - row * .7; bar(y, .1); bar(y + .16, .13); bar(y, -.02); for (const x of [-.49, 0, .49]) { rod(x, y, .02, .2, .009).rotation.x = HALF; rod(x, y + .08, .115, .17, .009).rotation.x = .18; } }
  plane(1.04, .42, paper(tex(520, 210, (c, W, H) => { c.fillStyle = "#ffe04a"; c.fillRect(0, 0, W, H); c.fillStyle = "#16130f"; c.textAlign = "center"; c.font = "124px Marker"; c.fillText("ZINES", W / 2, 124); c.font = "36px Elite"; c.fillText("read one, put it back", W / 2, 180); }), .3), 0, 3.4, -.08, 0, .02, RACK);
  const hb = new T.Mesh(new T.BoxGeometry(1.15, 3.7, .6), boxed); hb.position.y = 1.85; RACK.add(hb); hit(RACK, "rack"); }
const ZH = .63, blank = M("#e6e1d2", .9), notes = [["your zine", "here"], ["still at", "the printer"], ["ink's", "not dry"], ["reserved", "(for you?)"]].map(([a, b], i) => paper(tex(256, 166, (c, W, H) => { c.fillStyle = ["#f6efdc", "#ffc9dc", "#cfe8f5", "#d9f0c0"][i]; c.fillRect(0, 0, W, H); c.fillStyle = "#1b1a18"; c.textAlign = "center"; c.font = "44px Marker"; c.fillText(a, W / 2, 76, W - 20); c.fillText(b, W / 2, 126, W - 20); }), .3));
let zineJob = 0;
async function setZines(all) {
  const me = ++zineJob, got = await Promise.all(all.slice(0, 8).map(z => new Promise(done => { const im = new Image(); im.onload = () => done([z, im]); im.onerror = () => done(null); im.src = z.pages[0]; }))); if (me !== zineJob) return;
  for (const p of pockets) { RACK.remove(p.g); if (p.own) { const k = glow.findIndex(e => e[0] === p.own[0]); if (k >= 0) glow.splice(k, 1); p.own.forEach(x => x.dispose()); } } pockets.length = 0; const ready = got.filter(Boolean);
  for (let i = 0; i < 8; i++) {
    const g = new T.Group(), z = ready[i]; g.position.set(i % 2 ? .245 : -.245, 2.345 - Math.floor(i / 2) * .7, .02); g.rotation.set(-.13, 0, (i * 37 % 5 - 2) * .008); RACK.add(g); let own = null;
    if (z) { const [zine, im] = z, w = Math.min(.45, ZH * im.width / im.height), h = w * im.height / im.width, m = paper(tex(Math.round(700 * w / h), 700, (c, W, H) => c.drawImage(im, 0, 0, W, H)), .22); own = [m, m.map]; for (let k = 2; k; k--) box(w, h, .008, blank, k * .006 - .009, h / 2 + k * .008, -.012 * k, g); const f = plane(w, h, m, 0, h / 2, .001, 0, 0, g); hit(g, "zine", zine.id); pockets.push({ g, own, id: zine.id, face: f, w, h }); }
    else { const f = plane(.36, .233, notes[(i * 3 + 3) % 4], 0, .24, 0, 0, (i % 3 - 1) * .05, g); hit(g, "zine", ""); pockets.push({ g, own, id: "" }); }
  }
  light(mood); wake(true);
}
let mag; const zineBox = id => { const p = id == "table" ? { face: mag, w: .45, h: .6 } : pockets.find(p => p.id === id); if (!p) return null; let l = 1e9, t = 1e9, r = -1e9, b = -1e9; p.face.updateWorldMatrix(true, false); for (const x of [-1, 1]) for (const y of [-1, 1]) { const v = p.face.localToWorld(new T.Vector3(x * p.w / 2, y * p.h / 2, 0)).project(cam), X = (v.x + 1) / 2 * innerWidth, Y = (1 - v.y) / 2 * innerHeight; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y); } return { left: l, top: t, width: r - l, height: b - t }; };
const zineOut = id => { for (const p of pockets) if (p.id) p.face.visible = p.id !== id; wake(true); };
let wallS = [];
function setWall(recs) { wallS.forEach(s => S.remove(s)); wallS = recs.slice(0, 8).map((r, i) => { const s = sleeve(r); s.position.set(-4.8 + i * 1.03, 3.1, -7.3); s.scale.setScalar(.76); s.rotation.x = -.1; return s; }); while (wallS.length < 8) { const i = wallS.length, m = new T.Mesh(sleeveG, fillMats[[3, 9, 0, 4, 7, 1, 11, 2][i]]); m.position.set(-4.8 + i * 1.03, 3.1, -7.3); m.scale.setScalar(.76); m.rotation.x = -.1; S.add(m); wallS.push(m); } wake(true); }

/* ---------- counter, turntable, TV ---------- */
rbox(2.8, 2.0, 8.2, .04, ply, 7.6, 1.0, -.9); rbox(2.9, .14, 8.4, .05, M("#6d3d1e", .35), 7.55, 2.07, -.9);      // runs right up to the wall
for (let i = 0; i < 7; i++) if (i != 2) plane(.64, .85, FLYERS[26 + i], 6.19, 1.15 + rr(-.15, .15), 2.6 - i * 1.05, -HALF, rr(-.1, .1));
const TT = new T.Group(); TT.position.set(7.05, 2.14, 1.52); S.add(TT);
const DYE = { player: M("#8d9196", .42, { metalness: .7 }), tv: M("#c9bfa6", .55), tape: M("#2f5fa8", .35, { metalness: .55 }) };   // what the color menu can repaint, besides the carpet
rbox(1.75, .26, 1.4, .04, DYE.player, 0, .17, 0, TT); for (const a of [-.75, .75]) for (const b of [-.55, .55]) cyl(.09, .11, .08, M("#111"), a, .03, b, TT);
const platter = new T.Group(); platter.position.set(-.2, 0, 0); TT.add(platter); cyl(.55, .55, .06, M("#8f9296", .25, { metalness: .9 }), 0, .33, 0, platter, 64); cyl(.52, .52, .02, M("#1d1d20", 1), 0, .365, 0, platter, 64); cyl(.012, .012, .1, M("#ddd", .2, { metalness: 1 }), 0, .41, 0, platter);
cyl(.15, .16, .1, M("#2a2b2e", .4), .62, .34, -.42, TT); box(.05, .02, .62, M("#3a3b3e", .6), .74, .31, .32, TT); box(.11, .05, .06, M("#e8e8e8", .4), .74, .33, .24, TT); cyl(.07, .07, .03, M("#2b2c2f", .4), -.76, .315, .55, TT);
const led = cyl(.02, .02, .06, new T.MeshBasicMaterial({ color: "#3a0f08" }), -.6, .33, .6, TT);
hit(TT, "player");
const arm = new T.Group(), chrome = M("#e6e6e6", .18, { metalness: 1 }), AL = .95; arm.position.set(.62, .5, -.42); arm.rotation.order = "YXZ"; TT.add(arm); hit(arm, "player");
add(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 0, -.2), new T.Vector3(0, 0, 0), new T.Vector3(.035, 0, .45), new T.Vector3(.02, -.015, .75), new T.Vector3(0, -.06, AL)]), 40, .017, 10), chrome, 0, 0, 0, arm); cyl(.05, .05, .2, chrome, 0, -.05, 0, arm); cyl(.065, .065, .13, chrome, 0, 0, -.2, arm).rotation.x = HALF; rbox(.07, .05, .16, .015, M("#17171a", .4), 0, -.07, AL, arm);
const CD = Math.hypot(.82, .42), PC = -Math.atan2(.82, .42), armAt = rho => PC + Math.acos((AL * AL + CD * CD - rho * rho) / (2 * AL * CD)), REST = .1; arm.rotation.set(-.05, REST, 0);
const TV = new T.Group(); TV.scale.setScalar(.9); TV.position.set(8.08, 2.14, -1.0); TV.rotation.y = -.3; S.add(TV);
rbox(1.6, .3, 1.1, .03, M("#1d1d20", .45), 0, .16, 0, TV); 
// the green clock under the TV: time left on the song, or 12:00 because nobody ever set it
const tvC = canvasOf(224, 64, () => {}), tvT = texOf(tvC); let tvSays; plane(.56, .16, new T.MeshBasicMaterial({ map: tvT }), .42, .18, .552, 0, 0, TV);
function tvClock(left) { const n = left === null ? 0 : Math.ceil(left), h = Math.floor(n / 3600), two = x => String(x).padStart(2, "0"), says = left === null ? "12:00" : "-" + (h ? h + ":" + two(Math.floor(n / 60) % 60) : Math.floor(n / 60)) + ":" + two(n % 60); if (says === tvSays) return; tvSays = says;
  const g = tvC.getContext("2d"); g.fillStyle = "#04140c"; g.fillRect(0, 0, 224, 64); g.fillStyle = "#4dffb0"; g.font = "50px Anton"; g.textAlign = "center"; g.fillText(says, 112, 52); tvT.needsUpdate = true; wake(); }

rbox(1.75, 1.42, 1.2, .09, DYE.tv, 0, 1.03, 0, TV); rbox(1.2, 1, .7, .12, DYE.tv, 0, 1.01, -.75, TV);
const SW = 1.36, SH = 1.02, idle = new T.MeshBasicMaterial({ map: tex(400, 300, (g, w, h) => { ["#c9c9c9", "#c7c12f", "#35bfc0", "#35bf3a", "#bd3abf", "#bd2f2c", "#2f35bd"].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 7, 0, w / 7 + 1, h * .72); }); g.fillStyle = "#111"; g.fillRect(0, h * .72, w, h); g.fillStyle = "#f4f1e6"; g.font = "30px Anton"; g.textAlign = "center"; g.fillText("PUT A RECORD ON", w / 2, h * .9); g.fillStyle = "rgba(0,0,0,.2)"; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.5); }) });
const screen = plane(SW, SH, idle, -.12, 1.07, .612, 0, 0, TV), tvArt = canvasOf(400, 300, () => {}), dark = new T.MeshBasicMaterial({ map: texOf(tvArt) }); rbox(SW + .1, SH + .1, .04, .04, M("#141414", .3), -.12, 1.07, .585, TV);
for (let i = 0; i < 3; i++) cyl(.05, .05, .04, M("#6a5f4a", .4), .72, 1.4 - i * .2, .61, TV).rotation.x = HALF; for (const a of [-1, 1]) cyl(.012, .012, 1.1, M("#ddd", .2, { metalness: 1 }), a * .38, 2.2, -.1, TV).rotation.z = -a * .5; hit(TV, "player");
const tvL = new T.PointLight("#ff8fb0", .6, 6); tvL.position.set(0, 1, 1.4); TV.add(tvL);
// the gold record: the shop's first pressing, framed
{ const g = new T.Group(); g.position.set(8.94, 3.95, .55); g.rotation.set(0, -HALF, -.012, "YXZ"); S.add(g); const wood2 = M("#2a1509", .35), shine = M("#f0b429", .2, { metalness: 1 }); rbox(1.4, 1.72, .1, .03, wood2, 0, 0, 0, g);
  plane(1.24, 1.56, paper(tex(496, 624, (c, w, h) => { c.fillStyle = "#15120f"; c.fillRect(0, 0, w, h); speck(c, w, h, 4000, .12); c.strokeStyle = "#8a6a1e"; c.lineWidth = 3; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = "#d9a52c"; c.fillRect(58, 474, w - 116, 112); c.strokeStyle = "#6d4d0c"; c.lineWidth = 3; c.strokeRect(66, 482, w - 132, 96); c.fillStyle = "#1d1405"; c.textAlign = "center"; c.font = "44px Marker"; c.fillText("Fourth pressing", w / 2, 526, 340); c.font = "32px Elite"; c.fillText("version 1.3", w / 2, 566); }), .35), 0, 0, .056, 0, 0, g);
  const d = cyl(.52, .52, .02, [shine, shine, shine], 0, .2, .075, g, 72); d.rotation.x = HALF; for (const q of [.47, .42, .37, .32, .27]) add(new T.TorusGeometry(q, .004, 6, 72), M("#a87412", .35, { metalness: 1 }), 0, .2, .087, g);
  const lab = new T.Mesh(new T.CircleGeometry(.2, 48), paper(tex(256, 256, (c, w) => { c.fillStyle = "#c8321f"; c.fillRect(0, 0, w, w); c.fillStyle = "#f6efdc"; c.textAlign = "center"; c.font = "92px Bowl"; c.fillText("1.3", w / 2, 118); c.font = "27px Elite"; c.fillText("side one", w / 2, 190); c.fillStyle = "#15120f"; c.beginPath(); c.arc(w / 2, w / 2 + 14, 9, 0, 7); c.fill(); }), .35)); lab.position.set(0, .2, .09); g.add(lab); hit(g, "gold"); }
// a little wooden stand that holds the sleeve of whatever is playing
{ const g = new T.Group(); g.position.set(6.6, 2.14, -.3); g.rotation.y = .12; S.add(g); const w = M("#7a4a24", .45); rbox(.92, .06, .34, .02, w, 0, .03, .02, g); rbox(.92, .09, .045, .015, w, 0, .1, .1, g); const back = new T.Group(); back.position.set(0, .05, -.05); back.rotation.x = -.22; g.add(back); for (const x of [-.24, .24]) rbox(.07, .74, .035, .012, w, x, .37, 0, back); rbox(.62, .07, .03, .012, w, 0, .62, 0, back); box(.05, .62, .03, w, 0, .28, -.3, g).rotation.x = .38; hit(g, "player"); }
// the service bell
const bell = new T.Group(); bell.position.set(6.56, 2.14, 2.92); bell.scale.setScalar(.8); S.add(bell);
const dome = add(new T.LatheGeometry([[0, .19], [.05, .188], [.1, .172], [.145, .14], [.175, .095], [.19, .05], [.2, .035], [.19, .035], [.16, .09], [0, .17]].map(p => new T.Vector2(...p)), 48), M("#d9dce0", .16, { metalness: 1 }), 0, .02, 0, bell);
cyl(.215, .225, .035, M("#17171a", .4), 0, .018, 0, bell, 48); const knob = new T.Group(); bell.add(knob); cyl(.012, .012, .07, M("#c9a04a", .3, { metalness: .9 }), 0, .23, 0, knob); cyl(.036, .036, .022, M("#c9a04a", .3, { metalness: .9 }), 0, .27, 0, knob);
{ const hb = new T.Mesh(new T.CylinderGeometry(.13, .24, .3, 20), new T.MeshBasicMaterial({ visible: false })); hb.position.y = .15; bell.add(hb); } hit(bell, "bell");
const ring = () => { tween(.1, k => knob.position.y = -.035 * k).then(() => tween(.25, k => knob.position.y = -.035 * (1 - k))); tween(.7, k => bell.rotation.z = Math.sin(k * 26) * .035 * (1 - k), k => k); };
// a small copy of the counter menu, taped up under the bell; it grows into the real one when you ring
const menu = hit(plane(1.16, .5, paper(tex(928, 400, (c, w, h) => { c.fillStyle = "#f6efdc"; c.fillRect(0, 0, w, h); const ink = "#1b1a18", frame = (x, y, W, H, f) => { c.fillStyle = f; c.fillRect(x, y, W, H); c.strokeStyle = ink; c.lineWidth = 5; c.strokeRect(x, y, W, H); }; c.fillStyle = ink; c.font = "64px Marker"; c.fillText("Ask at the counter", 40, 88); frame(42, 118, 600, 92, "#fffaf0"); c.fillStyle = "#8f897c"; c.font = "38px Elite"; c.fillText("Artist, album, or a link", 64, 177); c.fillStyle = "#ffe04a"; c.fillRect(664, 116, 224, 96); c.fillStyle = ink; c.font = "50px Marker"; c.fillText("Find it", 690, 182); c.font = "38px Elite"; c.fillText("Or walk to a bin", 42, 260); frame(42, 284, 490, 80, "#fffaf0"); c.fillStyle = ink; c.fillText("Pick a bin", 64, 336); frame(552, 284, 336, 80, "#f6efdc"); c.fillStyle = ink; c.font = "33px Elite"; c.fillText("Change the bins", 572, 335, 300); }), .3), 6.86, 1.6, 3.225, 0, -.02), "bell");
{ const m = M("#e8dca0", .7, { transparent: true, opacity: .8 }); for (const [x, y, a] of [[-.5, .23, .7], [.5, .23, -.7]]) plane(.24, .075, m, x, y, .006, 0, a, menu); }
const menuBox = () => { const p = [[-.58, .25], [.58, .25], [.58, -.25], [-.58, -.25]].map(([x, y]) => { const v = menu.localToWorld(new T.Vector3(x, y, 0)).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }), X = p.map(a => a[0]), Y = p.map(a => a[1]), l = Math.min(...X), t = Math.min(...Y); return { left: l, top: t, width: Math.max(...X) - l, height: Math.max(...Y) - t }; };
// the lava lamp, beside the turntable; its color can be changed
const lamp = new T.Group(); lamp.position.set(8.5, 2.14, 1.3); lamp.scale.setScalar(.85); S.add(lamp); { const m = M("#b98a3a", .3, { metalness: .8 }); cyl(.12, .2, .32, m, 0, .16, 0, lamp); cyl(.04, .1, .16, m, 0, 1.12, 0, lamp); }
const lavaM = new T.MeshStandardMaterial({ color: "#ff5a2a", emissive: "#ff5a2a", emissiveIntensity: .75, transparent: true, opacity: .75 }); cyl(.09, .17, .72, lavaM, 0, .68, 0, lamp).castShadow = false;
const blobM = new T.MeshBasicMaterial({ color: "#ffd9a0" }), blobs = [.08, .06, .09, .04].map((r, i) => { const b = add(new T.SphereGeometry(r, 20, 20), blobM, rr(-.03, .03), .44 + i * .16, 0, lamp); b.castShadow = false; return b; }); let lavaPick = null; hit(lamp, "lava");
const flames = [], candle = new T.PointLight("#ffb060", 2.4, 4.5); candle.position.set(7.2, 3.0, -3.2); S.add(candle);
const flameG = new T.LatheGeometry([[0, 0], [.022, .02], [.03, .05], [.02, .1], [.008, .145], [0, .165]].map(p => new T.Vector2(...p)), 14), flameM = new T.MeshBasicMaterial({ color: new T.Color("#ffc35a").multiplyScalar(2) });
const flame = (x, y, z, k) => { const f = new T.Mesh(flameG, flameM); f.position.set(x, y, z); f.scale.setScalar(k); f.userData.k = k; S.add(f); return f; };
// the altar behind the TV: cloth, a seated Buddha on a riser, incense, candles and offerings
const gold = M("#c8922e", .34, { metalness: .82 }), oldGold = M("#8a5f1f", .45, { metalness: .75 }), AY = 2.15;
{
  const cloth = (w, h, fringe) => tex(w, h, (g) => { g.clearRect(0, 0, w, h); const b = fringe ? h - 46 : h; g.fillStyle = "#7a1626"; g.fillRect(0, 0, w, b); g.fillStyle = "#e0a030"; g.strokeStyle = "#e0a030"; g.lineWidth = 7; if (fringe) { g.fillRect(0, b - 30, w, 6); g.fillRect(0, b - 14, w, 10); for (let x = 3; x < w; x += 9) g.fillRect(x, b, 4, 30 + (x * 7) % 14); } else { g.strokeRect(16, 16, w - 32, h - 32); g.lineWidth = 3; g.strokeRect(32, 32, w - 64, h - 64); }
    g.globalAlpha = .85; for (let y = fringe ? 40 : 84; y < b - 50; y += 74) for (let x = 78; x < w - 50; x += 74) { g.save(); g.translate(x + (Math.round(y / 74) % 2 ? 37 : 0), y); if (x + 60 < w) for (let p = 0; p < 8; p++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -12, 3.6, 9, 0, 0, 7); g.fill(); } g.restore(); } g.globalAlpha = 1; speck(g, w, b, 5000, .12); });
  const top = flat(2.5, 2.25, M("#fff", .95, { map: cloth(640, 576) }), 7.35, AY + .004, -3.2); top.receiveShadow = true;
  const drape = plane(2.25, .62, M("#fff", .95, { map: cloth(640, 176, true), transparent: true, side: T.DoubleSide }), 6.085, AY - .3, -3.2, -HALF); drape.castShadow = false;
  const AZ = -3.2; rbox(.84, .26, 1.24, .03, M("#5a2d18", .45), 8.14, AY + .13, AZ); rbox(.7, .3, 1.0, .03, M("#6d3a20", .45), 8.18, AY + .41, AZ); rbox(.66, .04, .92, .02, M("#c23b2a", .9), 8.18, AY + .57, AZ);
  const B = new T.Group(); B.position.set(8.16, AY + .59, AZ); B.rotation.y = -HALF; B.scale.setScalar(.9); S.add(B);      // facing the records
  const ball = (x, y, z, a, b, c, m = gold, p = B) => { const o = add(new T.SphereGeometry(1, 28, 20), m, x, y, z, p); o.scale.set(a, b, c); return o; }, tube = (pts, rad, m = gold) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 28, rad, 10), m, 0, 0, 0, B);
  cyl(.4, .43, .07, oldGold, 0, .035, 0, B, 40); for (const [n, rad, y, tilt, off] of [[16, .4, .1, .75, 0], [16, .35, .15, .45, .5]]) for (let k = 0; k < n; k++) { const h = new T.Group(); h.rotation.y = (k + off) / n * Math.PI * 2; B.add(h); ball(0, y, rad, .075, .085, .028, gold, h).rotation.x = tilt; } cyl(.35, .37, .1, oldGold, 0, .14, 0, B, 40);
  ball(0, .27, .02, .36, .1, .25); for (const x of [-1, 1]) { ball(x * .29, .265, .1, .14, .085, .15); ball(x * .11, .31, .2, .13, .04, .06).rotation.y = x * .35; tube([[x * .22, .7, 0], [x * .315, .56, .02], [x * .3, .43, .1], [x * .13, .36, .22], [x * .02, .355, .25]], .055); ball(x * .225, .7, 0, .085, .08, .08); ball(x * .128, .885, -.005, .022, .068, .03); }
  const body = add(new T.LatheGeometry([[0, .25], [.24, .27], [.215, .38], [.2, .47], [.235, .6], [.245, .68], [.17, .745], [.07, .775], [.062, .84], [0, .84]].map(p => new T.Vector2(...p)), 40), gold, 0, 0, 0, B); body.scale.z = .72; ball(0, .36, .25, .1, .03, .055);
  tube([[-.2, .755, -.02], [-.12, .7, .13], [.02, .57, .175], [.17, .44, .15], [.225, .36, .07]], .022, oldGold); tube([[-.235, .74, -.02], [-.17, .66, .13], [-.03, .52, .165], [.1, .4, .165]], .016, oldGold);
  ball(0, .925, .012, .125, .152, .13); ball(0, .975, -.018, .134, .122, .134, oldGold); ball(0, 1.095, -.02, .062, .06, .062, oldGold); ball(0, 1.16, -.02, .02, .026, .02);
  for (const x of [-1, 1]) { const e = add(new T.TorusGeometry(.028, .0045, 6, 14, Math.PI), M("#3a2408", .7), x * .048, .932, .131, B); e.rotation.z = Math.PI; e.castShadow = false; } ball(0, .905, .142, .013, .026, .014); ball(0, .862, .127, .03, .008, .008, oldGold); ball(0, .965, .138, .008, .008, .006, M("#c8322a", .5)); add(new T.TorusGeometry(.255, .014, 10, 60), gold, 0, .95, -.12, B); 
  // offerings and company
  const brass = M("#b58a3c", .3, { metalness: .85 }), bowl = (x, z, rad, m) => { const o = add(new T.LatheGeometry([[0, .02], [.55, .02], [.6, 0], [.62, .05], [.9, .3], [1, .62], [.95, .62], [.84, .32], [.5, .12], [0, .1]].map(p => new T.Vector2(p[0] * rad, p[1] * rad)), 36), m, x, AY, z); return o; };
  bowl(6.95, -3.86, .24, M("#2f6f73", .3)); const peel = M("#f0841e", .6), leaf = M("#3d7a34", .7); for (const [x, y, z] of [[-.09, .16, .04], [.09, .16, .05], [0, .16, -.1], [0, .3, 0]]) { const o = add(new T.SphereGeometry(.098, 20, 16), peel, 6.95 + x, AY + y, -3.86 + z); o.scale.y = .88; } { const l = add(new T.SphereGeometry(.05, 12, 8), leaf, 6.99, AY + .4, -3.86); l.scale.set(1, .15, .5); l.rotation.z = .3; }
  const wax = M("#f3e6c8", .6, { emissive: "#ff9a3c", emissiveIntensity: .22 }); for (const [x, z, h] of [[7.42, AZ + .62, .46], [7.42, AZ - .62, .46]]) { cyl(.06, .13, .09, brass, x, AY + .045, z); cyl(.11, .06, .03, brass, x, AY + .1, z); cyl(.045, .048, h, wax, x, AY + .11 + h / 2, z); flames.push(flame(x, AY + .11 + h, z, 1)); }
  for (const [x, z] of [[6.5, AZ + .4], [6.5, AZ - .4]]) { cyl(.08, .07, .06, M("#a83a4a", .25, { transparent: true, opacity: .85 }), x, AY + .035, z); flames.push(flame(x, AY + .055, z, .7)); }
  add(new T.LatheGeometry([[0, 0], [.09, 0], [.13, .08], [.12, .2], [.055, .32], [.07, .38], [.06, .38], [.045, .32], [0, .3]].map(p => new T.Vector2(...p)), 28), M("#dfe5ea", .25), 8.2, AY, -4.05); [["#ff9a1f", -.07, .62, .05], ["#ffb52e", .08, .7, -.03], ["#f0588a", 0, .55, .12], ["#ff9a1f", .02, .8, .02]].forEach(([c, x, y, z]) => { const p0 = [8.2, AY + .34, -4.05], stem = new T.CatmullRomCurve3([new T.Vector3(...p0), new T.Vector3(p0[0] + x * .4, AY + y * .75, p0[2] + z * .4), new T.Vector3(p0[0] + x, AY + y, p0[2] + z)]); add(new T.TubeGeometry(stem, 8, .008, 6), leaf); const m = M(c, .8); for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 9; k++) { const o = add(new T.SphereGeometry(.03, 8, 6), m, p0[0] + x + Math.cos(k * .7 + ring) * (.055 - ring * .02), AY + y + ring * .022, p0[2] + z + Math.sin(k * .7 + ring) * (.055 - ring * .02)); o.castShadow = false; } });
  { const c = cyl(.19, .2, .08, M("#2b3f73", .95), 6.98, AY + .045, -2.5); c.scale.z = 1; bowl(6.98, -2.5, .16, brass).position.y = AY + .085; const st = cyl(.018, .026, .34, M("#5a3018", .6), 7.2, AY + .11, -2.36); st.rotation.set(HALF, 0, .7); }
  const bead = new T.SphereGeometry(.026, 10, 8), bm = M("#5b2a16", .35); for (let k = 0; k < 34; k++) { const a = k / 34 * Math.PI * 2; add(bead, bm, 6.42 + Math.cos(a) * .13 + Math.sin(a * 3) * .02, AY + .026, -2.5 + Math.sin(a) * .2); } add(new T.SphereGeometry(.04, 12, 10), M("#c8322a", .4), 6.42, AY + .04, -2.28);
}
// three sticks of incense standing in a brass bowl of ash
const inc = new T.Group(); inc.position.set(6.95, AY, -3.2); S.add(inc); { const m = M("#a87a34", .32, { metalness: .85 }); add(new T.LatheGeometry([[0, .05], [.1, .05], [.12, 0], [.14, .02], [.19, .1], [.185, .2], [.2, .23], [.17, .23], [.16, .18], [0, .18]].map(p => new T.Vector2(...p)), 36), m, 0, 0, 0, inc); cyl(.16, .16, .02, M("#c9c2b4", 1), 0, .19, 0, inc); for (const [x, z, a, b] of [[0, 0, 0, 0], [-.07, .03, .1, .04], [.07, .02, -.1, .05]]) { const h = new T.Group(); h.position.set(x, .18, z); h.rotation.set(b, 0, a); inc.add(h); cyl(.009, .009, .56, M("#8c3a2e", .9), 0, .28, 0, h); } const hb = new T.Mesh(new T.CylinderGeometry(.3, .3, 1.1), new T.MeshBasicMaterial({ visible: false })); hb.position.y = .5; inc.add(hb); } hit(inc, "incense");
const TIP = new T.Vector3(0, .745, 0), emberM = new T.MeshBasicMaterial({ color: "#ff6a2a" }), ember = new T.Group(); emberM.color.multiplyScalar(2); inc.add(ember); for (const [x, y, z] of [[0, .745, 0], [-.126, .735, .053], [.126, .735, .048]]) add(new T.SphereGeometry(.018, 10, 10), emberM, x, y, z, ember).castShadow = false;
const NS = 260, smokeG = new T.BufferGeometry(), sA = new Float32Array(NS); for (let i = 0; i < NS; i++) sA[i] = i / NS; smokeG.setAttribute("position", new T.BufferAttribute(new Float32Array(NS * 3), 3)); smokeG.setAttribute("a", new T.BufferAttribute(sA, 1));
const smokeM = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, px: { value: 800 }, amt: { value: 1 }, tint: { value: new T.Color("#e9dfd0") } },
  vertexShader: `attribute float a; uniform float t, px; varying float k; void main(){ float g = fract(a + t * .085), born = t - g / .085; k = g; float w = g * g;
    vec3 p = vec3(sin(born * 1.1 + g * 5.) * .34 * w + sin(born * 2.7 + g * 13.) * .1 * w, g * 1.75, cos(born * .9 + g * 6.) * .22 * w); p.x += .16 * w;
    vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = (.018 + .26 * w) * projectionMatrix[1][1] * px * .5 / -m.z; }`,
  fragmentShader: `varying float k; uniform float amt; uniform vec3 tint; void main(){ float d = length(gl_PointCoord - .5) * 2.; float o = smoothstep(1., 0., d) * mix(.2, .03, sqrt(k)) * smoothstep(1., .55, k) * smoothstep(0., .015, k) * amt; if (o < .002) discard; gl_FragColor = vec4(tint, o); }` });
const smoke = new T.Points(smokeG, smokeM); smoke.position.copy(TIP); smoke.frustumCulled = false; smoke.raycast = () => {}; inc.add(smoke); let burning = true;
 
let pileS = []; const PILE = new T.Vector3(7.46, 2.16, 2.8);
function setStack(recs) { pileS.forEach(s => S.remove(s)); pileS = recs.slice(0, 14).reverse().map((r, i) => { const s = sleeve(r); s.position.set(PILE.x + (hash(r.id) % 9 - 4) * .014, PILE.y + i * .024, PILE.z + .5); s.rotation.set(-HALF, 0, (hash(r.id) % 11 - 5) * .025); s.scale.setScalar(.8); return hit(s, "stack"); }); wake(true); }
/* ---------- the tape player, and your tapes in a pile beside it ---------- */
const walk = new T.Group(), reels = [], tapeIn = new T.Group(), lid = new T.Group(); walk.position.set(8.44, 2.14, 1.98); walk.rotation.y = -.17; walk.scale.setScalar(.82); S.add(walk); let tapeRun = false, caseS = [], inside = null, sideUp = 0, turning = 0; const labelM = [0, 1].map(() => paper(tex(8, 8, () => {}), .35));
{ const blue = DYE.tape, trim = M("#c9ced6", .35, { metalness: .8 }), ink = M("#17181c", .6), ivory = M("#e8e4d8", .4), glass = new T.MeshPhysicalMaterial({ color: "#fff", transparent: true, opacity: .1, roughness: .05, depthWrite: false });
  rbox(.62, .2, .92, .045, blue, 0, .1, 0, walk); rbox(.63, .03, .12, .012, trim, 0, .19, -.4, walk); rbox(.44, .012, .6, .02, M("#121216", .3), 0, .2, .05, walk);
  tapeIn.position.set(0, .19, .05); walk.add(tapeIn); rbox(.34, .026, .52, .01, M("#26272e", .5), 0, 0, 0, tapeIn);      // the cassette, with a label and reels on both faces
  for (const f of [1, -1]) { const l = plane(.5, .32, labelM[f > 0 ? 0 : 1], 0, f * .0175, 0, 0, 0, tapeIn); l.rotation.set(-HALF * f, 0, -HALF * f); if (f < 0) l.visible = false; tapeIn.userData[f] = [l];
    for (const s of [-1, 1]) { const r = new T.Group(); r.position.set(.012 * f, f * .02, s * .1035); tapeIn.add(r); cyl(.034, .034, .012, ivory, 0, 0, 0, r, 24); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; box(.012, .014, .018, ink, Math.cos(a) * .021, f * .002, Math.sin(a) * .021, r).rotation.y = -a; } if (f < 0) r.visible = false; reels.push(r); tapeIn.userData[f].push(r); } }
  lid.position.set(-.21, .222, .05); walk.add(lid); plane(.42, .58, glass, .21, 0, 0, 0, 0, lid).rotation.x = -HALF; for (const s of [-1, 1]) { box(.42, .008, .014, trim, .21, 0, s * .29, lid); box(.014, .008, .59, trim, .21 + s * .21, 0, 0, lid); }
  [0, 1, 2].forEach(i => rbox(.05, .09, .13, .012, ivory, .33, .11, -.3 + i * .16, walk)); rbox(.05, .09, .13, .012, M("#e0301e", .4), .33, .11, .18, walk); cyl(.06, .06, .03, trim, -.31, .1, -.28, walk, 28).rotation.z = HALF; cyl(.028, .028, .05, M("#c9a24a", .3, { metalness: .9 }), -.18, .1, -.47, walk).rotation.x = HALF; hit(walk, "tape"); }
const labelFor = (t, side) => tex(512, 330, (c, w, h) => { c.fillStyle = "#f6efdc"; c.fillRect(0, 0, w, h); c.fillStyle = t.color; c.fillRect(0, h * .72, w, h * .16); c.fillStyle = "rgba(27,26,24,.25)"; c.fillRect(0, h * .72, w, 4); c.fillRect(0, h * .88, w, 4); c.fillStyle = "#1b1a18"; c.textAlign = "center"; let z = 60; do c.font = `${z -= 2}px Marker`; while (c.measureText(t.name).width > w - 50 && z > 24); c.fillText(t.name, w / 2, 76, w - 40); c.fillStyle = "#17181c"; c.beginPath(); c.roundRect(90, 116, w - 180, 96, 48); c.fill(); c.font = "44px Anton"; c.fillStyle = "#e0301e"; c.fillText(side ? "B" : "A", 46, 180); });
function showSide(side) { sideUp = side; [side, 1 - side].forEach((s, i) => { const m = labelM[i], old = m.map; m.map = m.emissiveMap = labelFor(inside, s); m.needsUpdate = true; old?.dispose(); }); wake(true); }
// The end of a side: the lid opens, the tape lifts out, turns over and drops back in.
async function tapeSide(side, clunk = () => {}) {
  if (!inside || side === sideUp) return; const me = ++turning, back = tapeIn.userData[-1]; sideUp = side; if (calm || view != "play" && view != "room") { settleTape(); return showSide(side); }
  clunk(); await tween(.32, k => { lid.rotation.z = k * 1.9; }); if (me !== turning) return; back.forEach(o => o.visible = true);
  await tween(1.25, k => { const up = Math.sin(Math.PI * Math.min(1, k)) ** .7; tapeIn.position.y = .19 + up * .5; tapeIn.rotation.z = -Math.PI * Math.max(0, Math.min(1, (k - .18) / .64)); }); if (me !== turning) return;
  settleTape(true); showSide(side); clunk(); await tween(.26, k => { lid.rotation.z = 1.9 * (1 - k); }); if (me === turning) turning = 0;
}
function settleTape(open) { tapeIn.position.y = .19; tapeIn.rotation.z = 0; tapeIn.userData[-1].forEach(o => o.visible = false); if (!open) { lid.rotation.z = 0; turning = 0; } }
const caseM = new T.MeshPhysicalMaterial({ color: "#dfe6ee", transparent: true, opacity: .45, roughness: .08 });
function setTapes(all, now) {            // the one you're working on is in the player; the rest wait in their cases
  tapeIn.visible = !!now; const same = now && inside && now.id === inside.id && now.name === inside.name && now.color === inside.color, swapped = now?.id !== inside?.id; inside = now ? { id: now.id, name: now.name, color: now.color } : null; if (now && !same) { if (swapped) settleTape(); showSide(swapped ? 0 : sideUp); }
  caseS.forEach(g => { S.remove(g); g.traverse(o => { o.geometry?.dispose(); if (o.userData.own) { const i = glow.findIndex(e => e[0] === o.material); if (i >= 0) glow.splice(i, 1); o.material.map.dispose(); o.material.dispose(); } }); });
  caseS = all.filter(t => t !== now).slice(-6).map((t, i) => { const g = new T.Group(); g.position.set(8.44 + (hash(t.id) % 5 - 2) * .012, 2.175 + i * .073, 2.8); g.rotation.y = -.12 + (hash(t.id) % 7 - 3) * .05; g.scale.setScalar(.86); S.add(g); rbox(.56, .08, .36, .01, caseM, 0, 0, 0, g); box(.52, .062, .33, M(t.color, .7), 0, 0, 0, g);
    const m = paper(tex(500, 58, (c, w, h) => { c.fillStyle = t.color; c.fillRect(0, 0, w, h); c.fillStyle = "#1b1a18"; c.font = "42px Marker"; c.fillText(t.name, 14, 44, w - 28); }), .3); plane(.5, .058, m, 0, 0, .183, 0, 0, g).userData.own = true; return hit(g, "tape"); });
  light(mood); wake(true);
}
const tapeOn = v => { if (tapeRun !== v) { tapeRun = v; wake(); } };

// light switch by the counter
const sw = new T.Group(); sw.position.set(6.2, 3.12, -7.4); S.add(sw); rbox(.34, .5, .05, .03, M("#efe6d0", .5), 0, 0, 0, sw); const toggleM = box(.09, .2, .1, M("#fffaf0", .4), 0, .05, .05, sw); { const hb = new T.Mesh(new T.PlaneGeometry(.9, .9), new T.MeshBasicMaterial({ visible: false })); hb.position.z = .12; sw.add(hb); } hit(sw, "switch");
plane(.7, .2, tag("lights", "#ff9ac0"), 6.2, 2.72, -7.39, 0, .04);

/* ---------- records ---------- */
const grooves = canvasOf(1024, 1024, g => { g.fillStyle = "#0c0c0d"; g.fillRect(0, 0, 1024, 1024); for (let r = 170; r < 500; r += 2) { g.strokeStyle = `rgba(255,255,255,${.02 + R() * .06})`; g.beginPath(); g.arc(512, 512, r, 0, 7); g.stroke(); } const c = g.createConicGradient(.5, 512, 512); for (let i = 0; i <= 16; i++) c.addColorStop(i / 16, `rgba(255,250,240,${i % 8 == 2 ? .3 : i % 8 == 3 ? .1 : 0})`); g.fillStyle = c; g.beginPath(); g.arc(512, 512, 498, 0, 7); g.arc(512, 512, 170, 0, 7, true); g.fill(); });
const discG = new T.CylinderGeometry(.485, .485, .012, 96), rimM = M("#0b0b0c", .35), OUT = .455, IN = .2;
function face(r, side) {
  const tracks = r.sides?.[side] || [], total = tracks.reduce((a, t) => a + (t.seconds || 200), 0);
  return M("#fff", .28, { map: tex(1024, 1024, g => { g.drawImage(grooves, 0, 0); let at = 0; for (const t of tracks.slice(0, -1)) { at += (t.seconds || 200) / total; g.strokeStyle = "rgba(150,150,155,.5)"; g.lineWidth = 4; g.beginPath(); g.arc(512, 512, lerp(OUT, IN, at) / .485 * 512, 0, 7); g.stroke(); }
    const [a, b, c] = PAL[hash(r.id) % 12]; g.fillStyle = a; g.beginPath(); g.arc(512, 512, 165, 0, 7); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(512, 512, 165, Math.PI, 0); g.fill(); g.textAlign = "center"; const ink = f => { const n = parseInt(f.slice(1).padEnd(6, "0"), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .6 + (n & 255) * .1 > 130 ? "#17150f" : "#fff6dc"; };
    g.fillStyle = ink(b); g.font = "38px Bowl"; g.fillText(r.artist || "", 512, 450, 250); g.fillStyle = ink(a); g.font = "28px Elite"; g.fillText(r.title, 512, 570, 270); g.fillText("Side " + (side ? "B" : "A"), 512, 614); g.fillStyle = "#050505"; g.beginPath(); g.arc(512, 512, 11, 0, 7); g.fill(); }) });
}
const disc = r => { const o = new T.Mesh(discG, [rimM, face(r, 0), face(r, 1)]); o.castShadow = true; return hit(o, "disc"); };
const dropDisc = o => { if (!o) return; o.removeFromParent(); for (const m of o.material.slice(1)) { m.map.dispose(); m.dispose(); } };

/* ---------- lights ---------- */
const hemi = new T.HemisphereLight("#fff", "#4a3424", 1); S.add(hemi); const bulbM = new T.MeshBasicMaterial(), shade = M("#2d5a4c", .4, { side: T.DoubleSide, metalness: .3 });
const spots = [[-3.4, .6, 1], [2.6, .6, 1], [4.8, 2.7, 1], [-1.2, -3.9, 0]].map(([x, z, sh]) => { const y = 4.7; if (sh) { cyl(.012, .012, 1.6, M("#111"), x, y + 1, z); add(new T.CylinderGeometry(.1, .52, .36, 40, 1, true), shade, x, y + .12, z).castShadow = false; add(new T.SphereGeometry(.13, 20, 20), bulbM, x, y - .02, z).castShadow = false; } const l = new T.SpotLight("#fff", 1, 16, 1.15, .7, 1.7); l.position.set(x, y - .12, z); l.target.position.set(sh ? x : -1.2, 0, sh ? z + .01 : -6.4); if (sh) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -.0004; l.shadow.normalBias = .02; l.shadow.radius = 5; } S.add(l, l.target); return l; });
const point = (x, y, z, d) => { const l = new T.PointLight("#fff", 1, d); l.position.set(x, y, z); S.add(l); return l; };
const stair = point(-7.5, 5.4, -3.6, 9), black = point(0, 5, 3, 16), teal = point(-7, 3, 4, 10), lavaL = point(8.35, 2.95, 1.5, 5), den = point(COUCH - 2.6, 3.1, BACKZ - 2.1, 12), warm = new T.SpotLight("#fff", 1, 8, 1.5, .45, 2), front = new T.DirectionalLight("#fff", .5); front.position.set(-2, 5, 9); S.add(front); warm.position.set(3.6, 4.6, -5.6); warm.target.position.set(3.6, 3.6, -5.85); S.add(warm, warm.target);      // shaded, so it warms the back wall without catching the underside of the duct
const keyL = new T.SpotLight("#fff2dc", 0, 9, .6, .8, 1.6); S.add(keyL, keyL.target);   // follows the record in your hands
// How far the string droops at t. The stretch over the window is pinned up in three short loops, so it stays clear of the glass.
const droop = (t, row) => { const a = t * .52, k = Math.floor(a / Math.PI); return row && k == 4 ? Math.abs(Math.sin(a * 3)) * .06 : Math.abs(Math.sin(a)) * .42; };
const bulbsG = new T.SphereGeometry(.055, 12, 12), strings = [0, 1, 2, 3].map(() => new T.MeshBasicMaterial()); for (let row = 0; row < 2; row++) for (let i = 0; i < 30; i++) add(bulbsG, strings[i % 4], -8.7 + i * .6, 5.2 - droop(i, row) - (row ? 0 : .35), row ? -7.3 : -2.95).castShadow = false;
{ // the wire they hang from: it swags between hooks, with a socket above each bulb
  const wire = M("#1d3322", .7), sock = new T.CylinderGeometry(.024, .03, .06, 10), swag = (t, row) => 5.3 - droop(t, row);
  for (const row of [0, 1]) {
    const z = row ? -7.3 : -2.95, drop = row ? 0 : .35, pts = []; for (let t = -.5; t <= 29.5; t += .1) pts.push(new T.Vector3(-8.7 + t * .6, swag(t, row) - drop, z));
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 420, .013, 5), wire, 0, 0, 0).castShadow = false;
    for (let i = 0; i < 30; i++) add(sock, wire, -8.7 + i * .6, swag(i, row) - drop - .035, z).castShadow = false;
    if (row) for (const k of [13, 14]) cyl(.016, .016, .2, metal, -8.7 + k * Math.PI / 1.56 * .6, 5.3, -7.4, S, 8).rotation.x = HALF;
    for (let k = 0; k * Math.PI / .52 < 29.5; k++) { const x = -8.7 + k * Math.PI / .52 * .6; if (row) cyl(.016, .016, .2, metal, x, 5.3, -7.4, S, 8).rotation.x = HALF; else cyl(.01, .01, .24, metal, x, 5.06, z, S, 8); }
  }
}
const DAY = { hemi: "#ffd8b0", hi: .62, env: .2, key: "#ffcf94", ki: 50, stair: ["#ffe9c4", 13], black: 0, teal: 0, lava: "#ff5a2a", warm: ["#ff9a5a", 7], front: ["#fff0dc", .55], exp: 1, bloom: .22, str: ["#ffb347", "#ff6a4a", "#6fd06a", "#6fb0ff"] };
const NIGHT = { hemi: "#7b6cff", hi: .36, env: .11, key: "#b46bff", ki: 50, stair: ["#ff8a4a", 13], black: 46, teal: 20, lava: "#7dff70", warm: ["#ff3d9a", 14], front: ["#a58cff", .5], exp: 1.12, bloom: .5, str: ["#ff3d9a", "#23e0c4", "#b06bff", "#d6ff3a"] };
const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t); let mood = 0;
function light(n) {
  mood = n; const g = k => lerp(DAY[k], NIGHT[k], n), c = k => mix(DAY[k], NIGHT[k], n), p = (l, k) => { l.color = mix(DAY[k][0], NIGHT[k][0], n); l.intensity = lerp(DAY[k][1], NIGHT[k][1], n); };
  den.color.set("#ffb468"); den.intensity = lerp(17, 13, n); hemi.color = c("hemi"); hemi.intensity = g("hi"); S.environmentIntensity = g("env"); spots.forEach((l, i) => { l.color = c("key"); l.intensity = g("ki") * (i == 3 ? .7 : 1); }); p(stair, "stair"); p(warm, "warm"); p(front, "front"); black.color.set("#5a2bff"); black.intensity = g("black"); teal.color.set("#1fe0c0"); teal.intensity = g("teal"); { const l = lavaPick ? new T.Color(lavaPick) : c("lava"); lavaL.color = l; lavaL.intensity = 1.7; lavaM.color = l.clone(); lavaM.emissive = l.clone(); blobM.color = l.clone().lerp(new T.Color("#fff4dc"), .62); }
  bulbM.color = c("key").multiplyScalar(2.4); strings.forEach((m, i) => m.color = mix(DAY.str[i], NIGHT.str[i], n).multiplyScalar(1.8)); for (const [m, a, b] of glow) m.emissiveIntensity = lerp(a, b, n); ren.toneMappingExposure = g("exp"); bloom.strength = g("bloom"); smokeM.uniforms.tint.value = mix("#d9cdbb", "#a58fd8", n); toggleM.position.y = n > .5 ? -.05 : .05; wake();
}

/* ---------- camera ---------- */
const cam = new T.PerspectiveCamera(50, 1, .05, 60), CAM = { p: new T.Vector3(), t: new T.Vector3(), f: 58 }, mouse = { x: 0, y: 0 }, sway = { x: 0, y: 0 };
function shot(v) {
  const s = digging?.slot || slots.get("clerk"), z = s ? s.z + s.dz : 0;
  if (v == "dig") return [[s.x + .05, s.y + 2.3, z + 2.95], [s.x, s.y + .5, z], 42];
  if (v == "pull") return [[s.x + .22, s.y + 2, z + 3.3], [s.x + .19, s.y + 1.18, z + .4], 42];
  if (v == "play") return [[7.02, 5.75, 5.0], [7.3, 2.6, .74], 48];
  if (v == "tape") return [[8.0, 4.3, 4.5], [8.2, 2.15, 2.2], 34];
  if (v == "paint") return FACING[facing];
  if (v == "machine") return [[1.35, 3.05, 5.75], [.7, 2.68, BACKZ - 1], 51];
  if (v == "door") return [[4.4, 3.0, BACKZ - 1.15], [4.4, 2.7, BACKZ + 5], 52];      // nose to the beads, going in
  if (v == "out") return [[4.4, 3.0, BACKZ - .8], [2.2, 2.3, -3], 58];      // just through them, coming back
  if (v == "back") return [[-.5, 3.3, 2.9], [-.5, 2.4, BACKZ], 57];
  if (v == "sit") return [[COUCH, 2.4, BACKZ - 1.35], [1.3, .5, -3], 62];
  if (v == "zine") return [[-5.4, 2.35, 2.5], [-6.04, 1.86, -1.7], 47];
  if (v == "window") return [[7.3, 4.36, -5.0], [7.35, 4.33, -7.44], 40];
  return [[-.7, 4.5, 9.9], [1.05, 2.0, -3], 55];
}
let view = "room", moving = 0, going = 0, facing = "player";
const FACING = { player: [[8.0, 4.7, 5.0], [7.95, 2.35, 1.3], 36], tv: [[7.6, 4.0, 4.4], [8.75, 3.05, -1.0], 42], tape: [[8.55, 3.75, 4.2], [8.8, 2.2, 1.95], 30], rug: [[1.6, 5.4, 9.6], [1.9, 0, 2.4], 50], machine: [[1.35, 3.05, 5.5], [.55, 2.66, BACKZ - 1], 53], couch: [[COUCH + .4, 3.3, 5.6], [COUCH - 1.35, 1.35, BACKZ - 1], 46] };   // the color menu's views, each leaving room for the menu on the right
for (const k in DYE) { const m = DYE[k]; m.userData = { color: m.color.clone(), metalness: m.metalness }; }
const shades = color => { const l = new T.Color(color).getHSL({}, T.SRGBColorSpace), hsl = (h, s, v) => "#" + new T.Color().setHSL((h + 1) % 1, s, v, T.SRGBColorSpace).getHexString(T.SRGBColorSpace), s = Math.min(.6, l.s); return l.l > .55 ? [color, hsl(l.h - .04, s, l.l * .5), hsl(l.h - .02, l.s * .75, l.l * .76)] : [color, hsl(l.h + .06, s, Math.min(.82, l.l + .38)), hsl(l.h, l.s * .8, l.l > .18 ? l.l * .5 : l.l + .1)]; };   // a color, and two more that go with it
function paint(what, color) {
  if (what == "machine") enamel(color ?? ENAMEL); else
  if (what == "rug" || what == "couch") { const rug = what == "rug", was = seed; (rug ? drawRug : drawPlaid)(color ? shades(color) : rug ? RUG : PLAID)((rug ? rugC : plaidC).getContext("2d"), rug ? 1140 : 256, rug ? 420 : 256); seed = was; (rug ? rugT : plaidT).needsUpdate = true; }
  else { const m = DYE[what]; if (color) m.color.set(color); else m.color.copy(m.userData.color); m.metalness = color ? .1 : m.userData.metalness; } wake();
}
function goto(v, dur = 1.1) { view = v; const me = ++going, [p, t, f] = shot(v), a = CAM.p.clone(), b = CAM.t.clone(), g = CAM.f, P2 = new T.Vector3(...p), T2 = new T.Vector3(...t); const far = a.distanceTo(P2), A = b.clone().sub(a), B = T2.clone().sub(P2), ya = Math.atan2(A.x, A.z), turn = Math.atan2(Math.sin(Math.atan2(B.x, B.z) - ya), Math.cos(Math.atan2(B.x, B.z) - ya)), la = Math.hypot(A.x, A.z), lb = Math.hypot(B.x, B.z), about = Math.abs(turn) > 1.6; if (about) dur *= 1.6; moving++; return tween(dur * Math.min(1, .45 + far / 9), k => { if (me !== going) return; CAM.p.lerpVectors(a, P2, k); CAM.p.y += Math.sin(k * Math.PI) * Math.min(.5, far * .05); if (about && k < 1) { const y = ya + turn * k, l = lerp(la, lb, k); CAM.t.set(CAM.p.x + Math.sin(y) * l, CAM.p.y + lerp(A.y, B.y, k), CAM.p.z + Math.cos(y) * l); } else CAM.t.lerpVectors(b, T2, k); CAM.f = lerp(g, f, k); }).then(() => { moving--; }); }

/* ---------- animation ---------- */
const tweens = new Set(), ease = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const tween = (dur, fn, e = ease) => new Promise(done => { tweens.add({ t: 0, dur: calm ? .01 : dur, fn, e, done }); wake(); });
const settle = () => { for (const t of [...tweens]) { tweens.delete(t); t.fn(1); t.done(); } };
const fly = (o, pos, quat, scale, dur, arc = .4) => { const p = o.position.clone(), q = o.quaternion.clone(), s = o.scale.x; return tween(dur, k => { o.position.lerpVectors(p, pos, k); o.position.y += Math.sin(k * Math.PI) * arc; o.quaternion.slerpQuaternions(q, quat, k); o.scale.setScalar(lerp(s, scale, k)); }); };
const Q = (x, y, z) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));

/* ---------- digging ---------- */
let digging = null;   // {slot, recs, at, meshes: Map(rec -> mesh), tabs: Map(index -> tab)}
const tabM = new Map(), TABC = ["#f4efe0", "#ffe04a", "#ff9ac0", "#8fe0a0"];
function tab(name, n) { const key = name + n % 3; if (!tabM.has(key)) { const c = TABC[hash(name) % 4], x = [16, 140, 264][n % 3]; tabM.set(key, M("#fff", .6, { side: T.DoubleSide, alphaTest: .5, map: tex(512, 600, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 62, w, h); g.beginPath(); g.roundRect(x, 0, 232, 100, 14); g.fill(); g.fillStyle = "#17150f"; g.textAlign = "center"; let z = 46; do g.font = `${z -= 2}px Marker`; while (g.measureText(name).width > 212 && z > 24); g.fillText(name, x + 116, 47, 212); }) })); } const o = new T.Mesh(tabG, tabM.get(key)); o.castShadow = o.receiveShadow = true; return o; }
const tabG = new T.PlaneGeometry(1.03, 1.2); tabG.translate(0, .6, 0);
const FLAT = 6, TOPPLE = 1.06;      // how many flipped records stay in view, and how far they lean
function pose(r, o, jitter) {   // where record number r (0 = the one you're looking at) belongs
  const s = digging.slot, z = s.z + s.dz;
  if (r < 0) {                  // flipped ones lie against each other, with the front one resting on the rim of the bin or crate
    const ahead = Math.min(FLAT, digging.at) + r, y = s.y + s.base, rest = s.z + s.rim[0] - .02 - (s.rim[1] + .03 - y) * Math.tan(TOPPLE); o.set(s.x + jitter, y, rest - ahead * .045, TOPPLE);
  }
  else o.set(s.x + jitter * (r ? 1 : 0), s.y + (r ? 0 : .3) , z + .30 - r * .088 - (r ? .02 : 0), r ? -.2 : -.17);
}
const P4 = new T.Vector4();
function layDig(jump) {
  if (!digging) return; const { recs, at, meshes, tabs } = digging;
  for (const [r, m] of meshes) { const k = recs.indexOf(r) - at; if (k < -FLAT || k > digging.slot.stand) { S.remove(m); meshes.delete(r); } }
  for (let i = Math.max(0, at - FLAT); i <= Math.min(recs.length - 1, at + digging.slot.stand); i++) {
    let m = meshes.get(recs[i]); if (!m) { m = sleeve(recs[i]); m.userData.jit = (hash(recs[i].id) % 9 - 4) * .006; meshes.set(recs[i], m); m.userData.fresh = true; }
    m.userData.hit = { type: "record", id: i }; pose(i - at, P4, m.userData.jit); m.userData.to = P4.clone(); if (jump || m.userData.fresh) { m.position.set(P4.x, P4.y, P4.z); m.rotation.x = P4.w; m.userData.fresh = false; }
  }
  for (const [i, o] of tabs) if (i <= at || i > at + digging.slot.stand || !digging.marks.includes(i)) { S.remove(o); tabs.delete(i); }
  digging.marks.forEach((i, n) => { if (i <= at || i > at + digging.slot.stand) return; let o = tabs.get(i); const fresh = !o; if (!o) { o = tab(recs[i].artist, n); tabs.set(i, o); S.add(o); } o.userData.hit = { type: "tab", id: i }; pose(i - at - .5, P4, 0); P4.y = digging.slot.y; P4.w = -.2; o.userData.to = P4.clone(); if (jump || fresh) { o.position.set(P4.x, P4.y, P4.z); o.rotation.x = P4.w; } });
  wake(true);
}
const marksOf = recs => recs.map((r, i) => i).filter(i => recs[i].artist && recs[i].artist !== recs[i - 1]?.artist && recs[i].artist === recs[i + 1]?.artist);
function openDig(slotId, recs, at) { closeDig(); const slot = slots.get(slotId) || slots.get("clerk"); digging = { slot, recs, at, meshes: new Map(), tabs: new Map(), marks: marksOf(recs) }; showFill(slot, false); layDig(true); }
function closeDig() { if (!digging) return; for (const m of [...digging.meshes.values(), ...digging.tabs.values()]) S.remove(m); showFill(slots.get(digging.slot.id) || digging.slot, true); digging = null; wake(true); }
function moveDig(at, recs) { if (!digging) return; digging.at = at; if (recs) { digging.recs = recs; digging.marks = marksOf(recs); } layDig(); }

/* ---------- a record in your hands, and on the turntable ---------- */
let held = null, plate = null, onPlate = null, side = 0, spin = 0, spinTo = 0, armTo = REST, armUp = 1;
const holdPose = () => { const s = digging?.slot || slots.get("clerk"); return new T.Vector3(s.x - .64, s.y + .94, s.z + s.dz + 1.1); }, HOLDQ = Q(-.2, .2, -.05), LEAN = new T.Vector3(6.6, 2.225, -.3), LEANQ = Q(-.22, .12, 0);
const makeHeld = r => { const g = new T.Group(); S.add(g); const s = sleeve(r, g), d = disc(r); d.rotation.set(HALF, 0, 0); d.position.set(0, .5, 0); g.add(d); hit(s, "held"); return { rec: r, g, s, d }; };
function light4held(p) { keyL.position.set(p.x, p.y + 2.1, p.z + 2.1); keyL.target.position.copy(p); keyL.target.position.y += .5; keyL.target.updateMatrixWorld(); }
async function hold(r) {
  settle(); if (held) letGo(false); const h = held = makeHeld(r), m = digging?.meshes.get(r), to = holdPose();
  if (m) { h.g.position.copy(m.position); h.g.quaternion.copy(m.quaternion); m.visible = false; h.from = m; } else { h.g.position.copy(to).y -= 1.4; h.g.quaternion.copy(HOLDQ); }
  light4held(to); tween(.5, k => keyL.intensity = 4 * k); goto("pull", .9); await fly(h.g, to, HOLDQ, 1, .6, .25);
}
function reveal(r) { if (!held || held.rec.id !== r.id) return; const h = held; h.rec = r; dropDisc(h.d); h.d = disc(r); h.d.rotation.x = HALF; h.d.position.set(0, .5, 0); h.g.add(h.d); return tween(.55, k => { h.d.position.x = .74 * k; h.d.rotation.z = -k * .9; h.d.rotation.set(HALF, k * 1.2, 0); }); }
function letGo(animate = true) {
  const h = held; if (!h) return; held = null; const done = () => { dropDisc(h.d); S.remove(h.g); if (h.from) h.from.visible = true; wake(true); };
  if (!animate) { keyL.intensity = 0; return done(); }
  const x = h.d.position.x; tween(.4, k => keyL.intensity = 4 * (1 - k)); return tween(.25, k => h.d.position.x = x * (1 - k)).then(() => { const to = h.from ? h.from.position.clone() : h.g.position.clone().add(new T.Vector3(0, -1.6, 0)); return fly(h.g, to, h.from ? h.from.quaternion.clone() : HOLDQ, 1, .45, .1); }).then(done);
}
let job = 0;
async function playRecord(r, onSide = 0, stay = false) {       // sleeve and disc travel to the counter on their own
  settle(); const me = ++job; let h = held; held = null;
  if (h && h.rec.id !== r.id) { dropDisc(h.d); S.remove(h.g); if (h.from) h.from.visible = true; h = null; }
  if (!h) { h = makeHeld(r); h.g.position.copy(PILE).add(new T.Vector3(-.2, .35, .5)); h.g.quaternion.copy(Q(-HALF, 0, 0)); h.g.scale.setScalar(.8); } else if (h.from) h.from.visible = true;
  const oldD = plate, oldS = onPlate; plate = h.d; onPlate = h; side = onSide; armTo = REST; armUp = 1; spinTo = 0; tween(.4, k => keyL.intensity = Math.min(keyL.intensity, 4 * (1 - k)));
  if (oldD) { const p = oldD.position.y; tween(.35, k => { oldD.position.y = p + k * 1.4; oldD.scale.setScalar(1 - k * .999); }).then(() => dropDisc(oldD)); tween(.35, k => oldS.g.scale.setScalar(.96 * (1 - k) + .001)).then(() => S.remove(oldS.g)); }
  if (!stay) goto("play", 1.35); const d = h.d, x0 = d.position.x; await tween(.35, k => d.position.x = lerp(x0, 1.12, k)); if (me !== job) return false;
  platter.updateMatrixWorld(true); platter.attach(d); const s1 = fly(h.g, LEAN, LEANQ, .96, .85, .5); await fly(d, new T.Vector3(0, .384, 0), Q(onSide ? Math.PI : 0, .5, 0), 1, 1.0, .9); await s1; if (me !== job) return false;
  hit(h.s, "player"); wake(true); return true;
}
async function flipTo(n) { if (!plate || side === n) return; side = n; armUp = 1; armTo = REST; const d = plate, y = d.position.y, a = d.rotation.x, me = job; await tween(.3, () => {}); await tween(.8, k => { d.position.y = y + Math.sin(k * Math.PI) * .75; d.rotation.x = lerp(a, a + Math.PI, k); }); if (me === job) { d.rotation.x = n ? Math.PI : 0; d.position.y = .384; } }
const needle = frac => { armTo = frac === null ? REST : armAt(lerp(OUT, IN, Math.min(1, Math.max(0, frac)))); armUp = frac === null ? 1 : 0; wake(); };
const spinning = v => { spinTo = v ? 3.49 : 0; led.material.color.set(v ? "#ff4a2a" : "#3a0f08"); wake(); };
// The glass itself shows the record's cover, for whenever the video isn't on it: while you walk about, and while the video floats.
let onAir = null;
function air(cover) {
  if (cover === onAir) return; onAir = cover; const g = tvArt.getContext("2d"), lines = () => { g.fillStyle = "rgba(5,8,24,.22)"; g.fillRect(0, 0, 400, 300); g.fillStyle = "rgba(0,0,0,.25)"; for (let y = 0; y < 300; y += 4) g.fillRect(0, y, 400, 1.5); dark.map.needsUpdate = true; wake(); };
  const sky = g.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, "#3b2a78"); sky.addColorStop(1, "#c2476e"); g.fillStyle = sky; g.fillRect(0, 0, 400, 300); lines(); if (!cover) return;
  const i = new Image(); i.onload = () => { if (cover !== onAir) return; const w = i.naturalWidth, h = i.naturalHeight, k = Math.max(400 / w, 300 / h); g.drawImage(i, 200 - w * k / 2, 150 - h * k / 2, w * k, h * k); lines(); }; i.src = art(cover);
}
const tvOn = (v, cover = "") => { if (v) air(cover); screen.material = v ? dark : idle; tvL.intensity = v ? 1.2 : .6; wake(); };
function takeOff() { needle(null); spinning(false); if (!plate) return; job++; const d = plate, o = onPlate; plate = onPlate = null; const p = d.position.y; tween(.4, k => { d.position.y = p + k * 1.4; d.scale.setScalar(1.001 - k); o.g.scale.setScalar(.96 * (1.001 - k)); }).then(() => { dropDisc(d); S.remove(o.g); }); }

/* ---------- drawing ---------- */
const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), comp = new EffectComposer(ren, rt), ao = new GTAOPass(S, cam, 4, 4), bloom = new UnrealBloomPass(new T.Vector2(4, 4), .22, .6, .92);
ao.updateGtaoMaterial({ radius: .45, distanceExponent: 1.4, thickness: 1, scale: 1.25, samples: 16 }); comp.addPass(new RenderPass(S, cam)); comp.addPass(ao); comp.addPass(bloom); comp.addPass(new OutputPass());
let dpr = Math.min(devicePixelRatio, 1.75), awake = 0, shadows = true, last = 0, running = false, slow = 0, frames = 0; if (low) { ao.enabled = false; dpr = 1; }
function wake(sh) { awake = Math.max(awake, performance.now() + 500); if (sh) shadows = true; if (!running && open) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function size() { const w = innerWidth, h = innerHeight; ren.setPixelRatio(dpr); ren.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); cam.aspect = w / h; wake(true); } addEventListener("resize", size);
const q0 = new T.Vector3();
let tvOnly = false;      // true: the video stays on the TV wherever you are
function corners() { let seen = true; const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => { q0.set(a * SW / 2, b * SH / 2, 0); screen.localToWorld(q0).project(cam); if (q0.z > 1) seen = false; return [(q0.x + 1) / 2 * innerWidth, (1 - q0.y) / 2 * innerHeight]; }); return seen ? c : null; }
// The video is a web page laid over the drawing, and the two never move in perfect step. So when it's on the TV, leaning bends
// the view around the TV's glass: the shop still shifts in front and behind, but the glass stays exactly where it is.
let lean = .35, pin = 0, pinned = null; const leanV = new T.Vector3(), glassN = new T.Vector3(), glassP = new T.Vector3(), turnQ = new T.Quaternion(), bend = new T.Matrix4();
function aim(amt, dt) {
  const want = 1.6, half = Math.tan(CAM.f * Math.PI / 360), was = pin + lean; cam.fov = Math.min(100, Math.atan(half * Math.max(1, want / cam.aspect)) * 360 / Math.PI); cam.position.copy(CAM.p); cam.lookAt(CAM.t); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const c = tvOnly || view == "play" ? corners() : null, inSight = c && Math.max(...c.map(p => p[0])) > 0 && Math.min(...c.map(p => p[0])) < innerWidth && Math.max(...c.map(p => p[1])) > 0 && Math.min(...c.map(p => p[1])) < innerHeight, to = view == "play" || inSight ? 1 : 0;
  lean += (amt - lean) * (1 - Math.exp(-dt * 7)); if (Math.abs(amt - lean) < .0005) lean = amt; pin += Math.max(-dt * 2.5, Math.min(dt * 2.5, to - pin));
  const x = sway.x * lean, y = -sway.y * lean * .5; cam.position.x += x * (1 - pin); cam.position.y += y * (1 - pin); cam.lookAt(CAM.t); cam.position.set(CAM.p.x + x, CAM.p.y + y, CAM.p.z);
  if (pin) { turnQ.copy(cam.quaternion).invert(); leanV.set(x, y, 0).applyQuaternion(turnQ); screen.getWorldPosition(glassP).sub(cam.position).applyQuaternion(turnQ); screen.getWorldDirection(glassN).applyQuaternion(turnQ); const d = glassN.dot(glassP), k = d < -1 ? pin / d : 0, n = glassN, v = leanV;
    bend.set(1 + v.x * n.x * k, v.x * n.y * k, v.x * n.z * k, 0, v.y * n.x * k, 1 + v.y * n.y * k, v.y * n.z * k, 0, v.z * n.x * k, v.z * n.y * k, 1 + v.z * n.z * k, 0, 0, 0, 0, 1); cam.projectionMatrix.multiply(bend); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  cam.updateMatrixWorld(); pinned = !moving && pin == to ? c : null; return pin + lean != was;
}
// Opening up: the graphics card has to prepare a program for every kind of surface. Asked for one by one while drawing, each
// one holds up the whole window; asked for all at once, they're made side by side and the page stays awake. Then one real frame.
let open = false;
async function unlock() {
  const wait = (p, ms) => Promise.race([p, new Promise(q => setTimeout(q, ms))]), was = ren.getRenderTarget();
  try { ren.setRenderTarget(comp.readBuffer); const made = ren.compileAsync(S, cam); ren.setRenderTarget(was); await wait(made, 30000); } catch (e) { console.warn(e); ren.setRenderTarget(was); }
  open = true; wake(true); await wait(new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))), 1500);
}
let resting = false;      // true while something covers the whole room
const inShop = () => view == "room" || view == "sit";      // looking out over the whole shop
const ambient = () => !resting && (view == "window" || !calm && (inShop() || view == "play" || view == "zine") || raining && inShop() || burning && (inShop() || view == "play"));
function frame(now) {
  const idling = now >= awake && !tweens.size; if (idling && ambient() && now - last < 40) return requestAnimationFrame(frame);   // smoke, rain, lava, the clock and the cat alone don't need 60 frames a second
  const raw = (now - last) / 1000, dt = Math.min(.25, Math.max(.001, raw)); last = now; let live = false;
  if (!idling && raw < 1 && document.visibilityState == "visible") { frames++; slow = slow * .95 + raw * .05; if (frames > 50 && slow > .034) { frames = 0; slow = 0; if (dpr > 1) { dpr = Math.max(1, dpr - .5); size(); } else if (ao.enabled) ao.enabled = false; } }
  for (const t of [...tweens]) { t.t += dt; const k = Math.min(1, t.t / t.dur); t.fn(t.e(k)); if (k >= 1) { tweens.delete(t); t.done(); } live = shadows = true; }
  if (digging) { const f = 1 - Math.exp(-dt * (calm ? 200 : 17)); for (const m of [...digging.meshes.values(), ...digging.tabs.values()]) { const to = m.userData.to, up = m.userData.hit.id === hover && m.userData.hit.id > digging.at ? .1 : 0, dy = to.y + up - m.position.y, dz = to.z - m.position.z, da = to.w - m.rotation.x; if (Math.abs(dy) + Math.abs(dz) + Math.abs(da) > .0008) { m.position.y += dy * f; m.position.z += dz * f; m.position.x += (to.x - m.position.x) * f; m.rotation.x += da * f; live = shadows = true; } } }
  if (tapeRun && !turning && !calm && (inShop() || view == "play")) { for (const r of reels) r.rotation.y += dt * 2.1; if (view == "play") live = true; }
  spin += (spinTo - spin) * (1 - Math.exp(-dt * 2.5)); if (spin > .01) { platter.rotation.y -= spin * dt; if (view == "play") live = true; }
  const af = 1 - Math.exp(-dt * 3.2), da = armTo - arm.rotation.y, near = Math.abs(da) < .04, lift = armUp || !near ? -.06 : .002; if (Math.abs(da) > .0004) { arm.rotation.y += da * af; live = true; } if (Math.abs(lift - arm.rotation.x) > .0004) { arm.rotation.x += (lift - arm.rotation.x) * (1 - Math.exp(-dt * 7)); live = true; }
  tellTime(now); if ((view == "back" || view == "door") && sway2(dt)) live = true; if (tumble(dt) || turnPrize(now, dt)) live = true; if (reverb && (inShop() || view == "play" || view == "zine")) reverb.update(cam, mouse, Math.min(.1, dt));
  // the lava drifts whether or not a record is on, and each blob shrinks a little to fit the narrow top of the glass
  if (calm ? view == "play" && spin > .01 : inShop() || view == "play") blobs.forEach((b, i) => { const p = now / (2600 + i * 700) + i * 2, y = .68 + Math.sin(p) * .24, r = b.geometry.parameters.radius, k = Math.min(1, (.155 - (y - .32) * .111 - Math.abs(b.position.x)) / r), tall = 1 + Math.cos(p) * .14; b.position.y = y; b.scale.set(k, k * tall, k); });
  for (const k of ["x", "y"]) { const d = mouse[k] - sway[k]; if (Math.abs(d) > .002) { sway[k] += d * (1 - Math.exp(-dt * 5)); live = true; } }
  const amt = calm ? 0 : { room: .35, dig: .07, pull: .1, play: .06, window: .09, zine: .1, tape: .05, paint: .05, back: .25, sit: .12, machine: .07, door: 0, out: 0 }[view]; if (aim(amt, dt)) live = true;
  const fs = (now - flashAt) / 1000, pulse = (t0, fall) => fs < t0 ? 0 : Math.exp(-(fs - t0) / fall) * Math.min(1, (fs - t0) / .03), flash = fs > 2 ? 0 : calm ? .25 * Math.sin(Math.min(1, fs / 2) * Math.PI) : Math.min(1, pulse(0, .09) * .55 + pulse(.2, .28) * .8); storm.intensity = flash * 140; halo.intensity = flash * 6; glass.color.setScalar(1 + flash * 1.4); if (fs < 2) live = true;
  if (view == "window" && now - painted > 30 || inShop() && now - painted > (raining || fs < 2.2 ? 40 : 90)) paintWindow(now, flash, view == "window");
  if (inShop() || view == "play") { flames.forEach((f, i) => { const w = calm ? 1 : 1 + Math.sin(now / 90 + i * 9) * .07 + Math.sin(now / 37 + i * 5) * .05; f.scale.set(f.userData.k / Math.sqrt(w), f.userData.k * w, f.userData.k / Math.sqrt(w)); f.rotation.z = calm ? 0 : Math.sin(now / 260 + i * 4) * .07; }); candle.intensity = 2.4 * (calm ? 1 : 1 + Math.sin(now / 83) * .06 + Math.sin(now / 211) * .06); }
  if (burning) { smokeM.uniforms.t.value = calm ? 20 : now / 1000; smokeM.uniforms.px.value = innerHeight * dpr; emberM.color.set("#ff6a2a").multiplyScalar(2 + Math.sin(now / 700) * .5); }
  if (shadows) { ren.shadowMap.needsUpdate = true; shadows = false; }
  comp.render(dt); on.frame?.(pinned);
  if (live) awake = Math.max(awake, now + 150); if (now < awake || tweens.size || ambient()) requestAnimationFrame(frame); else running = false;
}

/* ---------- pointing ---------- */
const ray = new T.Raycaster(), v2 = new T.Vector2(); let hover = -1;
const OK = { room: ["bin", "crate", "player", "stack", "switch", "sign", "window", "incense", "lava", "flyer", "bell", "gold", "store", "rack", "zine", "clock", "cat", "tape"], tape: [], paint: [], door: [], out: [], back: ["couch", "door", "machine"], machine: ["machine"], sit: ["mag", "bin", "crate", "store", "rack", "window", "switch", "incense", "lava", "cat"], window: ["window"], zine: ["zine"], dig: ["record", "tab"], pull: ["held", "disc"], play: ["gold", "player", "stack", "disc", "incense", "lava", "bell", "cat", "tape"] };
function under(e) { v2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(v2, cam); for (const h of ray.intersectObjects(S.children, true)) { const u = h.object.userData.hit; if (u && OK[view].includes(u.type) && h.object.visible) return { ...u, point: h.point, object: h.object }; } return null; }
canvas.addEventListener("pointermove", e => { if (e.pointerType == "mouse") { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; wake(); } if (e.buttons) return; const u = under(e); canvas.style.cursor = u ? "pointer" : view == "dig" ? "grab" : "default"; hover = view == "dig" && u?.type == "record" ? u.id : -1; on.hover?.(u, e); });
canvas.addEventListener("pointerleave", () => { hover = -1; on.hover?.(null); wake(); });
const tap = e => { const u = under(e); if (u?.type == "disc" && view == "play" && plate) { const p = platter.worldToLocal(u.point.clone()); u.frac = (OUT - Math.hypot(p.x, p.z)) / (OUT - IN); } if (u) on.tap(u); };

/* ---------- the wall behind you: the couch, a shelf of records and the beaded doorway ---------- */
const drawPlaid = ([a, b, c]) => (g, w, h) => { g.globalAlpha = 1; g.fillStyle = a; g.fillRect(0, 0, w, h); g.globalAlpha = .55; for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? c : b; g.fillRect(i * 64, 0, i % 2 ? 26 : 12, h); g.fillRect(0, i * 64, w, i % 2 ? 26 : 12); } };
const PLAID = ["#5f5a2c", "#d08a35", "#7a2f18"], plaidC = canvasOf(256, 256, drawPlaid(PLAID)), plaidT = texOf(plaidC, [2, 1]);
let sway2 = () => false, brush = () => {};
{ const was = seed, Z = BACKZ, DX = 4.4, DW = 2.4, DH = 4.3, deep = Z - D / 2, mid = (Z + D / 2) / 2, dark = M("#3b2110", .6), oak = M("#5c371c", .6), brass = M("#b08a42", .36, { metalness: .85 });
  const wall = (w, h, x, y, z, ry) => plane(w, h, M("#fff", .85, { map: wood(w / 12) }), x, y, z, ry);
  for (const s of [-1, 1]) wall(deep, H, s * W / 2, H / 2, mid, -s * HALF);
  const L = DX - DW / 2, R2 = DX + DW / 2; wall(L + W / 2, H, (L - W / 2) / 2, H / 2, Z, Math.PI); wall(W / 2 - R2, H, (W / 2 + R2) / 2, H / 2, Z, Math.PI); wall(DW, H - DH, DX, (H + DH) / 2, Z, Math.PI);
  const ft = ground.material.map.clone(); ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(1, deep / D); ft.needsUpdate = true; flat(W, deep, M("#fff", .95, { map: ft }), 0, 0, mid);
  for (let i = 0; i < 9; i++) box(.22, .5, deep, joist, -8 + i * 2, H - .1, mid); box(W, .1, deep, M("#1c1714", 1), 0, H + .3, mid);
  // the same string lights, along this wall too
  { const at = t => [-8.7 + t * .6, 5.7 - Math.abs(Math.sin(t * .52)) * .3], pts = []; for (let t = -.5; t <= 29.5; t += .1) pts.push(new T.Vector3(...at(t), Z - .2)); add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 300, .013, 5), M("#1d3322", .7), 0, 0, 0).castShadow = false; for (let i = 0; i < 30; i++) add(bulbsG, strings[i % 4], at(i)[0], at(i)[1] - .08, Z - .2).castShadow = false; }

  // a door you only notice on the way round. Staff only, and there's no staff
  { const g = new T.Group(), was2 = seed; seed = 8080; g.position.set(W / 2, 0, 7.9); g.rotation.y = -HALF; S.add(g); const w = 2.05, h = 4.35, frame = M("#4a2814", .55), slab = M("#fff", .55, { map: tex(420, 880, (q, a, b) => { q.fillStyle = "#3f5a4c"; q.fillRect(0, 0, a, b); for (let i = 0; i < 260; i++) { q.fillStyle = `rgba(${R() < .6 ? "18,30,24" : "150,170,150"},${R() * .16})`; q.fillRect(R() * a, R() * b, rr(1, 3), rr(10, 90)); } for (const [y, l] of [[500, 330]]) { q.strokeStyle = "rgba(8,16,12,.55)"; q.lineWidth = 7; q.strokeRect(56, y, a - 112, l); q.strokeStyle = "rgba(190,210,190,.22)"; q.lineWidth = 2; q.strokeRect(62, y + 6, a - 124, l - 12); } q.strokeStyle = "rgba(8,16,12,.55)"; q.lineWidth = 7; q.strokeRect(56, 50, a - 112, 400); const f = q.createRadialGradient(a - 46, 470, 6, a - 46, 470, 110); f.addColorStop(0, "rgba(16,10,4,.5)"); f.addColorStop(1, "rgba(16,10,4,0)"); q.fillStyle = f; q.fillRect(0, 0, a, b); speck(q, a, b, 2600, .16); }) });
    for (const s of [-1, 1]) box(.2, h + .1, .2, frame, s * (w / 2 + .1), h / 2, .06, g); box(w + .56, .24, .24, frame, 0, h + .12, .06, g); box(w, h, .1, slab, 0, h / 2, .03, g); rbox(w - .1, .34, .02, .008, M("#a88a4a", .4, { metalness: .8 }), 0, .24, .09, g);
    for (const y of [.7, 2.2, 3.7]) cyl(.03, .03, .26, brass, -w / 2 + .02, y, .1, g, 10); rbox(.15, .42, .03, .012, brass, w / 2 - .24, 2.05, .09, g); { const k = add(new T.SphereGeometry(.085, 24, 16), brass, w / 2 - .24, 2.12, .19, g); k.scale.z = .8; cyl(.03, .03, .1, brass, w / 2 - .24, 2.12, .12, g, 12).rotation.x = HALF; }
    const sign = tex(900, 460, (q, a, b) => { q.fillStyle = "#f3ead2"; q.fillRect(0, 0, a, b); q.fillStyle = "#b3261e"; q.fillRect(0, 0, a, 128); q.strokeStyle = "#b3261e"; q.lineWidth = 16; q.strokeRect(8, 8, a - 16, b - 16); q.textAlign = "center"; q.fillStyle = "#f3ead2"; q.font = "92px Anton"; q.fillText("NOTICE", a / 2, 104); q.fillStyle = "#1b1a18"; q.font = "150px Anton"; q.fillText("EMPLOYEES", a / 2, 284, a - 70); q.fillText("ONLY", a / 2, 432, a - 70); speck(q, a, b, 1600, .2); });
    const p = plane(1.42, .726, M("#fff", .6, { map: sign, emissive: "#fff", emissiveMap: sign, emissiveIntensity: .1 }), 0, 3.18, .092, 0, .022, g); for (const x of [-.65, .65]) for (const y of [-.31, .31]) add(new T.SphereGeometry(.016, 10, 8), M("#c9c4b8", .3, { metalness: .8 }), x, y, .006, p); seed = was2; }

  // the couch, facing the shop
  const couch = new T.Group(), m = M("#fff", .95, { map: plaidT }); couch.position.set(COUCH, 0, Z - .95); couch.rotation.y = Math.PI; S.add(couch);
  rbox(3.4, .7, 1.5, .16, m, 0, .5, 0, couch); for (const x of [-.82, .82]) rbox(1.62, .26, 1.3, .1, m, x, .95, .12, couch); rbox(3.4, 1.5, .5, .2, m, 0, 1.15, -.62, couch); for (const s of [-1, 1]) { rbox(.44, 1.25, 1.6, .18, m, s * 1.8, .72, 0, couch); for (const z of [-.6, .6]) cyl(.06, .05, .16, dark, s * 1.75, .08, z, couch, 12); }
  const cush = rbox(.72, .72, .2, .09, M("#7a2230", .95), 1.2, 1.4, -.22, couch); cush.rotation.set(-.25, -.2, .2); hit(couch, "couch");

  // sleeves on the wall over it
  [[-1.75, 2.62, 2], [-.6, 2.7, 6], [.55, 2.6, 8], [1.7, 2.68, 1], [-1.2, 3.8, 10], [0, 3.86, 5], [1.15, 3.78, 9]].forEach(([x, y, k], i) => { const o = new T.Mesh(sleeveG, fillMats[k]); o.position.set(COUCH + x, y, Z - .03); o.rotation.set(0, Math.PI, (i % 3 - 1) * .02); S.add(o); });

  // a floor lamp and a low table, with a zine on it to read from the couch
  { const x = COUCH - 2.75, z = Z - .8; cyl(.3, .34, .05, brass, x, .03, z); cyl(.025, .025, 3.1, brass, x, 1.6, z, S, 12); const sh = add(new T.CylinderGeometry(.28, .52, .62, 40, 1, true), M("#e9c98d", .9, { side: T.DoubleSide, emissive: "#ffa850", emissiveIntensity: .4 }), x, 3.2, z); sh.castShadow = false; add(new T.SphereGeometry(.1, 16, 16), bulbM, x, 3.12, z).castShadow = false; }
  { const g = new T.Group(); g.position.set(COUCH + .4, 0, Z - 3.8); g.rotation.y = .06; S.add(g); rbox(2.1, .09, 1, .03, oak, 0, .72, 0, g); for (const x of [-.9, .9]) for (const z of [-.38, .38]) cyl(.045, .03, .68, dark, x, .34, z, g, 12); rbox(1.7, .05, .7, .02, dark, 0, .28, 0, g);
    // photocopied onto yellow paper, cut out letters and all, folded in half and stapled
    { const cover = tex(840, 1120, (q, w, h) => {
        const ink = "#17161a", scrap = (x, y, a, b, turn, fill, draw) => { q.save(); q.translate(x, y); q.rotate(turn); const edge = grow => { q.beginPath(); const n = 7; for (let i = 0; i < n * 4; i++) { const s = Math.floor(i / n), k = i % n / n * 2 - 1, j = () => rr(-3, 3); q.lineTo(...[[k * a / 2 + j(), -b / 2 - grow + j()], [a / 2 + grow + j(), k * b / 2 + j()], [-k * a / 2 + j(), b / 2 + grow + j()], [-a / 2 - grow + j(), -k * b / 2 + j()]][s]); } q.closePath(); }; q.fillStyle = "#17161a55"; q.save(); q.translate(5, 6); edge(1); q.fill(); q.restore(); q.fillStyle = fill; edge(0); q.fill(); draw?.(a, b); q.restore(); };
        q.fillStyle = "#f2d33c"; q.fillRect(0, 0, w, h); q.textAlign = "center"; q.textBaseline = "middle";
        for (let i = 0; i < 26; i++) { q.fillStyle = `rgba(23,22,26,${rr(.04, .16)})`; q.fillRect(rr(0, w), 0, rr(1, 5), h); }      // streaks from dirty copier glass
        // the photo: a cat in headphones, all dots, blown up on the copier one time too many
        scrap(440, 640, 600, 610, -.045, "#f4f1e6", (a, b) => {
          const shade = (x, y) => { const e = (cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1, u = Math.abs(x), v = y + .92, ear = k => v > k * 2 && v < .62 && u > .47 - v * .5 + k && u < .5 + v * .28 - k;
            if (e(-.68, .1, .15, .24) || e(.68, .1, .15, .24)) return 1; if (ear(.07) && y < -.42) return .16; const r = Math.hypot(x / .74, (y - .1) / .74); if (y < .05 && r > .9 && r < 1.04) return 1; if (ear(0) && y < -.4) return .8;
            for (const s of [-1, 1]) { if (e(s * .26, .04, .05, .15)) return 1; if (e(s * .26, .04, .17, .15)) return 0; }
            if (e(-.11, .39, .15, .1) || e(.11, .39, .15, .1)) return .06; if (e(0, .13, .62, .5)) return .6 + x * .2 + y * .1; if (y > .5 && u < .3 + (y - .5) * 1.1) return .72 + x * .2; return .06 + (y + 1) * .07; };
          q.save(); q.beginPath(); q.rect(-a / 2 + 14, -b / 2 + 14, a - 28, b - 28); q.clip(); q.fillStyle = ink; const g = 9; for (let i = -54; i < 54; i++) for (let j = -54; j < 54; j++) { const x = (i + j) * g * .7071, y = (j - i) * g * .7071; if (Math.abs(x) > a / 2 || Math.abs(y) > b / 2) continue; const s = shade(x / a * 2, y / b * 2); q.beginPath(); q.arc(x, y, Math.sqrt(s) * g * .72, 0, 7); q.fill(); }
          q.strokeStyle = ink; q.lineWidth = 4; for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { q.beginPath(); q.moveTo(s * 84, 120 + k * 12); q.lineTo(s * 236, 108 + k * 34); q.stroke(); }
          q.beginPath(); q.moveTo(-26, 78); q.lineTo(26, 78); q.lineTo(0, 104); q.closePath(); q.fill(); q.lineWidth = 7; q.beginPath(); q.moveTo(-40, 122); q.quadraticCurveTo(-8, 146, 0, 104); q.quadraticCurveTo(8, 146, 40, 122); q.stroke(); q.restore(); });
        // the name, one letter from each magazine
        [["Z", "Anton", 236, "#17161a", "#f4f1e6"], ["i", "Elite", 250, "#f4f1e6", "#17161a"], ["N", "Dirt", 218, "#ff4f86", "#17161a"], ["E", "Bowl", 214, "#f4f1e6", "#17161a"]].forEach(([c, f, s, paper, col], i) => scrap(128 + i * 192, 178 + [6, -14, 16, -8][i], [178, 150, 200, 176][i], [250, 222, 226, 250][i], [-.09, .06, -.04, .1][i], paper, (a, b) => { q.fillStyle = col; q.font = `${s}px ${f}`; q.fillText(c, 0, s * .05, a - 22); }));
        const line = (t, x, y, a, turn, s = 40, dark) => scrap(x, y, a, s * 1.55, turn, dark ? ink : "#f4f1e6", () => { q.fillStyle = dark ? "#f4f1e6" : ink; q.font = `${s}px Elite`; q.fillText(t, 0, 4, a - 24); });
        line("loud music, quiet cats", 300, 372, 520, -.03, 42); line("made after closing", 590, 906, 420, .035, 40, true); line("on somebody else's copier", 520, 974, 560, -.015, 38);
        q.save(); q.translate(172, 930); q.rotate(-.2); q.fillStyle = "#ff4f86"; q.beginPath(); for (let i = 0; i < 28; i++) { const r = i % 2 ? 84 : 112; q.lineTo(Math.cos(i / 14 * Math.PI) * r, Math.sin(i / 14 * Math.PI) * r); } q.fill(); q.fillStyle = ink; q.font = "62px Marker"; q.fillText("FREE!", 0, -8); q.font = "28px Marker"; q.fillText("or trade", 0, 38); q.restore();
        q.fillStyle = ink; q.font = "44px Marker"; q.fillText("take one, pass it on", 470, 1064);
        for (const [x, y, r] of [[178, 420, -.7], [724, 392, .6]]) { q.save(); q.translate(x, y); q.rotate(r); q.fillStyle = "#efe6bfb0"; q.fillRect(-74, -23, 148, 46); q.fillStyle = "#ffffff38"; q.fillRect(-74, -23, 148, 12); q.restore(); }
        const g = q.createLinearGradient(0, 0, 46, 0); g.addColorStop(0, "#17161acc"); g.addColorStop(.5, "#17161a30"); g.addColorStop(1, "#17161a00"); q.fillStyle = g; q.fillRect(0, 0, 46, h); q.fillStyle = "#17161a"; q.fillRect(w - 9, 300, 9, h); speck(q, w, h, 5200, .3); });
      const z = new T.Group(); z.position.set(.27, .768, .12); z.rotation.y = -.16; g.add(z);
      const leaf = (lift, curl, mat, x = 0, dz = 0) => { const o = new T.PlaneGeometry(.45, .6, 18, 1), v = o.attributes.position; for (let i = 0; i < v.count; i++) { const u = v.getX(i) / .45 + .5; v.setZ(i, lift + Math.min(1, u * 8) * lift * .5 + curl * u * u * u); } o.computeVertexNormals(); const m = add(o, mat, x, 0, dz, z); m.rotation.x = -HALF; m.castShadow = m.receiveShadow = true; return m; };
      ["#d8d2c0", "#f1ecdd", "#ded8c6", "#f4f0e3"].forEach((c, k) => leaf(.002 + k * .0022, .004 + k * .0085, M(c, .95, { side: T.DoubleSide }), .006 - k * .0035, (k % 2 - .5) * .006));
      mag = leaf(.011, .046, M("#fff", .9, { map: cover, emissive: "#fff", emissiveMap: cover, emissiveIntensity: .12, side: T.DoubleSide })); for (const k of [-.15, .15]) box(.006, .004, .05, M("#c9ccd2", .3, { metalness: .9 }), -.217, .0165, k, z); seed = 1691865976; }
    const s = new T.Mesh(sleeveG, fillMats[7]); s.position.set(-.35, .775, .36); s.rotation.set(-HALF, 0, .2); s.scale.setScalar(.72); s.castShadow = true; g.add(s); const mug = add(new T.LatheGeometry([[0, 0], [.09, 0], [.1, .02], [.1, .22], [.085, .22], [.085, .03], [0, .03]].map(p => new T.Vector2(...p)), 32), M("#2d5a4c", .35), .62, .765, .05, g); add(new T.TorusGeometry(.06, .016, 10, 24), M("#2d5a4c", .35), .1, .11, 0, mug); cyl(.085, .085, .01, M("#2a1408", .3), 0, .18, 0, mug); hit(g, "mag"); }

  // a shelf of records nobody has priced yet, with a plant on top
  { const g = new T.Group(), w = 2.7, h = 2.76, d = .95; g.position.set(-7.45, 0, Z - d / 2 - .02); g.rotation.y = Math.PI; S.add(g); const c = (h - .06) / 3; box(w, h - .02, .04, dark, 0, h / 2 - .01, -d / 2 + .02, g); for (let i = 0; i < 4; i++) { box(w + .06, .06, d, oak, 0, .03 + i * c, 0, g); box(.06, h, d, oak, -w / 2 + i * w / 3, h / 2, 0, g); }
    const spines = [0, 1, 2, 3].map(() => M("#fff", .7, { map: tex(256, 256, (q, W2) => { let x = 0; while (x < W2) { const t = rr(3, 8); q.fillStyle = pick(["#d9cfb8", "#23201e", "#8a2f22", "#2c4a66", "#c98f2c", "#3f5a3a", "#6a4a7a", "#b9b2a4", "#e6ddc8", "#5a3a26", "#1f5f5a"]); q.fillRect(x, 0, t, W2); q.fillStyle = "rgba(0,0,0,.45)"; q.fillRect(x + t - 1, 0, 1, W2); q.fillStyle = R() < .5 ? "rgba(255,245,220,.6)" : "rgba(10,8,6,.5)"; q.fillRect(x + t * .35, rr(20, 60), Math.max(1, t * .25), rr(50, 130)); x += t; } }) }));
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const full = r == 2 && k == 1 ? .55 : .94, ww = (w / 3 - .06) * full; box(ww, c * .84, d * .8, spines[(r * 3 + k * 2) % 4], -w / 2 + (k + .5) * w / 3 - (w / 3 - .06) * (1 - full) / 2, .06 + r * c + c * .42, .02, g); }
    cyl(.26, .19, .36, M("#b0552c", .8), -.7, h + .2, 0, g); const leaf = M("#3f7a3c", .6, { side: T.DoubleSide }), lg = new T.CircleGeometry(.5, 20); lg.scale(.26, 1, 1); lg.translate(0, .5, 0); { const q = lg.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getY(i) ** 2 * .45); lg.computeVertexNormals(); } for (let i = 0; i < 15; i++) { const o = add(lg, leaf, -.7, h + .34, 0, g); o.rotation.set(rr(.05, .75), i * 2.4, 0, "YXZ"); o.scale.setScalar(rr(.7, 1.15)); } }

  // the doorway: a frame, the dark room beyond, and strands of beads with a moon in them
  const trim = M("#7a4a26", .5); for (const s of [-1, 1]) box(.24, DH + .12, .5, trim, DX + s * (DW / 2 + .1), DH / 2, Z); box(DW + .68, .28, .56, trim, DX, DH + .13, Z); box(DW + .84, .07, .64, oak, DX, DH + .3, Z);
  const beyond = plane(DW + .2, DH, new T.MeshBasicMaterial({ map: tex(300, 512, (g, w, h) => { g.fillStyle = "#070d0d"; g.fillRect(0, 0, w, h); for (const [x, y, q, c] of [[205, 215, 170, "rgba(190,96,30,.5)"], [80, 330, 130, "rgba(60,110,96,.3)"]]) { const f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, c); f.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = f; g.fillRect(0, 0, w, h); } for (let y = 110; y < 400; y += 58) { g.fillStyle = "#050303"; g.fillRect(24, y, w - 48, 7); for (let x = 34; x < w - 40; x += rr(16, 34)) { const t = rr(10, 34); g.fillRect(x, y - t, rr(6, 15), t); } } g.fillStyle = "#ffcf7a"; for (const [x, y] of [[205, 208], [214, 214]]) { g.beginPath(); g.ellipse(x, y, 2.5, 6, 0, 0, 7); g.fill(); } }) }), DX, DH / 2, Z + .24, Math.PI); hit(beyond, "door");
  const NX = 39, NY = 62, GAP = (DW - .12) / (NX - 1), BY = (DH - .3) / NY, pic = canvasOf(NX * 4, NY * 4, (g, w, h) => { const k = GAP / BY; g.fillStyle = "#1f5a57"; g.fillRect(0, 0, w, h); g.fillStyle = "#7a2230"; g.fillRect(0, h * .8, w, h); g.fillRect(0, 8, w, 9); g.fillStyle = "#c58a2c"; g.fillRect(0, h * .775, w, 9); g.fillRect(0, h * .86, w, 5); g.fillRect(0, 0, w, 8);
    g.save(); g.translate(w / 2, h * .41); g.scale(1, k); g.fillStyle = "#f3cf72"; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.fill(); g.fillStyle = "#1f5a57"; g.beginPath(); g.arc(21, -7, 40, 0, 7); g.fill(); g.restore(); g.fillStyle = "#f6efdc"; for (const [x, y] of [[.66, .36], [.2, .17], [.82, .2], [.8, .6], [.17, .66], [.52, .68]]) { g.fillRect(x * w - 6, y * h - 2, 12, 4); g.fillRect(x * w - 2, y * h - 6, 4, 12); } });
  const curtain = new T.Group(); curtain.position.set(DX, 0, Z); curtain.rotation.y = Math.PI; S.add(curtain); const beads = new T.InstancedMesh(new T.SphereGeometry(.031, 8, 6), new T.MeshStandardMaterial({ roughness: .25, metalness: .05 }), NX * NY); curtain.add(beads);
  const px = pic.getContext("2d").getImageData(0, 0, pic.width, pic.height).data, col = new T.Color(), mat = new T.Matrix4(), strand = [];
  for (let i = 0; i < NX; i++) { strand.push({ x: (i - (NX - 1) / 2) * GAP, a: 0, v: 0, b: 0, u: 0, len: 1 - R() * .025, z: (i % 2) * .035 }); for (let j = 0; j < NY; j++) { const q = ((j * 4 + 2) * pic.width + i * 4 + 2) * 4; col.setRGB(px[q] / 255, px[q + 1] / 255, px[q + 2] / 255, T.SRGBColorSpace).multiplyScalar(rr(1.35, 1.8)); beads.setColorAt(i * NY + j, col); } }
  const lay = () => { strand.forEach((s, i) => { for (let j = 0; j < NY; j++) { const d = j / NY, l = (j + .5) * BY * s.len; mat.makeTranslation(s.x + Math.sin(s.a) * l * (.35 + .65 * d), DH - .12 - l * (1 - (Math.abs(s.a) + Math.abs(s.b)) * .05), s.z + Math.sin(s.b) * l * d); beads.setMatrixAt(i * NY + j, mat); } }); beads.instanceMatrix.needsUpdate = true; };
  lay(); beads.computeBoundingSphere(); beads.boundingSphere.radius += 1; beads.raycast = () => {}; cyl(.03, .03, DW, brass, 0, DH - .1, 0, curtain).rotation.z = HALF;
  { const h = new T.Mesh(new T.PlaneGeometry(DW, DH), new T.MeshBasicMaterial({ visible: false })); h.position.set(0, DH / 2, .1); curtain.add(h); hit(h, "door"); }
  let still = true;
  sway2 = dt => { if (still) return false; let busy = false; dt = Math.min(dt, .04); for (const s of strand) { s.v += (-s.a * 26 - s.v * 2.2) * dt; s.a += s.v * dt; s.u += (-s.b * 26 - s.u * 2.2) * dt; s.b += s.u * dt; if (Math.abs(s.v) + Math.abs(s.u) + Math.abs(s.a) + Math.abs(s.b) > .004) busy = true; } lay(); still = !busy; return busy; };
  brush = () => { if (calm) return; strand.forEach((s, i) => { s.v += Math.sin(i * .5) * .22 + rr(-.12, .12); s.u += rr(.3, .7); }); still = false; wake(); };
  seed = was; }

/* ---------- the curio machine ---------- */
const drawEnamel = color => (g, w, h) => { g.fillStyle = color; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const s = i % 4, L = rr(3, 16), t = rr(2, 9) * R(), x = R() * w, y = R() * h; g.fillStyle = R() < .5 ? "#3a2018" : "#c4a284"; s == 0 ? g.fillRect(x, 0, L, t) : s == 1 ? g.fillRect(x, h - t, L, t) : s == 2 ? g.fillRect(0, y, t, L) : g.fillRect(w - t, y, t, L); } speck(g, w, h, 1500, .14); };
const ENAMEL = "#93281f", enamelSeed = 4242; let tumble = () => false, turnPrize = () => false; const enamelC = canvasOf(512, 512, () => {}), enamelT = texOf(enamelC);
function enamel(color) { const was = seed; seed = enamelSeed; drawEnamel(color)(enamelC.getContext("2d"), 512, 512); seed = was; enamelT.needsUpdate = true; }
const machine = (() => {
  const was = seed; seed = 97531; enamel(ENAMEL); const TAU = Math.PI * 2, GA = new T.Group(); GA.position.set(1.5, 0, BACKZ - .82); GA.rotation.y = Math.PI; S.add(GA);
  const red = M("#fff", .38, { metalness: .15, map: enamelT, emissive: "#fff", emissiveMap: enamelT, emissiveIntensity: .16 }), iron = M("#1f2022", .5, { metalness: .5 }), brass = M("#b08a42", .36, { metalness: .85 }), silver = M("#cfd2d2", .22, { metalness: 1 });
  const lathe = (pts, m, x, y, z, g) => add(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 40), m, x, y, z, g);
  cyl(.62, .74, .12, iron, 0, .06, 0, GA); lathe([[.3, .1], [.2, .25], [.16, .55], [.22, .8], [.5, .9]], iron, 0, 0, 0, GA); rbox(1.5, 1.4, 1.2, .06, red, 0, 1.6, 0, GA); rbox(1.6, .09, 1.3, .03, brass, 0, .93, 0, GA); rbox(1.6, .09, 1.3, .03, brass, 0, 2.32, 0, GA);
  const GY = 2.37, GH = 1.42; rbox(1.46, GH, 1.16, .05, new T.MeshPhysicalMaterial({ color: "#eefaff", transparent: true, opacity: .1, roughness: .03, depthWrite: false }), 0, GY + GH / 2, 0, GA).castShadow = false; for (const x of [-.72, .72]) for (const z of [-.57, .57]) cyl(.028, .028, GH, brass, x, GY + GH / 2, z, GA, 12);
  rbox(1.6, .13, 1.3, .04, red, 0, GY + GH + .05, 0, GA); rbox(1.2, .1, .95, .04, brass, 0, GY + GH + .16, 0, GA);
  const sign = plane(1.8, .953, paper(tex(1360, 720, (g, w, h) => {
      const gold = g.createLinearGradient(0, 0, w, h); ["#a87b2e", "#f6dc93", "#c4953f", "#fff0bd", "#b1832f"].forEach((c, i) => gold.addColorStop(i / 4, c));
      const board = e => { g.beginPath(); g.moveTo(24 + e, h - 14 - e); g.lineTo(24 + e, 392 + e * .5); g.quadraticCurveTo(70, 372, 110, 330 + e); g.quadraticCurveTo(w / 2, 20 + e * 1.6, w - 110, 330 + e); g.quadraticCurveTo(w - 70, 372, w - 24 - e, 392 + e * .5); g.lineTo(w - 24 - e, h - 14 - e); g.closePath(); };
      const night = g.createRadialGradient(w / 2, 470, 60, w / 2, 470, 720); night.addColorStop(0, "#4a2670"); night.addColorStop(.55, "#2a1540"); night.addColorStop(1, "#150a22"); g.lineJoin = "round"; board(0); g.fillStyle = night; g.fill(); g.strokeStyle = gold; g.lineWidth = 20; g.stroke(); board(26); g.lineWidth = 4; g.stroke();
      const moon = (x, y, r, k, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.beginPath(); g.arc(0, 0, r, HALF, HALF * 3); g.bezierCurveTo(-r * 1.33 * k, -r, -r * 1.33 * k, r, 0, r); g.fill(); g.restore(); }, star = (x, y, r, n = 4, q = .22) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - HALF, d = i % 2 ? r * q : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.fill(); };
      // the finial: a crescent lying on its back over the top of the arch
      g.fillStyle = gold; g.beginPath(); g.arc(w / 2, 92, 84, -.42, Math.PI + .42); g.arc(w / 2, 58, 77, Math.PI + .08, -.08, true); g.closePath(); g.fill(); star(w / 2, 58, 44, 8, .42);
      // the name, drawn with a broad nib held at a slant
      const nib = (W, ...path) => { let [x, y] = path[0]; const dot = (px, py) => { g.beginPath(); g.ellipse(px, py, W, 5, -.72, 0, 7); g.fill(); }; for (const c of path.slice(1)) { const [a, b, d, e, X, Y] = c.length == 2 ? [x + (c[0] - x) / 3, y + (c[1] - y) / 3, x + (c[0] - x) * 2 / 3, y + (c[1] - y) * 2 / 3, ...c] : c; for (let i = 0; i <= 160; i++) { const t = i / 160, u = 1 - t; dot(u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * d + t * t * t * X, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * Y); } x = X; y = Y; } };
      const word = () => { const T = 292, B = 520, M = (T + B) / 2, N = 21;
        nib(N, [338, T + 42], [312, T - 14, 196, T - 22, 184, M], [178, B + 34, 292, B + 26, 344, B - 48]);
        nib(N, [398, T + 6], [412, T + 40, 404, M, 408, M + 40], [414, B + 28, 526, B + 24, 528, M + 30]); nib(N, [522, T + 4], [532, T + 50, 528, M, 528, M + 40], [528, B - 10, 540, B + 4, 560, B - 8]);
        nib(N, [628, T + 10], [636, M, 630, B - 30, 616, B + 6]); nib(N, [592, T + 24], [640, T - 26, 748, T - 18, 740, T + 58], [734, M + 4, 690, M + 10, 650, M + 8]); nib(N, [668, M + 10], [708, M + 40, 712, B + 26, 786, B + 16]);
        nib(N, [832, T + 4], [842, T + 60, 836, B - 50, 842, B + 2]); nib(13, [806, T + 12], [862, T - 2]); nib(13, [812, B + 6], [868, B - 8]);
        nib(N, [968, T], [880, T + 6, 876, B + 6, 964, B + 2], [1052, B - 2, 1052, T - 4, 968, T]);
        nib(N, [1190, T + 34], [1172, T - 24, 1078, T - 14, 1084, T + 50], [1090, M + 6, 1196, M - 6, 1194, B - 54], [1190, B + 26, 1096, B + 24, 1076, B - 34]); };
      g.save(); g.translate(78, 52); g.scale(.885, .9); g.save(); g.translate(5, 8); g.fillStyle = "#0a0412"; word(); g.restore(); g.fillStyle = gold; word(); g.fillStyle = "#f6dc93"; moon(980, 406, 42, .35); g.restore();
      // the moon's month along the bottom, around the small print
      const Y = 636; [[-560, .3, 0], [-478, -.45, 0], [478, -.45, Math.PI], [560, .3, Math.PI]].forEach(([x, k, t]) => { g.lineWidth = 2.5; g.strokeStyle = "#c4953f88"; g.beginPath(); g.arc(w / 2 + x, Y, 27, 0, 7); g.stroke(); g.fillStyle = "#e9c878"; moon(w / 2 + x, Y, 27, k, t); });
      g.font = "62px Marker"; g.textAlign = "center"; g.fillStyle = "#efe2ff"; g.fillText("and other small finds", w / 2, Y + 21, 820);
      g.fillStyle = gold; for (const [x, y, r] of [[112, 478, 26], [1248, 478, 26], [w / 2, 254, 26], [w / 2 - 62, 256, 10], [w / 2 + 62, 256, 10], [100, 556, 12], [1260, 556, 12], [150, 418, 10], [1210, 418, 10]]) star(x, y, r); }), .55), 0, GY + GH + .67, .3, 0, 0, GA); sign.material.alphaTest = .5; for (const x of [-.5, .5]) box(.05, .4, .04, iron, x, GY + GH + .36, .26, GA);
  // the front: crank, slot, chute and a notice
  rbox(1.04, .62, .04, .02, silver, 0, 1.92, .61, GA); const crank = new T.Group(); crank.position.set(0, 1.9, .64); GA.add(crank); cyl(.215, .225, .06, brass, 0, 0, .02, crank, 48).rotation.x = HALF; cyl(.17, .18, .05, silver, 0, 0, .06, crank, 48).rotation.x = HALF; rbox(.38, .09, .1, .03, brass, 0, 0, .12, crank); box(.022, .17, .01, iron, .38, 1.98, .642, GA); rbox(.12, .26, .02, .01, brass, .38, 1.98, .628, GA);
  rbox(.72, .46, .05, .03, brass, 0, 1.3, .6, GA); box(.6, .36, .02, M("#0c0908", 1), 0, 1.3, .622, GA); rbox(.7, .04, .36, .015, brass, 0, 1.1, .78, GA); rbox(.7, .12, .03, .012, brass, 0, 1.15, .95, GA); for (const x of [-.34, .34]) rbox(.03, .12, .34, .012, brass, x, 1.15, .78, GA);
  // the token dish, on a stool of its own
  const stool = new T.Group(), coins = []; stool.position.set(-1.16, 0, .5); GA.add(stool); const wd = M("#5c371c", .6); cyl(.27, .25, .06, wd, 0, 1.3, 0, stool); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .5, l = cyl(.026, .022, 1.3, wd, Math.cos(a) * .19, .65, Math.sin(a) * .19, stool, 10); l.rotation.set(Math.sin(a) * .07, 0, -Math.cos(a) * .07); } lathe([[0, 0], [.09, 0], [.19, .055], [.2, .075], [.185, .07], [.09, .018], [0, .018]], brass, 0, 1.33, 0, stool).scale.set(1.3, 1, 1.3);
  const coinT = tex(128, 128, (g, w) => { g.fillStyle = "#d9b25a"; g.fillRect(0, 0, w, w); g.strokeStyle = g.fillStyle = "#6b4a16"; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.beginPath(); g.arc(64, 64, 30, 0, 7); g.fill(); g.fillStyle = "#d9b25a"; g.beginPath(); g.arc(75, 58, 26, 0, 7); g.fill(); }), coinM = [M("#c79a3e", .35, { metalness: .6 }), M("#fff", .4, { metalness: .35, map: coinT }), M("#fff", .4, { metalness: .35, map: coinT })];
  [[-.08, 1.385, .06, .12], [.09, 1.39, .0, -.16], [0, 1.425, .07, .22]].forEach(([x, y, z, t], i) => { const c = add(new T.CylinderGeometry(.115, .115, .018, 32), coinM, x, y, z, stool); c.rotation.set(t, i * 1.3, t); c.visible = false; coins.push(c); });
  { const h = new T.Mesh(new T.BoxGeometry(1.7, 4.65, 1.5), boxed); h.position.y = 2.375; GA.add(h); } hit(GA, "machine");
  // the capsules: a loose pile that jumps when the crank turns, then settles
  const CAPS = ["#c8402c", "#e0a030", "#2f7f78", "#6a4a9a", "#d8d0ba", "#3f6fae"], half = new T.SphereGeometry(.132, 20, 10, 0, TAU, 0, HALF), under = half.clone().rotateX(Math.PI), ringG = new T.TorusGeometry(.132, .008, 6, 24).rotateX(HALF), core = new T.IcosahedronGeometry(.055, 0), topM = new T.MeshPhysicalMaterial({ color: "#f4fbff", transparent: true, opacity: .34, roughness: .05, depthWrite: false });
  const N = 58, plainM = M("#fff", .32), parts = [[under, plainM, 0], [ringG, plainM, 0], [core, plainM, 2], [half, topM, -1]].map(([g, m, shift]) => { const o = new T.InstancedMesh(g, m, N); if (shift >= 0) for (let i = 0; i < N; i++) o.setColorAt(i, new T.Color(CAPS[(i * 5 + (i >> 2) + shift) % 6])); o.frustumCulled = false; o.raycast = () => {}; o.onBeforeRender = () => {}; GA.add(o); return o; });
  const caps = [...Array(N)].map(() => ({ p: new T.Vector3(rr(-.5, .5), rr(.2, 2.6), rr(-.36, .36)), v: new T.Vector3(), r: new T.Euler(R() * 6, R() * 6, R() * 6) })), BX = .69 - .132, BZ = .54 - .132, dl = new T.Vector3(), o3 = new T.Object3D();
  function pile(dt) { for (const c of caps) { c.v.y -= 7 * dt; c.v.multiplyScalar(.985); c.p.addScaledVector(c.v, dt); } for (let n = 0; n < 4; n++) { for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { dl.subVectors(caps[i].p, caps[j].p); const d = dl.length(); if (d < .268 && d > 1e-5) { dl.multiplyScalar((.268 - d) / d * .5); caps[i].p.add(dl); caps[j].p.sub(dl); caps[i].v.addScaledVector(dl, 3).multiplyScalar(.97); caps[j].v.addScaledVector(dl, -3).multiplyScalar(.97); } }
    for (const c of caps) { const p = c.p; if (p.y < .14) { p.y = .14; c.v.y *= -.1; } if (p.y > GH - .15) { p.y = GH - .15; c.v.y *= -.2; } if (Math.abs(p.x) > BX) { p.x = Math.sign(p.x) * BX; c.v.x *= -.3; } if (Math.abs(p.z) > BZ) { p.z = Math.sign(p.z) * BZ; c.v.z *= -.3; } } } }
  const put = () => { caps.forEach((c, i) => { o3.position.set(c.p.x, GY + c.p.y, c.p.z); o3.rotation.copy(c.r); o3.updateMatrix(); for (const m of parts) m.setMatrixAt(i, o3.matrix); }); for (const m of parts) m.instanceMatrix.needsUpdate = true; };
  for (let i = 0; i < 200; i++) pile(1 / 60); caps.forEach(c => c.v.set(0, 0, 0)); put(); for (const m of parts) { m.computeBoundingSphere(); m.frustumCulled = true; }
  let shaking = 0; tumble = dt => { if (shaking <= 0) return false; shaking -= dt; for (let n = 0; n < 2; n++) pile(Math.min(.02, dt / 2)); for (const c of caps) { c.r.x += c.v.y * dt * 3; c.r.z += c.v.x * dt * 3; } if (shaking <= 0) { if (caps.some(c => c.v.length() > .25)) shaking = .12; else caps.forEach(c => c.v.set(0, 0, 0)); } put(); return true; };
  // a tin of paint, which is what a color looks like when it comes out
  const tin = color => { const g = new T.Group(), met = M("#c4c8cc", .28, { metalness: .9 }), wet = M(color, .25); cyl(.3, .3, .5, met, 0, .25, 0, g, 48); cyl(.304, .304, .32, wet, 0, .24, 0, g, 48); for (const y of [.02, .49]) { const r = add(new T.TorusGeometry(.3, .014, 8, 48), met, 0, y, 0, g); r.rotation.x = HALF; } cyl(.27, .27, .02, wet, 0, .505, 0, g, 48); const h = add(new T.TorusGeometry(.31, .009, 8, 40, Math.PI), met, 0, .4, 0, g); h.rotation.x = .5; for (const [a, l] of [[.4, .2], [1.1, .12], [1.7, .26], [2.4, .15]]) { const d = rbox(.045, l, .02, .01, wet, Math.cos(a) * .305, .48 - l / 2, Math.sin(a) * .305, g); d.rotation.y = HALF - a; } return g; };
  const capsule = k => { const g = new T.Group(), m = M(CAPS[k % 6], .32), top = new T.Group(); add(under, m, 0, 0, 0, g); add(ringG, m, 0, 0, 0, g); add(half, topM, 0, 0, 0, top).castShadow = false; g.add(top); g.userData.top = top; return g; };
  let prize = null, turns = 0, shown = null; const away = () => { if (prize) S.remove(prize); prize = shown = null; wake(true); };
  turnPrize = (now, dt) => { if (!shown || calm) return false; shown.g.rotation.y += dt * .7; shown.item.userData.tick?.(now / 1000, dt); return shadows = true; };
  // what: a color, which comes out as a tin of paint, or a prize that knows how to build itself
  async function turn(what, on) {
    away(); const from = crank.rotation.z; for (let k = 0; k < 4; k++) { on.click(); if (!calm) { shaking = .5; caps.forEach(c => c.v.add(new T.Vector3(rr(-1, 1), rr(.2, 1.6), rr(-1, 1)))); } await tween(.3, q => { crank.rotation.z = from - (k + q) * HALF; }, q => 1 - (1 - q) ** 3); await tween(.07, () => {}); }
    const c = capsule(++turns); c.position.set(0, 1.36, .5); GA.add(c); on.thump(); await tween(.55, k => { c.position.set(0, 1.36 - Math.min(1, k * 1.6) * .11 + Math.abs(Math.sin(k * 9)) * .05 * (1 - k), .5 + k * .32); c.rotation.x = k * 5; }, k => k); await tween(.3, () => {});
    const w = new T.Vector3(), q = new T.Quaternion(); c.getWorldPosition(w); c.getWorldQuaternion(q); S.add(c); c.position.copy(w); c.quaternion.copy(q); const f = CAM.t.clone().sub(CAM.p).normalize(), side = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(), to = CAM.p.clone().addScaledVector(f, 2.3).addScaledVector(side, -.32).add(new T.Vector3(0, -.1, 0)), flat0 = new T.Quaternion();
    await tween(.75, k => { c.position.lerpVectors(w, to, k); c.position.y += Math.sin(k * Math.PI) * .25; c.quaternion.slerpQuaternions(q, flat0, k); c.scale.setScalar(1 + k * .9); }); await tween(.22, k => { c.rotation.z = Math.sin(k * 24) * .12 * (1 - k); }, k => k); on.open();
    const g = new T.Group(), thing = typeof what != "string", item = thing ? what.build() : tin(what); if (thing) item.scale.setScalar(what.held); item.position.y = thing ? -.3 : -.26; g.add(item); g.position.copy(to); g.rotation.set(thing ? 0 : -.42, Math.PI, 0); g.scale.setScalar(.01); S.add(g); prize = g;
    await tween(.7, k => { c.userData.top.position.y = k * .5; c.userData.top.rotation.z = k * 1.4; c.scale.setScalar(1.9 * (1.001 - k)); c.position.y = to.y - k * .35; g.scale.setScalar(.01 + k * .99); g.rotation.y = Math.PI + (1 - k) * 4; }); S.remove(c); if (thing) shown = { g, item };
  }
  seed = was; return { turn, away, tokens: n => { coins.forEach((c, i) => { c.visible = i < n; }); wake(true); } };
})();

size(); setName(shopName); light(night ? 1 : 0); [CAM.p, CAM.t].forEach((v, i) => v.set(...shot("room")[i]));
// what you'd see stepping out of the back room, for its doorway to show. In linear light, because that room does its own toning
function outlook() {
  const [p, t] = shot("out"), c = new T.PerspectiveCamera(84, innerWidth / innerHeight, .05, 60), h = low ? 300 : 900, w = Math.round(h * Math.min(2.4, Math.max(1, c.aspect))), r = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 }), data = new Uint16Array(w * h * 4);
  c.position.set(...p); c.lookAt(...t); c.aspect = w / h; c.updateProjectionMatrix(); c.updateMatrixWorld(); ren.shadowMap.needsUpdate = true; ren.setRenderTarget(r); ren.clear(); ren.render(S, c); ren.readRenderTargetPixels(r, 0, 0, w, h, data); ren.setRenderTarget(null); r.dispose(); wake(true);
  return { data, w, h, exposure: ren.toneMappingExposure, way: c.projectionMatrix.clone().multiply(new T.Matrix4().extractRotation(c.matrixWorldInverse)) };
}
// be somewhere at once, without the walk
function stand(v) { going++; view = v; const [p, t, f] = shot(v); CAM.p.set(...p); CAM.t.set(...t); CAM.f = f; wake(true); }
return { unlock, machine, outlook, stand, brush: () => brush(), paint, look: what => { facing = what; return goto("paint"); }, tvClock, setTapes, tapeOn, tapeSide, get tapeUp() { return sideUp; }, setCat, sees, get cat() { return reverb; }, setZines, zineBox, zineOut, rest: v => { resting = v; wake(!v); }, setBins, setCrates, setWall, setStack, setName, openDig, closeDig, moveDig, hold, reveal, letGo, playRecord, flipTo, needle, spinning, tvOn, takeOff, onlyTv: v => { tvOnly = v; wake(); }, ring, menuBox, menuUp: v => { menu.visible = v; wake(); }, goto, tap, settle, wake,
  night: v => { const a = mood; return tween(.7, k => light(k < .15 ? a : k < .25 ? 1 - a : k < .4 ? a : lerp(a, v ? 1 : 0, (k - .4) / .6)), k => k); },
  lava: v => { lavaPick = v; light(mood); }, rain: v => { raining = v; if (!v) flashAt = -1e9; paintWindow(performance.now(), 0, view == "window"); wake(); }, street, flash: () => { flashAt = performance.now(); wake(); }, incense: v => { burning = v; ember.visible = v; tween(v ? 1.2 : .6, k => smokeM.uniforms.amt.value = v ? k : 1 - k); }, hasSlot: id => slots.has(id), get view() { return view; }, get side() { return side; }, get stickers() { return S.children.flatMap(b => b.children?.filter(c => c.material === stickM).map(c => stickG.indexOf(c.geometry)) || []); }, get flyers() { return FLYERS.map(f => S.children.filter(o => o.material === f).length); }, spot: (what, id) => { const s = slots.get(id) || digging?.slot, B = new T.Box3(); if (what == "bin" && s) B.set(new T.Vector3(s.x - .7, s.y - 1.5, s.z - 1.2), new T.Vector3(s.x + .7, s.y + 1.15, s.z + 1.25)); else if (what == "dig" && s) B.set(new T.Vector3(s.x - .62, s.y, s.z + s.dz - .5), new T.Vector3(s.x + .62, s.y + 1.25, s.z + s.dz + .3)); else if (what == "player") B.set(new T.Vector3(5.92, 2.14, .82), new T.Vector3(7.95, 2.5, 2.25)); else if (what == "bell") B.setFromObject(bell).expandByScalar(.06); else if (what == "tape") B.setFromObject(walk).expandByScalar(.05); else if (what == "machine" && view == "back" && !moving) B.set(new T.Vector3(.65, .25, BACKZ - 1.5), new T.Vector3(2.95, 4.95, BACKZ - .2)); else return null;
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9; if (what == "player") for (const [X, Y] of corners() || []) { l = Math.min(l, X - 14); r = Math.max(r, X + 40); t = Math.min(t, Y - 24); } for (let i = 0; i < 8; i++) { const v = new T.Vector3(i & 1 ? B.max.x : B.min.x, i & 2 ? B.max.y : B.min.y, i & 4 ? B.max.z : B.min.z).project(cam); if (v.z > 1) return null; const X = (v.x + 1) / 2 * innerWidth, Y = (1 - v.y) / 2 * innerHeight; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y); } return { left: l, top: t, width: r - l, height: b - t }; }, at: (x, y) => under({ clientX: x, clientY: y })?.type, get bellAt() { const p = bell.getWorldPosition(new T.Vector3()); p.y += .15; p.project(cam); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }, get gap() { const v = p => (p.project(cam).x + 1) / 2 * innerWidth; onPlate.g.updateMatrixWorld(); return Math.min(...corners().map(c => c[0])) - Math.max(...[0, 1].map(y => v(onPlate.g.localToWorld(new T.Vector3(.5, y, 0))))); }, get plateRec() { return onPlate?.rec; }, get heldRec() { return held?.rec; } };
}
