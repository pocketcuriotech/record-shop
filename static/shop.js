// The 3D shop: room, bins, crates, turntable and every animation. Knows nothing about
// where music comes from; app.js tells it what to show and listens through `on`.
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
const W = 18, D = 15, H = 6.1, RUG = ["#a8481f", "#e0a030", "#5a3a1c"];
const wood = rx => tex(1024, 512, (g, w, h) => { for (let x = 0; x < 16; x++) { g.fillStyle = pick(["#8d5c33", "#80502b", "#96653a", "#875730"]); g.fillRect(x * 64, 0, 64, h); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(50,22,6,${rr(.05, .25)})`; g.lineWidth = rr(.5, 2); const X = x * 64 + R() * 64; g.beginPath(); g.moveTo(X, 0); g.bezierCurveTo(X + rr(-7, 7), h * .3, X + rr(-7, 7), h * .7, X, h); g.stroke(); } g.fillStyle = "rgba(25,10,3,.75)"; g.fillRect(x * 64, 0, 4, h); } }, [rx, 1]);
for (const [w, x, z, ry] of [[W, 0, -D / 2, 0], [D, -W / 2, 0, HALF], [D, W / 2, 0, -HALF]]) plane(w, H, M("#fff", .85, { map: wood(w / 12) }), x, H / 2, z, ry);
const flat = (w, d, m, x, y, z) => { const o = add(new T.PlaneGeometry(w, d), m, x, y, z); o.rotation.x = -HALF; o.castShadow = false; return o; };
flat(W, D, M("#fff", .95, { map: tex(1024, 1024, (g, w, h) => { g.fillStyle = "#7d5a34"; g.fillRect(0, 0, w, h); speck(g, w, h, 60000, .22); }) }), 0, 0, 0);
flat(11.4, 4.2, paper(tex(1140, 420, (g, w, h) => { const [a, b, c] = RUG; g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; g.lineWidth = 12; g.strokeRect(22, 22, w - 44, h - 44); g.lineWidth = 4; g.strokeRect(44, 44, w - 88, h - 88); for (let y = 0; y < 4; y++) for (let x = 0; x < 13; x++) { const X = 102 + x * 78, Y = 90 + y * 80; g.fillStyle = (x + y) % 2 ? c : b; g.beginPath(); g.moveTo(X, Y - 32); g.lineTo(X + 32, Y); g.lineTo(X, Y + 32); g.lineTo(X - 32, Y); g.fill(); g.fillStyle = a; g.fillRect(X - 8, Y - 8, 16, 16); } speck(g, w, h, 40000, .2); }), .1), -.4, .012, 3.0);
const joist = M("#5c3a20", .9); for (let i = 0; i < 9; i++) box(.22, .5, D, joist, -8 + i * 2, H - .1, 0); box(W, .1, D, M("#1c1714", 1), 0, H + .3, 0);
const metal = M("#a9adb0", .42, { metalness: .75 }); box(W, .62, 1.15, metal, 0, H - .68, -3.6); for (let i = 0; i < 7; i++) box(.07, .7, 1.23, metal, -7.5 + i * 2.5, H - .68, -3.6);
cyl(.09, .09, W, M("#a05a35", .4, { metalness: .7 }), 0, H - .5, -6.9).rotation.z = HALF;
plane(3.4, .42, paper(tex(680, 84, (g, w, h) => { g.fillStyle = "#e8d23a"; g.fillRect(0, 0, w, h); g.fillStyle = "#161616"; g.font = "54px Marker"; g.textAlign = "center"; g.fillText("mind your head!", w / 2, 60); })), .4, H - .68, -3.01, 0, -.012);
const signC = canvasOf(1640, 300, () => {}), signT = texOf(signC), sign = hit(plane(8.2, 1.5, paper(signT, .75), -1.2, 4.38, -7.44), "sign");
function setName(name) {
  const g = signC.getContext("2d"), w = 1640; g.clearRect(0, 0, w, 300); g.textAlign = "center"; let z = 214; do g.font = `${z -= 4}px Anton`; while (g.measureText(name).width > w - 60 && z > 40);
  g.fillStyle = "rgba(0,0,0,.5)"; g.fillText(name, w / 2 + 8, 194); g.fillStyle = "#f3e3b8"; g.fillText(name, w / 2, 186); g.font = "60px Marker"; g.fillStyle = "#ffb347"; g.fillText("new, used and slightly warped", w / 2, 276); signT.needsUpdate = true; wake();
}
const NEON = ["#fff04a", "#ff6fae", "#7dff70", "#ff9a3c", "#6fd8ff", "#f4f1e6", "#f4f1e6"], GIGS = ["PAPER TIGERS", "NIGHT BUS", "HONEY STATIC", "GLASS WEATHER", "ORBIT CHOIR", "BASEMENT SEA", "THE LOW TIDES"];
const FL = [...Array(14)].map((_, i) => paper(tex(256, 340, (g, w, h) => {
  g.fillStyle = NEON[i % 7]; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = "#141414"; g.textAlign = "center"; const n = GIGS[i * 3 % 7];
  if (i % 3 == 0) { g.font = "58px Anton"; g.fillText(n, w / 2, 72, 230); g.fillRect(24, 92, 208, 140); g.fillStyle = NEON[i % 7]; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(50 + k * 26, 162 + Math.sin(k * 1.3 + i) * 38, 12, 0, 7); g.fill(); } g.fillStyle = "#141414"; g.font = "24px Elite"; g.fillText("all ages  $5", w / 2, 270); g.fillText("fri nov 13", w / 2, 304); }
  else if (i % 3 == 1) { g.font = "44px Dirt"; g.fillText(n, w / 2, 310, 235); g.lineWidth = 9; for (let r = 0; r < 5; r++) { g.beginPath(); g.arc(w / 2, 140, 18 + r * 24, 0, 7); g.stroke(); } }
  else { g.font = "38px Marker"; g.fillText("DRUMMER", w / 2, 60); g.fillText("WANTED", w / 2, 104); g.font = "20px Elite"; ["must own drums", "no jazz fusion", "practice thurs", "ask at counter"].forEach((s, k) => g.fillText(s, w / 2, 150 + k * 34)); for (let k = 0; k < 7; k++) g.fillRect(k * 37, 284, 2, 56); }
  g.fillStyle = "rgba(255,255,240,.5)"; g.fillRect(w / 2 - 24, 0, 48, 18); speck(g, w, h, 500, .2);
}), .35));
for (let i = 0; i < 18; i++) plane(.72, .96, FL[i % 14], -8.96 + i * .003, rr(2.5, 4.9), -5 + rr(-.8, .6) + Math.floor(i / 3) * .92 + (i % 3) * .1, HALF, rr(-.12, .12));
for (let i = 0; i < 8; i++) plane(.62, .84, FL[(i * 4 + 1) % 14], 3.75 + (i % 4) * .72 + rr(-.05, .05), 3.0 + Math.floor(i / 4) * .95 + rr(-.08, .08), -7.47 + i * .003, 0, rr(-.1, .1));
box(8.4, .07, .22, joist, -1.2, 2.62, -7.36);
// The window up at street level. In the rain it is redrawn as an animation.
const WW = 512, WH = 256, winC = canvasOf(WW, WH, () => {}), winT = texOf(winC), storm = new T.PointLight("#c3d3ff", 0, 15); let raining = false, flashAt = -1e9;
const drops = [...Array(46)].map(() => ({ x: R() * WW, y: R() * WH, v: rr(420, 720), l: rr(14, 34) })), beads = [...Array(26)].map(() => ({ x: R() * WW, y: R() * WH, v: rr(4, 46), r: rr(1.4, 3.4) })), rings = [...Array(9)].map((_, i) => ({ x: R() * WW, p: i / 9 }));
const grass = [...Array(48)].map((_, i) => [i * 11, rr(188, 204)]);
function paintWindow(now, dt, f) {
  const c = winC.getContext("2d"), q = c.createLinearGradient(0, 0, 0, WH), sky = (a, b) => "#" + new T.Color(a).lerp(new T.Color(b), f).getHexString(); q.addColorStop(0, sky(raining ? "#0c1526" : "#142247", "#93a9dc")); q.addColorStop(1, sky(raining ? "#25364f" : "#3f5b9c", "#d5e0ff")); c.fillStyle = q; c.fillRect(0, 0, WW, WH);
  const h = c.createRadialGradient(412, 52, 2, 412, 52, raining ? 120 : 46); h.addColorStop(0, "rgba(255,206,122,.8)"); h.addColorStop(.18, "rgba(255,190,100,.32)"); h.addColorStop(1, "rgba(255,190,100,0)"); c.fillStyle = h; c.fillRect(0, 0, WW, WH); c.fillStyle = "#ffdf9e"; c.beginPath(); c.arc(412, 52, 14, 0, 7); c.fill(); c.fillStyle = "#0b0f1a"; c.fillRect(409, 66, 6, 140);
  if (raining) { c.strokeStyle = "rgba(190,210,245,.42)"; c.lineWidth = 1.6; c.beginPath(); for (const d of drops) { d.y += d.v * dt; if (d.y > WH) { d.y = -d.l; d.x = Math.random() * WW; } c.moveTo(d.x, d.y); c.lineTo(d.x - d.l * .16, d.y + d.l); } c.stroke(); }
  c.fillStyle = "#090c16"; c.fillRect(0, 212, WW, 44); for (const x of [108, 164]) { c.fillRect(x, 0, 32, 192); c.beginPath(); c.roundRect(x - 5, 178, 66, 38, 11); c.fill(); } for (const [x, y] of grass) c.fillRect(x, y, 2.4, 30);
  if (raining) {
    c.fillStyle = "rgba(255,196,110,.16)"; c.fillRect(330, 216, 160, 26); c.lineWidth = 1.4; for (const r of rings) { r.p += dt * 1.3; if (r.p > 1) { r.p = 0; r.x = Math.random() * WW; } c.strokeStyle = `rgba(190,210,245,${.5 * (1 - r.p)})`; c.beginPath(); c.ellipse(r.x, 232, 3 + r.p * 17, 1 + r.p * 4, 0, 0, 7); c.stroke(); }
    for (const b of beads) { b.y += b.v * dt * (Math.sin(now / 900 + b.x) > .2 ? 1.6 : .15); if (b.y > WH + 6) { b.y = -6; b.x = Math.random() * WW; } c.fillStyle = "rgba(205,222,255,.13)"; c.fillRect(b.x - b.r * .35, b.y - 26, b.r * .7, 26); c.fillStyle = "rgba(225,235,255,.55)"; c.beginPath(); c.ellipse(b.x, b.y, b.r, b.r * 1.35, 0, 0, 7); c.fill(); }
  }
  winT.needsUpdate = true;
}
const win = new T.Group(); win.position.set(7.35, 4.35, -7.44); S.add(win); { const f = M("#dcd4c0", .8); box(2.7, 1.42, .1, f, 0, 0, 0, win); plane(2.44, 1.18, new T.MeshBasicMaterial({ map: winT }), 0, 0, .06, 0, 0, win); box(.06, 1.2, .05, f, 0, 0, .09, win); box(2.44, .05, .05, f, 0, .02, .09, win); box(2.9, .09, .26, f, 0, -.74, .1, win); } hit(win, "window"); paintWindow(0, 0, 0); storm.position.set(7.2, 4.4, -6.3); S.add(storm);
{ const m = M("#7a5a3a", .85); for (let i = 0; i < 9; i++) box(1.9, .12, .62, m, -7.9, .5 + i * .62, -1.8 - i * .55); for (const x of [-8.85, -6.95]) box(.1, .34, 8.2, m, x, 2.75, -3.9).rotation.x = .845; }

/* ---------- bins ---------- */
const slots = new Map(), fill = [...Array(12)].map(() => []);
const ply = M("#fff", .75, { map: tex(512, 256, (g, w, h) => { g.fillStyle = "#c99a62"; g.fillRect(0, 0, w, h); for (let i = 0; i < 150; i++) { g.strokeStyle = `rgba(90,45,15,${rr(.03, .16)})`; g.lineWidth = rr(.6, 2.5); const y = R() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rr(-14, 14), w * .6, y + rr(-14, 14), w, y); g.stroke(); } speck(g, w, h, 600, .1); }) });
const tag = (s, c = "#e9dcc0") => paper(tex(400, 130, (g) => { g.fillStyle = c; g.beginPath(); g.moveTo(6, 10); for (let x = 6; x < 394; x += 16) g.lineTo(x, rr(4, 12)); for (let y = 8; y < 122; y += 14) g.lineTo(rr(388, 396), y); for (let x = 394; x > 6; x -= 16) g.lineTo(x, rr(118, 126)); g.fill(); g.fillStyle = "#1b1a18"; g.textAlign = "center"; g.font = "58px Marker"; if (g.measureText(s).width < 372) return g.fillText(s, 200, 86); g.font = "46px Marker"; const l = wrap(g, s, 350).slice(0, 2); l.length < 2 ? g.fillText(s, 200, 82, 366) : l.forEach((x, i) => g.fillText(x, 200, 56 + i * 50, 366)); }), .2);
const STICK = ["#e23b2e", "#f7d02c", "#2d9cdb", "#f4f1e6", "#38a169", "#ff6fae"], sideG = () => { const s = new T.Shape([[-1.12, 0], [1.12, 0], [1.12, .34], [.5, .5], [-1.12, .92]].map(p => new T.Vector2(...p))); return new T.ExtrudeGeometry(s, { depth: .06, bevelEnabled: false }); };
let nBin = 0; const dummy = new T.Object3D();
function bin(id, name, x, z, c) {
  const g = new T.Group(), y = 1.45; g.position.set(x, 0, z); S.add(g);
  box(1.3, .08, 2.3, ply, 0, y, 0, g); box(1.3, 1.4, .07, ply, 0, .72, 1.08, g); for (const s of [-.62, .62]) { box(.07, 1.4, 2.2, ply, s, .72, 0, g); const m = add(sideG(), ply, s + .03, y + .02, 0, g); m.rotation.y = -HALF; }
  box(1.3, .34, .07, ply, 0, y + .2, 1.12, g); box(1.3, .95, .07, ply, 0, y + .45, -1.12, g);
  plane(1.12, .36, tag(name, c), 0, y + .12, 1.165, 0, rr(-.03, .03), g);
  for (let i = 0; i < 3; i++) { const r = rr(.09, .17), m = add(i % 2 ? new T.CircleGeometry(r, 24) : new T.PlaneGeometry(r * 2.4, r * 1.5), M(pick(STICK), .5), -.36 + i * .36 + rr(-.08, .08), rr(.35, 1.1), 1.12, g); m.rotation.z = rr(-.5, .5); add(new T.PlaneGeometry(r * 1.3, r * .3), M("#141414"), m.position.x, m.position.y, 1.123, g).rotation.z = m.rotation.z; }
  const slot = { id, x, y: y + .05, z, dz: 0, items: [] }; slots.set(id, hit(g, "bin", id) && slot);
  const hb = new T.Mesh(new T.BoxGeometry(1.3, 2.7, 2.4), new T.MeshBasicMaterial({ visible: false })); hb.position.y = 1.35; g.add(hb); hit(hb, "bin", id);
  nBin++; for (let i = 0; i < 17; i++) { const k = i ? Math.floor(R() * 12) : nBin * 5 % 12; dummy.position.set(x + rr(-.03, .03), y + .05 + rr(0, .02), z + .72 - i * .098); dummy.rotation.set(-.2 + rr(-.03, .03), 0, 0); dummy.updateMatrix(); slot.items.push([k, fill[k].push(dummy.matrix.clone()) - 1]); }
}
let fillers = [], binGs = [];
const fillMats = fill.map((_, k) => [edgeM, M("#fff", .55, { map: tex(256, 256, (g, w) => { abstract(g, w, k); wear(g, w); }) }), backM]);
const FRONT = 6;                       // 6 bins and the clerk's in front, 8 along the back wall
function setBins(bins) {
  for (const g of binGs) { S.remove(g); slots.delete(g.userData.id); g.traverse(o => { if (!o.geometry) return; o.geometry.dispose(); const i = glow.findIndex(x => x[0] === o.material); if (i >= 0) { glow.splice(i, 1); o.material.map.dispose(); o.material.dispose(); } }); }
  for (const o of fillers) { S.remove(o); o.dispose(); } binGs = []; fill.forEach(l => l.length = 0); nBin = 0;
  const put = (id, name, x, z, c) => { bin(id, name, x, z, c); const g = S.children.at(-1); g.userData.id = id; binGs.push(g); };
  bins.slice(0, FRONT).forEach((b, i) => put(b.id, b.name, -4.35 + i * 1.42, -.6)); put("clerk", "Clerk's pulls", -4.35 + FRONT * 1.42, -.6, "#ffe04a");
  bins.slice(FRONT, FRONT + 8).forEach((b, i) => put(b.id, b.name, -5.6 + i * 1.42, -5.9));
  fillers = fill.map((ms, k) => { const o = new T.InstancedMesh(sleeveG, fillMats[k], ms.length || 1); o.count = ms.length; ms.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.raycast = () => {}; S.add(o); return o; }); light(mood);
  wake(true);
}
const ZERO = new T.Matrix4().makeScale(0, 0, 0);
function showFill(slot, show) { if (slot.meshes) slot.meshes.forEach(m => m.visible = show); for (const [k, i] of slot.items || []) { fillers[k].setMatrixAt(i, show ? fill[k][i] : ZERO); fillers[k].instanceMatrix.needsUpdate = true; } }

/* ---------- your milk crates ---------- */
const CC = ["#d23a2a", "#2356b8", "#e8b51e", "#2c8f58", "#e8702a", "#8a4fb0"]; let crateGs = [];
const crateLabel = new Map();
function setCrates(crates) {
  for (const g of crateGs) { S.remove(g); slots.delete("crate:" + g.userData.id); g.traverse(o => { if (o.geometry && o.geometry !== sleeveG) o.geometry.dispose(); }); }
  crateGs = crates.slice(0, 6).map((c, n) => {
    const g = new T.Group(), y = .42; g.userData.id = c.id; g.position.set(-4.7 + n * 1.7, 0, 2.35 + (n % 2) * .12); S.add(g); const m = M(CC[n], .5);
    box(1.3, .06, 1.8, m, 0, y - .06, 0, g);
    for (const s of [-1, 1]) { for (const h of [.05, .38, .74]) { box(1.34, h > .7 ? .12 : .06, .05, m, 0, h, s * .9, g); box(.05, h > .7 ? .12 : .06, 1.84, m, s * .65, h, 0, g); } for (let k = 0; k < 7; k++) box(.05, .75, .05, m, -.65 + k * .2166, .39, s * .9, g); for (let k = 0; k < 9; k++) box(.05, .75, .05, m, s * .65, .39, -.9 + k * .225, g); }
    const key = c.name; if (!crateLabel.has(key)) crateLabel.set(key, tag(key, "#f6efdc")); plane(1.0, .32, crateLabel.get(key), 0, .44, .935, 0, rr(-.03, .03), g);
    const meshes = c.records.slice(0, 9).map((r, i) => { const s = sleeve(r, g); s.position.set(rr(-.03, .03), y, .42 - i * .12); s.rotation.x = -.16; return s; });
    const hb = new T.Mesh(new T.BoxGeometry(1.4, 1.5, 1.9), new T.MeshBasicMaterial({ visible: false })); hb.position.y = .75; g.add(hb); hit(g, "crate", c.id);
    const slot = { id: "crate:" + c.id, x: g.position.x, y, z: g.position.z, dz: -.22, meshes }; slots.set(slot.id, slot); if (digging?.slot.id === slot.id) { digging.slot = slot; showFill(slot, false); }
    return g;
  }); wake(true);
}
let wallS = [];
function setWall(recs) { wallS.forEach(s => S.remove(s)); wallS = recs.slice(0, 8).map((r, i) => { const s = sleeve(r); s.position.set(-4.8 + i * 1.03, 2.66, -7.3); s.rotation.x = -.1; return s; }); while (wallS.length < 8) { const i = wallS.length, m = new T.Mesh(sleeveG, fillMats[[3, 9, 0, 4, 7, 1, 11, 2][i]]); m.position.set(-4.8 + i * 1.03, 2.66, -7.3); m.rotation.x = -.1; S.add(m); wallS.push(m); } wake(true); }

/* ---------- counter, turntable, TV ---------- */
rbox(2.3, 2.0, 8.2, .04, ply, 7.35, 1.0, -.9); rbox(2.5, .14, 8.4, .05, M("#6d3d1e", .35), 7.35, 2.07, -.9);
for (let i = 0; i < 7; i++) plane(.62, .84, FL[(i * 5 + 2) % 14], 6.19, 1.15 + rr(-.15, .15), 2.6 - i * 1.05, -HALF, rr(-.1, .1));
const TT = new T.Group(); TT.position.set(7.05, 2.14, 1.05); S.add(TT);
rbox(1.75, .26, 1.4, .04, M("#8d9196", .42, { metalness: .7 }), 0, .17, 0, TT); for (const a of [-.75, .75]) for (const b of [-.55, .55]) cyl(.09, .11, .08, M("#111"), a, .03, b, TT);
const platter = new T.Group(); platter.position.set(-.2, 0, 0); TT.add(platter); cyl(.55, .55, .06, M("#8f9296", .25, { metalness: .9 }), 0, .33, 0, platter, 64); cyl(.52, .52, .02, M("#1d1d20", 1), 0, .365, 0, platter, 64); cyl(.012, .012, .1, M("#ddd", .2, { metalness: 1 }), 0, .41, 0, platter);
cyl(.15, .16, .1, M("#2a2b2e", .4), .62, .34, -.42, TT); box(.05, .02, .62, M("#3a3b3e", .6), .74, .31, .32, TT); box(.11, .05, .06, M("#e8e8e8", .4), .74, .33, .24, TT); cyl(.07, .07, .03, M("#2b2c2f", .4), -.76, .315, .55, TT);
const led = cyl(.02, .02, .06, new T.MeshBasicMaterial({ color: "#3a0f08" }), -.6, .33, .6, TT);
hit(TT, "player");
const arm = new T.Group(), chrome = M("#e6e6e6", .18, { metalness: 1 }), AL = .95; arm.position.set(.62, .5, -.42); arm.rotation.order = "YXZ"; TT.add(arm); hit(arm, "player");
add(new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0, 0, -.2), new T.Vector3(0, 0, 0), new T.Vector3(.035, 0, .45), new T.Vector3(.02, -.015, .75), new T.Vector3(0, -.06, AL)]), 40, .017, 10), chrome, 0, 0, 0, arm); cyl(.05, .05, .2, chrome, 0, -.05, 0, arm); cyl(.065, .065, .13, chrome, 0, 0, -.2, arm).rotation.x = HALF; rbox(.07, .05, .16, .015, M("#17171a", .4), 0, -.07, AL, arm);
const CD = Math.hypot(.82, .42), PC = -Math.atan2(.82, .42), armAt = rho => PC + Math.acos((AL * AL + CD * CD - rho * rho) / (2 * AL * CD)), REST = .1; arm.rotation.set(-.05, REST, 0);
const TV = new T.Group(); TV.scale.setScalar(.95); TV.position.set(8.3, 2.14, -1.0); TV.rotation.y = -.3; S.add(TV);
rbox(1.6, .3, 1.1, .03, M("#1d1d20", .45), 0, .16, 0, TV); plane(.42, .12, new T.MeshBasicMaterial({ map: tex(168, 48, g => { g.fillStyle = "#04140c"; g.fillRect(0, 0, 168, 48); g.fillStyle = "#4dffb0"; g.font = "40px Anton"; g.fillText("12:00", 42, 41); }) }), .42, .18, .552, 0, 0, TV);
rbox(1.75, 1.42, 1.2, .09, M("#c9bfa6", .55), 0, 1.03, 0, TV); rbox(1.2, 1, .7, .12, M("#c9bfa6", .55), 0, 1.01, -.75, TV);
const SW = 1.36, SH = 1.02, idle = new T.MeshBasicMaterial({ map: tex(400, 300, (g, w, h) => { ["#c9c9c9", "#c7c12f", "#35bfc0", "#35bf3a", "#bd3abf", "#bd2f2c", "#2f35bd"].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 7, 0, w / 7 + 1, h * .72); }); g.fillStyle = "#111"; g.fillRect(0, h * .72, w, h); g.fillStyle = "#f4f1e6"; g.font = "30px Anton"; g.textAlign = "center"; g.fillText("PUT A RECORD ON", w / 2, h * .9); g.fillStyle = "rgba(0,0,0,.2)"; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.5); }) });
const screen = plane(SW, SH, idle, -.12, 1.07, .612, 0, 0, TV), dark = new T.MeshBasicMaterial({ color: "#34406e" }); rbox(SW + .1, SH + .1, .04, .04, M("#141414", .3), -.12, 1.07, .585, TV);
for (let i = 0; i < 3; i++) cyl(.05, .05, .04, M("#6a5f4a", .4), .72, 1.4 - i * .2, .61, TV).rotation.x = HALF; for (const a of [-1, 1]) cyl(.012, .012, 1.1, M("#ddd", .2, { metalness: 1 }), a * .38, 2.2, -.1, TV).rotation.z = -a * .5; hit(TV, "player");
const tvL = new T.PointLight("#ff8fb0", .6, 6); tvL.position.set(0, 1, 1.4); TV.add(tvL);
{ const m = M("#b98a3a", .3, { metalness: .8 }), x = 6.45, z = -1.75; cyl(.12, .2, .32, m, x, 2.3, z); cyl(.04, .1, .16, m, x, 3.26, z); }
const lavaM = new T.MeshStandardMaterial({ color: "#ff5a2a", emissive: "#ff5a2a", emissiveIntensity: .75, transparent: true, opacity: .75 }); cyl(.09, .17, .72, lavaM, 6.45, 2.82, -1.75).castShadow = false;
const blobs = [.08, .06, .09, .04].map((r, i) => { const b = add(new T.SphereGeometry(r, 20, 20), new T.MeshBasicMaterial({ color: "#ffd9a0" }), 6.45 + rr(-.03, .03), 2.58 + i * .16, -1.75); b.castShadow = false; return b; });
const flames = [], candle = new T.PointLight("#ffb060", 2.4, 4.5); candle.position.set(7.15, 3.0, -2.75); S.add(candle);
const flameG = new T.LatheGeometry([[0, 0], [.022, .02], [.03, .05], [.02, .1], [.008, .145], [0, .165]].map(p => new T.Vector2(...p)), 14), flameM = new T.MeshBasicMaterial({ color: new T.Color("#ffc35a").multiplyScalar(2) });
const flame = (x, y, z, k) => { const f = new T.Mesh(flameG, flameM); f.position.set(x, y, z); f.scale.setScalar(k); f.userData.k = k; S.add(f); return f; };
// the altar behind the TV: cloth, a seated Buddha on a riser, incense, candles and offerings
const gold = M("#c8922e", .34, { metalness: .82 }), oldGold = M("#8a5f1f", .45, { metalness: .75 }), AY = 2.15;
{
  const cloth = (w, h, fringe) => tex(w, h, (g) => { g.clearRect(0, 0, w, h); const b = fringe ? h - 46 : h; g.fillStyle = "#7a1626"; g.fillRect(0, 0, w, b); g.fillStyle = "#e0a030"; g.strokeStyle = "#e0a030"; g.lineWidth = 7; if (fringe) { g.fillRect(0, b - 30, w, 6); g.fillRect(0, b - 14, w, 10); for (let x = 3; x < w; x += 9) g.fillRect(x, b, 4, 30 + (x * 7) % 14); } else { g.strokeRect(16, 16, w - 32, h - 32); g.lineWidth = 3; g.strokeRect(32, 32, w - 64, h - 64); }
    g.globalAlpha = .85; for (let y = fringe ? 40 : 84; y < b - 50; y += 74) for (let x = 78; x < w - 50; x += 74) { g.save(); g.translate(x + (Math.round(y / 74) % 2 ? 37 : 0), y); if (x + 60 < w) for (let p = 0; p < 8; p++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -12, 3.6, 9, 0, 0, 7); g.fill(); } g.restore(); } g.globalAlpha = 1; speck(g, w, b, 5000, .12); });
  const top = flat(2.5, 2.25, M("#fff", .95, { map: cloth(640, 576) }), 7.35, AY + .004, -3.2); top.receiveShadow = true;
  const drape = plane(2.25, .62, M("#fff", .95, { map: cloth(640, 176, true), transparent: true, side: T.DoubleSide }), 6.085, AY - .3, -3.2, -HALF); drape.castShadow = false;
  rbox(1.16, .26, .86, .03, M("#5a2d18", .45), 7.74, AY + .13, -3.25).rotation.y = -.36; rbox(.96, .3, .7, .03, M("#6d3a20", .45), 7.74, AY + .41, -3.25).rotation.y = -.36; rbox(.9, .04, .64, .02, M("#c23b2a", .9), 7.74, AY + .57, -3.25).rotation.y = -.36;
  const B = new T.Group(); B.position.set(7.74, AY + .59, -3.25); B.rotation.y = -.36; B.scale.setScalar(.9); S.add(B);
  const ball = (x, y, z, a, b, c, m = gold, p = B) => { const o = add(new T.SphereGeometry(1, 28, 20), m, x, y, z, p); o.scale.set(a, b, c); return o; }, tube = (pts, rad, m = gold) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 28, rad, 10), m, 0, 0, 0, B);
  cyl(.4, .43, .07, oldGold, 0, .035, 0, B, 40); for (const [n, rad, y, tilt, off] of [[16, .4, .1, .75, 0], [16, .35, .15, .45, .5]]) for (let k = 0; k < n; k++) { const h = new T.Group(); h.rotation.y = (k + off) / n * Math.PI * 2; B.add(h); ball(0, y, rad, .075, .085, .028, gold, h).rotation.x = tilt; } cyl(.35, .37, .1, oldGold, 0, .14, 0, B, 40);
  ball(0, .27, .02, .36, .1, .25); for (const x of [-1, 1]) { ball(x * .29, .265, .1, .14, .085, .15); ball(x * .11, .31, .2, .13, .04, .06).rotation.y = x * .35; tube([[x * .22, .7, 0], [x * .315, .56, .02], [x * .3, .43, .1], [x * .13, .36, .22], [x * .02, .355, .25]], .055); ball(x * .225, .7, 0, .085, .08, .08); ball(x * .128, .885, -.005, .022, .068, .03); }
  const body = add(new T.LatheGeometry([[0, .25], [.24, .27], [.215, .38], [.2, .47], [.235, .6], [.245, .68], [.17, .745], [.07, .775], [.062, .84], [0, .84]].map(p => new T.Vector2(...p)), 40), gold, 0, 0, 0, B); body.scale.z = .72; ball(0, .36, .25, .1, .03, .055);
  tube([[-.2, .755, -.02], [-.12, .7, .13], [.02, .57, .175], [.17, .44, .15], [.225, .36, .07]], .022, oldGold); tube([[-.235, .74, -.02], [-.17, .66, .13], [-.03, .52, .165], [.1, .4, .165]], .016, oldGold);
  ball(0, .925, .012, .125, .152, .13); ball(0, .975, -.018, .134, .122, .134, oldGold); ball(0, 1.095, -.02, .062, .06, .062, oldGold); ball(0, 1.16, -.02, .02, .026, .02);
  for (const x of [-1, 1]) { const e = add(new T.TorusGeometry(.028, .0045, 6, 14, Math.PI), M("#3a2408", .7), x * .048, .932, .131, B); e.rotation.z = Math.PI; e.castShadow = false; } ball(0, .905, .142, .013, .026, .014); ball(0, .862, .127, .03, .008, .008, oldGold); ball(0, .965, .138, .008, .008, .006, M("#c8322a", .5)); add(new T.TorusGeometry(.255, .014, 10, 60), gold, 0, .95, -.12, B); 
  // offerings and company
  const brass = M("#b58a3c", .3, { metalness: .85 }), bowl = (x, z, rad, m) => { const o = add(new T.LatheGeometry([[0, .02], [.55, .02], [.6, 0], [.62, .05], [.9, .3], [1, .62], [.95, .62], [.84, .32], [.5, .12], [0, .1]].map(p => new T.Vector2(p[0] * rad, p[1] * rad)), 36), m, x, AY, z); return o; };
  bowl(6.72, -3.0, .24, M("#2f6f73", .3)); const peel = M("#f0841e", .6), leaf = M("#3d7a34", .7); for (const [x, y, z] of [[-.09, .16, .04], [.09, .16, .05], [0, .16, -.1], [0, .3, 0]]) { const o = add(new T.SphereGeometry(.098, 20, 16), peel, 6.72 + x, AY + y, -3.0 + z); o.scale.y = .88; } { const l = add(new T.SphereGeometry(.05, 12, 8), leaf, 6.76, AY + .4, -3.0); l.scale.set(1, .15, .5); l.rotation.z = .3; }
  const wax = M("#f3e6c8", .6, { emissive: "#ff9a3c", emissiveIntensity: .22 }); for (const [x, z, h] of [[6.62, -3.72, .42], [7.12, -3.98, .56]]) { cyl(.06, .13, .09, brass, x, AY + .045, z); cyl(.11, .06, .03, brass, x, AY + .1, z); cyl(.045, .048, h, wax, x, AY + .11 + h / 2, z); flames.push(flame(x, AY + .11 + h, z, 1)); }
  for (const [x, z] of [[7.42, -2.38], [7.9, -2.4]]) { cyl(.08, .07, .06, M("#a83a4a", .25, { transparent: true, opacity: .85 }), x, AY + .035, z); flames.push(flame(x, AY + .055, z, .7)); }
  add(new T.LatheGeometry([[0, 0], [.09, 0], [.13, .08], [.12, .2], [.055, .32], [.07, .38], [.06, .38], [.045, .32], [0, .3]].map(p => new T.Vector2(...p)), 28), M("#dfe5ea", .25), 8.38, AY, -2.45); [["#ff9a1f", -.07, .62, .05], ["#ffb52e", .08, .7, -.03], ["#f0588a", 0, .55, .12], ["#ff9a1f", .02, .8, .02]].forEach(([c, x, y, z]) => { const p0 = [8.38, AY + .34, -2.45], stem = new T.CatmullRomCurve3([new T.Vector3(...p0), new T.Vector3(p0[0] + x * .4, AY + y * .75, p0[2] + z * .4), new T.Vector3(p0[0] + x, AY + y, p0[2] + z)]); add(new T.TubeGeometry(stem, 8, .008, 6), leaf); const m = M(c, .8); for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 9; k++) { const o = add(new T.SphereGeometry(.03, 8, 6), m, p0[0] + x + Math.cos(k * .7 + ring) * (.055 - ring * .02), AY + y + ring * .022, p0[2] + z + Math.sin(k * .7 + ring) * (.055 - ring * .02)); o.castShadow = false; } });
  { const c = cyl(.19, .2, .08, M("#2b3f73", .95), 7.42, AY + .045, -3.95); c.scale.z = 1; bowl(7.42, -3.95, .16, brass).position.y = AY + .085; const st = cyl(.018, .026, .34, M("#5a3018", .6), 7.62, AY + .11, -3.78); st.rotation.set(HALF, 0, .7); }
  const bead = new T.SphereGeometry(.026, 10, 8), bm = M("#5b2a16", .35); for (let k = 0; k < 34; k++) { const a = k / 34 * Math.PI * 2; add(bead, bm, 6.6 + Math.cos(a) * .2 + Math.sin(a * 3) * .02, AY + .026, -2.52 + Math.sin(a) * .13); } add(new T.SphereGeometry(.04, 12, 10), M("#c8322a", .4), 6.8, AY + .04, -2.5);
}
// three sticks of incense standing in a brass bowl of ash
const inc = new T.Group(); inc.position.set(7.04, AY, -2.42); S.add(inc); { const m = M("#a87a34", .32, { metalness: .85 }); add(new T.LatheGeometry([[0, .05], [.1, .05], [.12, 0], [.14, .02], [.19, .1], [.185, .2], [.2, .23], [.17, .23], [.16, .18], [0, .18]].map(p => new T.Vector2(...p)), 36), m, 0, 0, 0, inc); cyl(.16, .16, .02, M("#c9c2b4", 1), 0, .19, 0, inc); for (const [x, z, a, b] of [[0, 0, 0, 0], [-.07, .03, .1, .04], [.07, .02, -.1, .05]]) { const h = new T.Group(); h.position.set(x, .18, z); h.rotation.set(b, 0, a); inc.add(h); cyl(.009, .009, .56, M("#8c3a2e", .9), 0, .28, 0, h); } const hb = new T.Mesh(new T.CylinderGeometry(.3, .3, 1.1), new T.MeshBasicMaterial({ visible: false })); hb.position.y = .5; inc.add(hb); } hit(inc, "incense");
const TIP = new T.Vector3(0, .745, 0), emberM = new T.MeshBasicMaterial({ color: "#ff6a2a" }), ember = new T.Group(); emberM.color.multiplyScalar(2); inc.add(ember); for (const [x, y, z] of [[0, .745, 0], [-.126, .735, .053], [.126, .735, .048]]) add(new T.SphereGeometry(.018, 10, 10), emberM, x, y, z, ember).castShadow = false;
const NS = 260, smokeG = new T.BufferGeometry(), sA = new Float32Array(NS); for (let i = 0; i < NS; i++) sA[i] = i / NS; smokeG.setAttribute("position", new T.BufferAttribute(new Float32Array(NS * 3), 3)); smokeG.setAttribute("a", new T.BufferAttribute(sA, 1));
const smokeM = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, px: { value: 800 }, amt: { value: 1 }, tint: { value: new T.Color("#e9dfd0") } },
  vertexShader: `attribute float a; uniform float t, px; varying float k; void main(){ float g = fract(a + t * .085), born = t - g / .085; k = g; float w = g * g;
    vec3 p = vec3(sin(born * 1.1 + g * 5.) * .34 * w + sin(born * 2.7 + g * 13.) * .1 * w, g * 1.75, cos(born * .9 + g * 6.) * .22 * w); p.x += .16 * w;
    vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = (.018 + .26 * w) * projectionMatrix[1][1] * px * .5 / -m.z; }`,
  fragmentShader: `varying float k; uniform float amt; uniform vec3 tint; void main(){ float d = length(gl_PointCoord - .5) * 2.; float o = smoothstep(1., 0., d) * mix(.2, .03, sqrt(k)) * smoothstep(1., .55, k) * smoothstep(0., .015, k) * amt; if (o < .002) discard; gl_FragColor = vec4(tint, o); }` });
const smoke = new T.Points(smokeG, smokeM); smoke.position.copy(TIP); smoke.frustumCulled = false; smoke.raycast = () => {}; inc.add(smoke); let burning = true;
 
{ const g = new T.Group(); g.position.set(8.15, 2.2, 2.5); g.rotation.set(-1.35, 0, .5); S.add(g); const m = M("#18181a", .5); add(new T.TorusGeometry(.33, .035, 12, 40, Math.PI), m, 0, 0, 0, g); for (const s of [-1, 1]) { cyl(.15, .15, .12, m, s * .33, -.05, 0, g).rotation.z = HALF; cyl(.13, .13, .05, M("#c8321f", .9), s * .26, -.05, 0, g).rotation.z = HALF; } }
{ const g = new T.Group(); g.position.set(-7.6, 0, 5.2); g.rotation.y = HALF; S.add(g); const m = M("#fff", .95, { map: tex(256, 256, (c, w, h) => { c.fillStyle = "#5f5a2c"; c.fillRect(0, 0, w, h); c.globalAlpha = .55; for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? "#7a2f18" : "#d08a35"; c.fillRect(i * 64, 0, i % 2 ? 26 : 12, h); c.fillRect(0, i * 64, w, i % 2 ? 26 : 12); } }, [2, 1]) }); rbox(3.6, .8, 1.6, .18, m, 0, .55, 0, g); rbox(3.6, 1.5, .5, .2, m, 0, 1.1, -.65, g); for (const s of [-1, 1]) rbox(.45, 1.2, 1.7, .18, m, s * 1.85, .7, 0, g); }
let pileS = []; const PILE = new T.Vector3(8.62, 2.16, 1.0);
function setStack(recs) { pileS.forEach(s => S.remove(s)); pileS = recs.slice(0, 14).reverse().map((r, i) => { const s = sleeve(r); s.position.set(PILE.x + (hash(r.id) % 9 - 4) * .014, PILE.y + i * .024, PILE.z + .5); s.rotation.set(-HALF, 0, (hash(r.id) % 11 - 5) * .025); s.scale.setScalar(.8); return hit(s, "stack"); }); wake(true); }
// light switch by the counter
const sw = new T.Group(); sw.position.set(5.5, 2.35, -7.4); S.add(sw); rbox(.34, .5, .05, .03, M("#efe6d0", .5), 0, 0, 0, sw); const toggleM = box(.09, .2, .1, M("#fffaf0", .4), 0, .05, .05, sw); { const hb = new T.Mesh(new T.PlaneGeometry(.9, .9), new T.MeshBasicMaterial({ visible: false })); hb.position.z = .12; sw.add(hb); } hit(sw, "switch");
plane(.7, .2, tag("lights", "#ff9ac0"), 5.5, 1.94, -7.39, 0, .04);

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
const stair = point(-7.9, 5.4, -3.6, 9), black = point(0, 5, 3, 16), teal = point(-7, 3, 4, 10), lavaL = point(6.3, 2.9, -1.35, 5), warm = point(3.6, 4.6, -5.6, 8), front = new T.DirectionalLight("#fff", .5); front.position.set(-2, 5, 9); S.add(front);
const keyL = new T.SpotLight("#fff2dc", 0, 9, .6, .8, 1.6); S.add(keyL, keyL.target);   // follows the record in your hands
const bulbsG = new T.SphereGeometry(.055, 12, 12), strings = [0, 1, 2, 3].map(() => new T.MeshBasicMaterial()); for (let row = 0; row < 2; row++) for (let i = 0; i < 30; i++) add(bulbsG, strings[i % 4], -8.7 + i * .6, 5.2 - Math.abs(Math.sin(i * .52)) * .42 - (row ? 0 : .35), row ? -7.3 : -2.95).castShadow = false;
const DAY = { hemi: "#ffd8b0", hi: .62, env: .2, key: "#ffcf94", ki: 50, stair: ["#ffe9c4", 26], black: 0, teal: 0, lava: "#ff5a2a", warm: ["#ff9a5a", 7], front: ["#fff0dc", .55], exp: 1, bloom: .22, str: ["#ffb347", "#ff6a4a", "#6fd06a", "#6fb0ff"] };
const NIGHT = { hemi: "#7b6cff", hi: .36, env: .11, key: "#b46bff", ki: 50, stair: ["#ff8a4a", 26], black: 46, teal: 20, lava: "#7dff70", warm: ["#ff3d9a", 14], front: ["#a58cff", .5], exp: 1.12, bloom: .5, str: ["#ff3d9a", "#23e0c4", "#b06bff", "#d6ff3a"] };
const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t); let mood = 0;
function light(n) {
  mood = n; const g = k => lerp(DAY[k], NIGHT[k], n), c = k => mix(DAY[k], NIGHT[k], n), p = (l, k) => { l.color = mix(DAY[k][0], NIGHT[k][0], n); l.intensity = lerp(DAY[k][1], NIGHT[k][1], n); };
  hemi.color = c("hemi"); hemi.intensity = g("hi"); S.environmentIntensity = g("env"); spots.forEach((l, i) => { l.color = c("key"); l.intensity = g("ki") * (i == 3 ? .7 : 1); }); p(stair, "stair"); p(warm, "warm"); p(front, "front"); black.color.set("#5a2bff"); black.intensity = g("black"); teal.color.set("#1fe0c0"); teal.intensity = g("teal"); lavaL.color = c("lava"); lavaL.intensity = 4; lavaM.color = c("lava"); lavaM.emissive = c("lava");
  bulbM.color = c("key").multiplyScalar(2.4); strings.forEach((m, i) => m.color = mix(DAY.str[i], NIGHT.str[i], n).multiplyScalar(1.8)); for (const [m, a, b] of glow) m.emissiveIntensity = lerp(a, b, n); ren.toneMappingExposure = g("exp"); bloom.strength = g("bloom"); smokeM.uniforms.tint.value = mix("#d9cdbb", "#a58fd8", n); toggleM.position.y = n > .5 ? -.05 : .05; wake();
}

/* ---------- camera ---------- */
const cam = new T.PerspectiveCamera(50, 1, .05, 60), CAM = { p: new T.Vector3(), t: new T.Vector3(), f: 58 }, mouse = { x: 0, y: 0 }, sway = { x: 0, y: 0 };
function shot(v) {
  const s = digging?.slot || slots.get("clerk"), z = s ? s.z + s.dz : 0;
  if (v == "dig") return [[s.x + .05, s.y + 2.3, z + 2.95], [s.x, s.y + .5, z], 42];
  if (v == "pull") return [[s.x + .22, s.y + 2, z + 3.3], [s.x + .19, s.y + 1.18, z + .4], 42];
  if (v == "play") return [[6.95, 5.45, 4.55], [7.2, 2.85, .3], 46];
  return [[-.7, 4.5, 9.9], [.35, 2.0, -3], 55];
}
let view = "room", moving = 0;
function goto(v, dur = 1.1) { view = v; const [p, t, f] = shot(v), a = CAM.p.clone(), b = CAM.t.clone(), g = CAM.f, P2 = new T.Vector3(...p), T2 = new T.Vector3(...t); const far = a.distanceTo(P2); moving++; return tween(dur * Math.min(1, .45 + far / 9), k => { CAM.p.lerpVectors(a, P2, k); CAM.p.y += Math.sin(k * Math.PI) * Math.min(.5, far * .05); CAM.t.lerpVectors(b, T2, k); CAM.f = lerp(g, f, k); }).then(() => { moving--; }); }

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
const STAND = 15, FLAT = 6;
function pose(r, o, jitter) {   // where record number r (0 = the one you're looking at) belongs
  const s = digging.slot, z = s.z + s.dz;
  if (r < 0) { const k = -r - 1; o.set(s.x + jitter, s.y + .02 - k * .004, z + .52 + k * .05, 1.06 + k * .035); }
  else o.set(s.x + jitter * (r ? 1 : 0), s.y + (r ? 0 : .3) , z + .30 - r * .088 - (r ? .02 : 0), r ? -.2 : -.17);
}
const P4 = new T.Vector4();
function layDig(jump) {
  if (!digging) return; const { recs, at, meshes, tabs } = digging;
  for (const [r, m] of meshes) { const k = recs.indexOf(r) - at; if (k < -FLAT || k > STAND) { S.remove(m); meshes.delete(r); } }
  for (let i = Math.max(0, at - FLAT); i <= Math.min(recs.length - 1, at + STAND); i++) {
    let m = meshes.get(recs[i]); if (!m) { m = sleeve(recs[i]); m.userData.jit = (hash(recs[i].id) % 9 - 4) * .006; meshes.set(recs[i], m); m.userData.fresh = true; }
    m.userData.hit = { type: "record", id: i }; pose(i - at, P4, m.userData.jit); m.userData.to = P4.clone(); if (jump || m.userData.fresh) { m.position.set(P4.x, P4.y, P4.z); m.rotation.x = P4.w; m.userData.fresh = false; }
  }
  for (const [i, o] of tabs) if (i <= at || i > at + STAND || !digging.marks.includes(i)) { S.remove(o); tabs.delete(i); }
  digging.marks.forEach((i, n) => { if (i <= at || i > at + STAND) return; let o = tabs.get(i); const fresh = !o; if (!o) { o = tab(recs[i].artist, n); tabs.set(i, o); S.add(o); } o.userData.hit = { type: "tab", id: i }; pose(i - at - .5, P4, 0); P4.y = digging.slot.y; P4.w = -.2; o.userData.to = P4.clone(); if (jump || fresh) { o.position.set(P4.x, P4.y, P4.z); o.rotation.x = P4.w; } });
  wake(true);
}
const marksOf = recs => recs.map((r, i) => i).filter(i => recs[i].artist && recs[i].artist !== recs[i - 1]?.artist && recs[i].artist === recs[i + 1]?.artist);
function openDig(slotId, recs, at) { closeDig(); const slot = slots.get(slotId) || slots.get("clerk"); digging = { slot, recs, at, meshes: new Map(), tabs: new Map(), marks: marksOf(recs) }; showFill(slot, false); layDig(true); }
function closeDig() { if (!digging) return; for (const m of [...digging.meshes.values(), ...digging.tabs.values()]) S.remove(m); showFill(slots.get(digging.slot.id) || digging.slot, true); digging = null; wake(true); }
function moveDig(at, recs) { if (!digging) return; digging.at = at; if (recs) { digging.recs = recs; digging.marks = marksOf(recs); } layDig(); }

/* ---------- a record in your hands, and on the turntable ---------- */
let held = null, plate = null, onPlate = null, side = 0, spin = 0, spinTo = 0, armTo = REST, armUp = 1;
const holdPose = () => { const s = digging?.slot || slots.get("clerk"); return new T.Vector3(s.x - .64, s.y + .94, s.z + s.dz + 1.1); }, HOLDQ = Q(-.2, .2, -.05), LEAN = new T.Vector3(6.7, 2.14, -.3), LEANQ = Q(-.22, .12, 0);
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
const tvOn = v => { screen.material = v ? dark : idle; tvL.intensity = v ? 1.2 : .6; wake(); };
function takeOff() { needle(null); spinning(false); if (!plate) return; job++; const d = plate, o = onPlate; plate = onPlate = null; const p = d.position.y; tween(.4, k => { d.position.y = p + k * 1.4; d.scale.setScalar(1.001 - k); o.g.scale.setScalar(.96 * (1.001 - k)); }).then(() => { dropDisc(d); S.remove(o.g); }); }

/* ---------- drawing ---------- */
const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), comp = new EffectComposer(ren, rt), ao = new GTAOPass(S, cam, 4, 4), bloom = new UnrealBloomPass(new T.Vector2(4, 4), .22, .6, .92);
ao.updateGtaoMaterial({ radius: .45, distanceExponent: 1.4, thickness: 1, scale: 1.25, samples: 16 }); comp.addPass(new RenderPass(S, cam)); comp.addPass(ao); comp.addPass(bloom); comp.addPass(new OutputPass());
let dpr = Math.min(devicePixelRatio, 1.75), awake = 0, shadows = true, last = 0, running = false, slow = 0, frames = 0; if (low) { ao.enabled = false; dpr = 1; }
function wake(sh) { awake = Math.max(awake, performance.now() + 500); if (sh) shadows = true; if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
function size() { const w = innerWidth, h = innerHeight; ren.setPixelRatio(dpr); ren.setSize(w, h, false); comp.setPixelRatio(dpr); comp.setSize(w, h); cam.aspect = w / h; wake(true); } addEventListener("resize", size);
const q0 = new T.Vector3();
function corners() { return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => { q0.set(a * SW / 2, b * SH / 2, 0); screen.localToWorld(q0).project(cam); return [(q0.x + 1) / 2 * innerWidth, (1 - q0.y) / 2 * innerHeight]; }); }
const ambient = () => raining && view == "room" || burning && (view == "room" || view == "play");
function frame(now) {
  const idling = now >= awake && !tweens.size; if (idling && ambient() && now - last < 40) return requestAnimationFrame(frame);   // smoke and rain alone don't need 60 frames a second
  const raw = (now - last) / 1000, dt = Math.min(.25, Math.max(.001, raw)); last = now; let live = false;
  if (!idling && raw < 1 && document.visibilityState == "visible") { frames++; slow = slow * .95 + raw * .05; if (frames > 50 && slow > .034) { frames = 0; slow = 0; if (dpr > 1) { dpr = Math.max(1, dpr - .5); size(); } else if (ao.enabled) ao.enabled = false; } }
  for (const t of [...tweens]) { t.t += dt; const k = Math.min(1, t.t / t.dur); t.fn(t.e(k)); if (k >= 1) { tweens.delete(t); t.done(); } live = shadows = true; }
  if (digging) { const f = 1 - Math.exp(-dt * (calm ? 200 : 17)); for (const m of [...digging.meshes.values(), ...digging.tabs.values()]) { const to = m.userData.to, up = m.userData.hit.id === hover && m.userData.hit.id > digging.at ? .1 : 0, dy = to.y + up - m.position.y, dz = to.z - m.position.z, da = to.w - m.rotation.x; if (Math.abs(dy) + Math.abs(dz) + Math.abs(da) > .0008) { m.position.y += dy * f; m.position.z += dz * f; m.position.x += (to.x - m.position.x) * f; m.rotation.x += da * f; live = shadows = true; } } }
  spin += (spinTo - spin) * (1 - Math.exp(-dt * 2.5)); if (spin > .01) { platter.rotation.y -= spin * dt; if (view == "play") live = true; }
  const af = 1 - Math.exp(-dt * 3.2), da = armTo - arm.rotation.y, near = Math.abs(da) < .04, lift = armUp || !near ? -.06 : .002; if (Math.abs(da) > .0004) { arm.rotation.y += da * af; live = true; } if (Math.abs(lift - arm.rotation.x) > .0004) { arm.rotation.x += (lift - arm.rotation.x) * (1 - Math.exp(-dt * 7)); live = true; }
  if (view == "play" && spin > .01) blobs.forEach((b, i) => b.position.y = 2.82 + Math.sin(now / (2600 + i * 700) + i * 2) * .24);
  for (const k of ["x", "y"]) { const d = mouse[k] - sway[k]; if (Math.abs(d) > .002) { sway[k] += d * (1 - Math.exp(-dt * 5)); live = true; } }
  const amt = calm ? 0 : { room: .35, dig: .07, pull: .1, play: .06 }[view]; cam.position.copy(CAM.p); cam.position.x += sway.x * amt; cam.position.y -= sway.y * amt * .5; cam.lookAt(CAM.t); const want = 1.6, half = Math.tan(CAM.f * Math.PI / 360); cam.fov = Math.min(100, Math.atan(half * Math.max(1, want / cam.aspect)) * 360 / Math.PI); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const fs = (now - flashAt) / 1000, pulse = (t0, fall) => fs < t0 ? 0 : Math.exp(-(fs - t0) / fall) * Math.min(1, (fs - t0) / .03), flash = fs > 2 ? 0 : calm ? .25 * Math.sin(Math.min(1, fs / 2) * Math.PI) : Math.min(1, pulse(0, .09) * .55 + pulse(.2, .28) * .8); storm.intensity = flash * 26; if (fs < 2) live = true;
  if (view == "room" && (raining || fs < 2.2)) paintWindow(now, calm ? 0 : dt, flash);
  if (view == "room" || view == "play") { flames.forEach((f, i) => { const w = calm ? 1 : 1 + Math.sin(now / 90 + i * 9) * .07 + Math.sin(now / 37 + i * 5) * .05; f.scale.set(f.userData.k / Math.sqrt(w), f.userData.k * w, f.userData.k / Math.sqrt(w)); f.rotation.z = calm ? 0 : Math.sin(now / 260 + i * 4) * .07; }); candle.intensity = 2.4 * (calm ? 1 : 1 + Math.sin(now / 83) * .06 + Math.sin(now / 211) * .06); }
  if (burning) { smokeM.uniforms.t.value = calm ? 20 : now / 1000; smokeM.uniforms.px.value = innerHeight * dpr; emberM.color.set("#ff6a2a").multiplyScalar(2 + Math.sin(now / 700) * .5); }
  if (shadows) { ren.shadowMap.needsUpdate = true; shadows = false; }
  comp.render(dt); on.frame?.(view == "play" && !moving ? corners() : null);
  if (live) awake = Math.max(awake, now + 150); if (now < awake || tweens.size || ambient()) requestAnimationFrame(frame); else running = false;
}

/* ---------- pointing ---------- */
const ray = new T.Raycaster(), v2 = new T.Vector2(); let hover = -1;
const OK = { room: ["bin", "crate", "player", "stack", "switch", "sign", "window", "incense"], dig: ["record", "tab"], pull: ["held", "disc"], play: ["player", "stack", "disc", "incense"] };
function under(e) { v2.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(v2, cam); for (const h of ray.intersectObjects(S.children, true)) { const u = h.object.userData.hit; if (u && OK[view].includes(u.type) && h.object.visible) return { ...u, point: h.point, object: h.object }; } return null; }
canvas.addEventListener("pointermove", e => { if (e.pointerType == "mouse") { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; wake(); } if (e.buttons) return; const u = under(e); canvas.style.cursor = u ? "pointer" : view == "dig" ? "grab" : "default"; hover = view == "dig" && u?.type == "record" ? u.id : -1; on.hover?.(u, e); });
canvas.addEventListener("pointerleave", () => { hover = -1; on.hover?.(null); wake(); });
const tap = e => { const u = under(e); if (u?.type == "disc" && view == "play" && plate) { const p = platter.worldToLocal(u.point.clone()); u.frac = (OUT - Math.hypot(p.x, p.z)) / (OUT - IN); } if (u) on.tap(u); };

size(); setName(shopName); light(night ? 1 : 0); [CAM.p, CAM.t].forEach((v, i) => v.set(...shot("room")[i]));
return { setBins, setCrates, setWall, setStack, setName, openDig, closeDig, moveDig, hold, reveal, letGo, playRecord, flipTo, needle, spinning, tvOn, takeOff, goto, tap, settle, wake,
  night: v => { const a = mood; return tween(.7, k => light(k < .15 ? a : k < .25 ? 1 - a : k < .4 ? a : lerp(a, v ? 1 : 0, (k - .4) / .6)), k => k); },
  rain: v => { raining = v; if (!v) flashAt = -1e9; paintWindow(performance.now(), 0, 0); wake(); }, flash: () => { flashAt = performance.now(); wake(); }, incense: v => { burning = v; ember.visible = v; tween(v ? 1.2 : .6, k => smokeM.uniforms.amt.value = v ? k : 1 - k); }, hasSlot: id => slots.has(id), get view() { return view; }, get side() { return side; }, get gap() { const v = p => (p.project(cam).x + 1) / 2 * innerWidth; onPlate.g.updateMatrixWorld(); return Math.min(...corners().map(c => c[0])) - Math.max(...[0, 1].map(y => v(onPlate.g.localToWorld(new T.Vector3(.5, y, 0))))); }, get plateRec() { return onPlate?.rec; }, get heldRec() { return held?.rec; } };
}
