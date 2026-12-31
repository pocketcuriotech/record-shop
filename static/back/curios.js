// The twelve middle-sized curios, and what a tarot deck looks like coming out of a capsule. Each builder returns a group that stands on y = 0
// and fits in a cube about .7 wide. group.userData.tick(t, dt) moves it, if it moves.
import * as T from "three";
import { back, face, CW, CH } from "./tarot.js";
import { RoundedBoxGeometry } from "../vendor/jsm/geometries/RoundedBoxGeometry.js";
const HALF = Math.PI / 2, TAU = Math.PI * 2;
export const M = (color, roughness = .8, o = {}) => new T.MeshStandardMaterial({ color, roughness, ...o });
export const brass = M("#c29a4a", .3, { metalness: .9 }), dull = M("#8a6a34", .45, { metalness: .8 }), chrome = M("#e2e4e6", .14, { metalness: 1 }), walnut = M("#4a2814", .5), black = M("#17161a", .5);
export const glass = new T.MeshPhysicalMaterial({ color: "#eaf6f2", transparent: true, opacity: .2, roughness: .04, depthWrite: false, side: T.DoubleSide });
export const add = (p, g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = m !== glass; o.receiveShadow = true; p.add(o); return o; };
export const cyl = (p, a, b, h, m, x, y, z, s = 28) => add(p, new T.CylinderGeometry(a, b, h, s), m, x, y, z);
export const box = (p, w, h, d, m, x, y, z) => add(p, new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * .16), m, x, y, z);
export const ball = (p, r, m, x, y, z, s = 24) => add(p, new T.SphereGeometry(r, s, s), m, x, y, z);
export const ring = (p, r, t, m, x, y, z) => add(p, new T.TorusGeometry(r, t, 10, 56), m, x, y, z);
export const lathe = (p, pts, m, x = 0, y = 0, z = 0) => add(p, new T.LatheGeometry(pts.map(q => new T.Vector2(...q)), 40), m, x, y, z);
export const rod = (p, a, b, r, m) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), o = add(p, new T.CylinderGeometry(r, r, A.distanceTo(B), 8), m); o.position.copy(A).add(B).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.sub(A).normalize()); return o; };
// a soft glow around something bright. userData.glow(dim) turns it up as the room goes dark, so it stays bright while everything else fades
let haloT; export const haloOf = (p, color, size, x, y, z) => { if (!haloT) { const c = document.createElement("canvas"); c.width = c.height = 128; const q = c.getContext("2d"), f = q.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, "rgba(255,255,255,.9)"); f.addColorStop(.25, "rgba(255,255,255,.38)"); f.addColorStop(.6, "rgba(255,255,255,.09)"); f.addColorStop(1, "rgba(255,255,255,0)"); q.fillStyle = f; q.fillRect(0, 0, 128, 128); haloT = new T.CanvasTexture(c); } const s = new T.Sprite(new T.SpriteMaterial({ map: haloT, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(size); s.position.set(x, y, z); s.userData.c = new T.Color(color); s.raycast = () => {}; p.add(s); return s; };
export const make = f => () => { const g = new T.Group(); g.userData.tick = f(g) || null; return g; };

const BUILD = {
  cradle: make(g => {
    box(g, .66, .05, .42, walnut, 0, .025, 0); for (const z of [-.16, .16]) { rod(g, [-.28, .05, z], [-.28, .56, z], .011, chrome); rod(g, [.28, .05, z], [.28, .56, z], .011, chrome); rod(g, [-.28, .56, z], [.28, .56, z], .011, chrome); }
    const hang = [-2, -1, 0, 1, 2].map(i => { const h = new T.Group(); h.position.set(i * .094, .56, 0); g.add(h); ball(h, .046, chrome, 0, -.37, 0); for (const z of [-.16, .16]) rod(h, [0, 0, z], [0, -.33, 0], .0025, chrome); return h; });
    return t => { const s = Math.sin(t * 3.4) * .62; hang[4].rotation.z = Math.max(0, s); hang[0].rotation.z = Math.min(0, s); };
  }),
  gyro: make(g => {
    lathe(g, [[0, 0], [.17, 0], [.17, .03], [.05, .06], [.03, .15], [.045, .17], [0, .18]], dull); const all = new T.Group(); all.position.y = .41; all.rotation.z = .3; g.add(all);
    ring(all, .235, .011, brass); ring(all, .235, .011, brass).rotation.y = HALF; rod(all, [0, -.24, 0], [0, .24, 0], .009, chrome); const w = new T.Group(); all.add(w); const rim = ring(w, .175, .026, M("#a23a2c", .3, { metalness: .6 })); rim.rotation.x = HALF; for (let k = 0; k < 3; k++) { const a = k * TAU / 3; rod(w, [0, 0, 0], [Math.cos(a) * .17, 0, Math.sin(a) * .17], .009, brass); }
    return (t, dt) => { w.rotation.y += dt * 13; all.rotation.set(Math.sin(t * .9) * .26, 0, Math.cos(t * .9) * .26); };
  }),
  mill: make(g => {
    lathe(g, [[0, 0], [.16, 0], [.16, .025], [.05, .05], [.032, .14], [0, .14]], walnut); add(g, new T.SphereGeometry(.21, 36, 28), glass, 0, .38, 0); cyl(g, .03, .045, .12, glass, 0, .165, 0); ball(g, .02, glass, 0, .6, 0); rod(g, [0, .14, 0], [0, .4, 0], .005, chrome);
    const v = new T.Group(); v.position.y = .39; g.add(v); for (let k = 0; k < 4; k++) { const a = new T.Group(); a.rotation.y = k * HALF; v.add(a); rod(a, [0, 0, 0], [.09, 0, 0], .003, chrome); const p = add(a, new T.BoxGeometry(.075, .075, .003), [black, black, black, black, black, M("#f2efe4", .5)], .125, 0, 0); p.rotation.x = Math.PI / 4; }
    return (t, dt) => { v.rotation.y += dt * 4.2; };
  }),
  orrery: make(g => {
    lathe(g, [[0, 0], [.2, 0], [.2, .03], [.07, .06], [.025, .1], [.025, .3], [0, .3]], brass); ball(g, .062, M("#ffcf5e", .35, { emissive: "#ff9a1f", emissiveIntensity: .55 }), 0, .4, 0); rod(g, [0, .3, 0], [0, .4, 0], .008, brass);
    const arms = [[.13, .024, "#c98a5a", 1.7, .22], [.2, .034, "#4f8f9a", 1, .27], [.275, .029, "#a8452e", .6, .18], [.33, .05, "#d8b070", .28, .13]].map(([r, s, c, w, y], i) => { const a = new T.Group(); a.position.y = y; a.rotation.y = i * 1.9; g.add(a); rod(a, [0, 0, 0], [r, 0, 0], .005, brass); rod(a, [r, 0, 0], [r, .4 - y, 0], .004, brass); const b = ball(a, s, M(c, .5), r, .4 - y, 0); if (i == 3) { const o = ring(a, .08, .006, brass, r, .4 - y, 0); o.rotation.x = 1.25; } a.userData.w = w; return a; });
    return (t, dt) => arms.forEach(a => a.rotation.y += dt * a.userData.w * .55);
  }),
  bone: make(g => {
    lathe(g, [[0, .006], [.17, .006], [.185, .02], [.185, .4], [.165, .45], [.13, .47], [.13, .5], [.145, .505]], glass); lathe(g, [[0, .5], [.15, .5], [.155, .52], [.12, .55], [.03, .565], [.03, .585], [.045, .61], [.03, .635], [0, .64]], black);
    const old = M("#d9cba6", .7), b = new T.Group(); b.position.set(0, .035, 0); g.add(b); const inn = new T.Group(); inn.position.y = .02; b.add(inn); lathe(inn, [[0, .03], [.032, .04], [.022, .09], [.018, .19], [.023, .28], [.034, .33], [0, .34]], old); for (const [y, q] of [[.028, .036], [.342, .034]]) for (const x of [-.027, .027]) { const o = ball(inn, q, old, x, y, 0, 18); o.scale.z = .85; }
    cyl(g, .17, .17, .03, M("#3a2a20", 1), 0, .024, 0); const tag = pic(200, 130, (q, W, H) => { q.fillStyle = "#0e0c12"; q.fillRect(0, 0, W, H); q.strokeStyle = q.fillStyle = "#d5dae2"; q.lineWidth = 3; q.strokeRect(8, 8, W - 16, H - 16); q.textAlign = "center"; q.font = "34px Elite"; q.fillText("not a", W / 2, 56); q.fillText("chicken", W / 2, 96); }), l = add(g, new T.CylinderGeometry(.188, .188, .12, 24, 1, true, -.5, 1), tag, 0, .13, 0); l.castShadow = false;
    const set = z => { b.rotation.z = z; }; set(.3); g.userData.act = k => { const q = Math.min(1, k * 1.15), w = Math.abs(Math.cos(q * Math.PI * 3)) * (1 - q * .0); set(q >= 1 ? .3 : .3 * w - .12 * (1 - w)); };
  }),
  sand: make(g => {
    for (const y of [.02, .6]) cyl(g, .19, .19, .04, walnut, 0, y, 0); for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .5; rod(g, [Math.cos(a) * .155, .04, Math.sin(a) * .155], [Math.cos(a) * .155, .58, Math.sin(a) * .155], .012, brass); }
    lathe(g, [[.02, .04], [.115, .05], [.125, .14], [.09, .23], [.016, .31], [.09, .39], [.125, .48], [.115, .57], [.02, .58]], glass); const s = M("#d99a6a", .95); cyl(g, .015, .108, .12, s, 0, .11, 0); lathe(g, [[0, .325], [.015, .325], [.075, .39], [.09, .42], [0, .405]], s); cyl(g, .003, .003, .2, s, 0, .24, 0);
  }),
  robot: make(g => {
    const teal = M("#3b8a86", .38, { metalness: .55 }), red = M("#b8402c", .4, { metalness: .4 }), lamp = new T.MeshBasicMaterial({ color: "#ffd86a" });
    for (const x of [-.075, .075]) { box(g, .1, .05, .16, red, x, .025, .015); box(g, .07, .12, .08, chrome, x, .1, 0); } box(g, .3, .25, .2, teal, 0, .275, 0); box(g, .19, .11, .02, M("#e9dcc0", .6), 0, .29, .1); for (const [x, c] of [[-.05, "#b8402c"], [0, "#d9a52c"], [.05, "#3b6aa8"]]) cyl(g, .014, .014, .02, M(c, .4), x, .3, .115).rotation.x = HALF;
    const arms = [-1, 1].map(s => { const a = new T.Group(); a.position.set(s * .175, .36, 0); g.add(a); box(a, .055, .2, .07, chrome, 0, -.08, 0); box(a, .06, .05, .08, red, 0, -.195, 0); return a; }), h = new T.Group(); h.position.y = .42; g.add(h); cyl(h, .04, .04, .04, chrome, 0, 0, 0); box(h, .21, .16, .16, teal, 0, .095, 0); for (const x of [-.05, .05]) ball(h, .024, lamp, x, .115, .08); box(h, .1, .018, .01, black, 0, .055, .082); rod(h, [0, .17, 0], [0, .24, 0], .005, chrome); ball(h, .016, red, 0, .25, 0);
    const key = new T.Group(); key.position.set(.0, .3, -.13); g.add(key); ring(key, .035, .009, brass, .035); ring(key, .035, .009, brass, -.035);
    return (t, dt) => { h.rotation.y = Math.sin(t * .8) * .4; arms.forEach((a, i) => a.rotation.x = Math.sin(t * 2.4 + i * Math.PI) * .3); key.rotation.z += dt * 1.6; };
  }),
  geode: make(g => {
    const rock = new T.IcosahedronGeometry(.27, 4), P = rock.attributes.position; for (let i = 0; i < P.count; i++) { const v = new T.Vector3().fromBufferAttribute(P, i), k = 1 + Math.sin(v.x * 23) * .03 + Math.sin(v.y * 31 + v.z * 17) * .035; v.multiplyScalar(k); if (v.z > .02) v.z = .02; P.setXYZ(i, v.x, v.y, v.z); } rock.computeVertexNormals();
    const s = new T.Group(); s.position.y = .27; s.rotation.x = -.22; g.add(s); add(s, rock, M("#77695c", .95)); const rim = add(s, new T.CircleGeometry(.225, 40), M("#e6dfe6", .5), 0, 0, .026), in1 = add(s, new T.CircleGeometry(.19, 40), M("#3b1f56", .4), 0, 0, .03); rim.castShadow = in1.castShadow = false;
    const cr = new T.ConeGeometry(.022, .085, 6), ms = ["#8a55c8", "#6a3aa8", "#b48ae0"].map(c => M(c, .12, { metalness: .15, emissive: c, emissiveIntensity: .12 })); for (let i = 0; i < 85; i++) { const a = i * 2.39996, r = Math.sqrt(i / 85) * .185, o = add(s, cr, ms[i % 3], Math.cos(a) * r, Math.sin(a) * r, .035 + r * .16); o.rotation.set(HALF - Math.sin(a) * r * -3, 0, Math.cos(a) * r * 3); o.scale.setScalar(.7 + (i * 7 % 5) * .14); }
    rod(g, [-.12, 0, .1], [-.09, .12, -.02], .012, dull); rod(g, [.12, 0, .1], [.09, .12, -.02], .012, dull); rod(g, [0, 0, -.2], [0, .2, -.12], .012, dull);
  }),
  trilobite: make(g => {
    const s = new T.Group(); s.position.set(0, .26, 0); s.rotation.x = -.3; g.add(s); const slab = add(s, new T.CylinderGeometry(.27, .29, .06, 9), M("#8a7a64", .95)); slab.rotation.x = HALF; slab.scale.set(1, 1, .98); const m = M("#2e2a28", .5);
    const el = (x, y, a, b, c) => { const o = ball(s, 1, m, x, y, .03, 20); o.scale.set(a, b, c); return o; }; el(0, .115, .135, .07, .035); el(0, .13, .05, .06, .06); for (const x of [-1, 1]) { el(x * .075, .13, .02, .022, .05); el(x * .12, .06, .018, .07, .02).rotation.z = x * .2; }
    for (let i = 0; i < 9; i++) { const w = .125 - i * .0095, y = .05 - i * .026; el(0, y, .04, .012, .046); for (const x of [-1, 1]) el(x * w * .56, y - .006, w * .5, .0105, .028).rotation.z = -x * .22; } el(0, -.195, .042, .028, .03);
    for (const x of [-.14, .14]) box(g, .03, .05, .26, brass, x, .025, .02);
  }),
  moon: make(g => {
    lathe(g, [[0, .01], [.17, .01], [.19, .03], [.2, .12], [.18, .27], [.1, .36], [.062, .4], [.062, .48], [.078, .49], [.078, .51], [.05, .51]], glass); cyl(g, .056, .048, .1, M("#b98a5a", .95), 0, .53, 0); const rope = ring(g, .066, .009, M("#7a2230", .8), 0, .42, 0); rope.rotation.x = HALF;
    const sh = new T.Shape(); sh.absarc(0, 0, .085, .55, TAU - .55, false); sh.absarc(.052, 0, .058, TAU - .9, .9, true); const geo = new T.ExtrudeGeometry(sh, { depth: .018, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2, curveSegments: 30 }); geo.center(); const o = add(g, geo, new T.MeshBasicMaterial({ color: "#ffe9a8" }), 0, .19, 0); o.castShadow = false; const halo = haloOf(g, "#ffdc8a", .62, 0, .19, .02), c0 = new T.Color("#ffe9a8"); g.userData.glow = dim => { const k = (1 + dim * .7) / (1 - dim * .8); o.material.color.copy(c0).multiplyScalar(2.6 * k); halo.material.color.copy(halo.userData.c).multiplyScalar(.5 * k); }; g.userData.glow(0);
    const dots = [...Array(9)].map((_, i) => { const d = ball(g, .005, o.material, Math.cos(i * 2.4) * .12, .07 + i * .025, Math.sin(i * 2.4) * .12, 6); d.castShadow = false; return d; });
    return t => { o.rotation.y = t * .5; o.position.y = .19 + Math.sin(t * 1.3) * .012; dots.forEach((d, i) => d.position.y = .07 + (i * .025 + t * .012) % .22); };
  }),
  hare: make(g => {
    const glaze = new T.MeshPhysicalMaterial({ color: "#e9e4d6", roughness: .22, clearcoat: 1, clearcoatRoughness: .12 }), blue = M("#2f4a8a", .25), pink = M("#c99a94", .4), e = (p, m, x, y, z, a, b, d) => { const o = ball(p, 1, m, x, y, z, 28); o.scale.set(a, b, d); return o; };
    lathe(g, [[0, 0], [.17, 0], [.175, .02], [.15, .035], [0, .035]], blue); e(g, glaze, 0, .17, -.02, .125, .145, .15); e(g, glaze, 0, .24, .05, .085, .12, .085); for (const x of [-1, 1]) { e(g, glaze, x * .095, .11, -.03, .055, .085, .1); e(g, glaze, x * .045, .055, .125, .03, .022, .055); rod(g, [x * .045, .2, .09], [x * .045, .06, .12], .02, glaze); } e(g, glaze, 0, .11, -.175, .04, .04, .035);
    const sh = new T.Shape(); sh.absarc(0, 0, .042, .6, TAU - .6, false); sh.absarc(.026, 0, .029, TAU - .95, .95, true); const mo = add(g, new T.ExtrudeGeometry(sh, { depth: .012, bevelEnabled: false }), blue, .118, .19, -.03); mo.rotation.y = HALF; for (let k = 0; k < 5; k++) ball(g, .007, blue, .1 - Math.abs(k - 2) * .008, .27 + (k % 2) * .02, -.09 + k * .03, 8);
    const h = new T.Group(); h.position.set(0, .37, .07); g.add(h); e(h, glaze, 0, .02, .02, .07, .068, .088); e(h, glaze, 0, -.005, .085, .04, .034, .04); e(h, pink, 0, .012, .122, .011, .008, .008); const ears = [-1, 1].map(x => { const a = new T.Group(); a.position.set(x * .032, .07, -.02); a.rotation.set(-.22, 0, -x * .16); h.add(a); e(a, glaze, 0, .1, 0, .027, .115, .016); e(a, pink, 0, .1, .012, .015, .085, .008); ball(h, .0125, black, x * .056, .035, .062, 14); return a; });
    const set = (y, x, q) => { h.rotation.set(x, y, 0); ears[0].rotation.x = -.22 + q; ears[1].rotation.x = -.22 - q; }; set(-1.25, 0, 0);
    g.userData.act = k => { const a = Math.min(1, Math.max(0, (k - .08) / .16)), b = Math.min(1, Math.max(0, (k - .82) / .18)), w = a * a * (3 - 2 * a) - b * b * (3 - 2 * b); set(-1.25 + w * .9, w * .1, k > .4 && k < .6 ? Math.sin(k * 90) * .2 : 0); };
  }),
  bird: make(g => {
    const red = new T.MeshPhysicalMaterial({ color: "#d8301f", transparent: true, opacity: .8, roughness: .08 }); for (const x of [-.09, .09]) { rod(g, [x, .3, 0], [x, .02, 0], .009, M("#d9a52c", .4)); box(g, .06, .02, .2, M("#d9a52c", .4), x, .01, .02); }
    const b = new T.Group(); b.position.y = .3; g.add(b); rod(b, [-.09, 0, 0], [.09, 0, 0], .006, chrome); cyl(b, .016, .016, .4, red, 0, .02, 0); ball(b, .082, red, 0, -.17, 0); ball(b, .06, M("#c23a2a", .95), 0, .25, 0); const beak = add(b, new T.ConeGeometry(.018, .09, 12), M("#e8a02a", .5), 0, .24, .085); beak.rotation.x = HALF; for (const x of [-1, 1]) ball(b, .012, black, x * .04, .27, .042); cyl(b, .055, .055, .08, black, 0, .335, 0); cyl(b, .09, .09, .012, black, 0, .3, 0); const f = add(b, new T.ConeGeometry(.05, .16, 5), M("#3b6aa8", .8), 0, -.12, -.11); f.rotation.x = -2.2; f.scale.x = .4;
    lathe(g, [[0, 0], [.05, 0], [.065, .3], [.06, .3], [.048, .01]], glass, 0, 0, .31); cyl(g, .058, .05, .22, new T.MeshPhysicalMaterial({ color: "#7fc4d8", transparent: true, opacity: .5, roughness: .05 }), 0, .125, .31).castShadow = false;
    return t => { const k = t * .32 % 1, dip = k > .8 ? Math.sin((k - .8) / .2 * Math.PI) : 0; b.rotation.x = dip * 1.22 + (1 - dip) * Math.sin(t * 4.2) * (.06 + k * .16); };
  }),
};
// a tarot deck, with the Moon on top
const pic = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return M("#fff", .75, { map: t }); };
export const deckOf = d => make(g => { const b = pic(CW, CH, c => back(c, d)), f = pic(CW, CH, c => face(c, 18, d)), e = M(d.edge, .8), o = add(g, new T.BoxGeometry(.37, .63, .13), [e, e, e, e, b, e], -.05, .32, 0); o.rotation.y = -.35; const k = add(g, new T.BoxGeometry(.37, .63, .006), [e, e, e, e, f, e], .19, .3, .17); k.rotation.set(-.05, -.15, -.22); });
export const CURIOS = [
  { id: "cradle", name: "Newton's cradle", no: "531.6", text: "Five steel balls and one good argument about momentum. Lift one and let go." },
  { id: "gyro", name: "Pocket gyroscope", no: "531.34", text: "Won't fall over as long as it's busy. Relatable." },
  { id: "mill", name: "Light mill", no: "535.1", text: "A tiny weather vane for sunshine. It turns faster the brighter the room gets." },
  { id: "bird", name: "Dipping bird", no: "536.7", text: "Has been about to finish that glass of water since 1946." },
  { id: "moon", name: "Bottled moonlight", no: "523.3", text: "Collected on a clear night. Do not uncork before bedtime." },
  { id: "robot", name: "Tin robot", no: "629.89", text: "Winds up in the back. Knows two dance moves and is proud of both." },
  { id: "trilobite", name: "Trilobite", no: "565.39", text: "Roughly 400 million years old and still in better shape than the couch." },
  { id: "orrery", name: "Desk orrery", no: "523.2", text: "The planets, on brass arms, going around at a sensible speed." },
  { id: "sand", name: "Hourglass", no: "681.11", text: "Runs for one side of a record, give or take a song." },
  { id: "geode", name: "Amethyst geode", no: "549.68", text: "Plain old rock on the outside. That's the whole trick." },
  { id: "hare", name: "Ceramic hare", no: "738.82", text: "Always looking at the wall. At least, whenever you're looking at it." },
  { id: "bone", name: "Bone in a jar", no: "599.947", text: "The label only says what it isn't. No further questions were answered." },
].map(c => ({ ...c, kind: "curio", build() { const g = BUILD[c.id](); g.userData.turn = { hare: .35, bird: -1 }[c.id] || 0; return g; } }));
