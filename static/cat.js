// Reverb, the shop cat. He's sculpted here from soft blobs that melt together, so there is no model file to load.
// Body, head, ears, eyes and tail are separate pieces so he can breathe, look around, twitch, blink and swish.
import * as T from "three";
const HALF = Math.PI / 2, clamp = (v, a, z) => Math.max(a, Math.min(z, v)), smooth = (v, to, dt, s) => v + (to - v) * (1 - Math.exp(-dt * s));

/* ---------- sculpting: distance to a blob, and a skin stretched over all of them ---------- */
const ell = (x, y, z, a, b, c, white = 0) => ({ white, d: (X, Y, Z) => { X -= x; Y -= y; Z -= z; const k0 = Math.hypot(X / a, Y / b, Z / c), k1 = Math.hypot(X / a / a, Y / b / b, Z / c / c); return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1; } });
const cap = (A, B, ra, rb, white = 0) => { const x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], l = x * x + y * y + z * z; return { white, d: (X, Y, Z) => { X -= A[0]; Y -= A[1]; Z -= A[2]; const h = clamp((X * x + Y * y + Z * z) / l, 0, 1); return Math.hypot(X - x * h, Y - y * h, Z - z * h) - (ra + (rb - ra) * h); } }; };
const DARK = new T.Color("#1b1a1f"), LIGHT = new T.Color("#efeae0");
function skin(parts, lo, hi, s, k = .09) {
  const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1), F = new Float32Array(nx * ny * nz), at = (x, y, z) => x + nx * (y + ny * z);
  const f = (x, y, z) => { let d = 1e3; for (const p of parts) { const e = p.d(x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; } return d; };
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) F[i] = f(lo[0] + x * s, lo[1] + y * s, lo[2] + z * s);
  const id = new Int32Array(F.length).fill(-1), P = [], N = [], C = [], I = [], EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g = [], e = .004, tint = new T.Color();
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let m = 0, c = 0; for (let q = 0; q < 8; q++) { g[q] = F[at(x + (q & 1), y + (q >> 1 & 1), z + (q >> 2))]; if (g[q] < 0) m |= 1 << q; } if (!m || m == 255) continue; const a = [0, 0, 0];
    for (const [u, v] of EDGES) if ((m >> u & 1) != (m >> v & 1)) { const t = g[u] / (g[u] - g[v]); for (let j = 0; j < 3; j++) a[j] += (u >> j & 1) + ((v >> j & 1) - (u >> j & 1)) * t; c++; }
    const p = [lo[0] + (x + a[0] / c) * s, lo[1] + (y + a[1] / c) * s, lo[2] + (z + a[2] / c) * s], n = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)], l = Math.hypot(...n) || 1;
    id[at(x, y, z)] = P.length / 3; P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); let w = 9, b = 9; for (const q of parts) { const d = q.d(...p); if (q.white) w = Math.min(w, d); else b = Math.min(b, d); } tint.copy(DARK).lerp(LIGHT, clamp((b - w) / .07 + .5, 0, 1)); C.push(tint.r, tint.g, tint.b);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const inside = F[at(x, y, z)] < 0; for (let ax = 0; ax < 3; ax++) { const q = [x, y, z]; q[ax]++; if (inside == F[at(...q)] < 0) continue; const o = (i, j) => { const r = [x, y, z]; r[(ax + 1) % 3] -= i; r[(ax + 2) % 3] -= j; return id[at(...r)]; }, A = o(0, 0), B = o(1, 0), D = o(1, 1), E = o(0, 1); inside ? I.push(A, B, D, A, D, E) : I.push(A, D, B, A, E, D); } }
  const G = new T.BufferGeometry(); for (const [n, v] of [["position", P], ["normal", N], ["color", C]]) G.setAttribute(n, new T.Float32BufferAttribute(v, 3)); G.setIndex(I); return G;
}

// Breathing swells his sides and back only, so paws and anything hanging over an edge stay put.
function breathing(G) {
  const p = G.attributes.position, n = G.attributes.normal, d = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = clamp((p.getY(i) - .1) / .2, 0, 1) * .02; d[i * 3] = n.getX(i) * k; d[i * 3 + 1] = n.getY(i) * k; d[i * 3 + 2] = n.getZ(i) * k; }
  G.morphAttributes.position = [new T.BufferAttribute(d, 3)]; G.morphTargetsRelative = true; return G;
}

const ramp = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
/* A good stretch looks different in every spot: how far each bit of him moves, and where his head and collar go. */
const STRETCH = {
  sit: { by: (x, y, z) => { const k = ramp(.1, 1, y); return [-x * .14 * k, .13 * k, .03 * k]; }, head: [0, .13, .03] },
  loaf: { by: (x, y, z) => { const paws = ramp(.36, .5, z) * (1 - ramp(.12, .24, y)), rump = ramp(.1, -.35, z) * clamp(y / .5, 0, 1), chest = ramp(.05, .5, z) * clamp(y / .5, 0, 1); return [0, rump * .15 - chest * .07, paws * .24 + chest * .05]; }, head: [0, -.07, .05] },
  curl: { by: (x, y, z) => { const paw = ramp(.3, .5, z) * ramp(.12, .3, x) * (1 - ramp(.16, .26, y)); return [x * .06 + paw * .05, y * .14 - paw * .03, z * .06 + paw * .07]; }, head: [.02, .03, .03] },
  counter: { by: (x, y, z) => { const paws = ramp(.4, .5, x) * ramp(.17, .26, z) * (1 - ramp(.12, .2, y)), rump = ramp(-.05, -.4, x) * clamp(y / .4, 0, 1); return [paws * .05, rump * .1 - ramp(0, .3, -y) * .11, paws * .17]; }, head: [.03, .02, .02] },
};
function stretching(G, by) { const p = G.attributes.position, d = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) d.set(by(p.getX(i), p.getY(i), p.getZ(i)), i * 3); G.morphAttributes.position.push(new T.BufferAttribute(d, 3)); return G; }

/* ---------- his four favorite spots ---------- */
const POSES = {
  sit: { at: [-7.6, 1.18, -2.35], turn: .5, head: [0, 1.12, .19, .04], collar: [0, .93, .115, .2, .16, 0], tail: [[0, .12, -.42], [.26, .08, -.62], [.52, .07, -.52], [.63, .07, -.24], [.6, .1, .04], [.5, .17, .2]], sway: [.05, .1, .04], lo: [-.5, -.03, -.65], hi: [.5, 1.15, .56],
    body: () => [ell(0, .33, -.16, .34, .33, .4), cap([0, .4, -.1], [0, .9, .1], .3, .18), ell(0, .68, .17, .165, .23, .14, 1), cap([-.115, .66, .14], [-.12, .08, .27], .085, .062), cap([.115, .66, .14], [.12, .08, .27], .085, .062), ell(-.12, .05, .33, .078, .055, .11, 1), ell(.12, .05, .33, .078, .055, .11, 1), ell(-.27, .2, -.02, .13, .2, .24), ell(.27, .2, -.02, .13, .2, .24), ell(-.29, .05, .18, .075, .052, .14, 1), ell(.29, .05, .18, .075, .052, .14, 1)] },
  loaf: { at: [-7.6, 2.42, -3.45], turn: .5, head: [0, .62, .54, .06], collar: [0, .455, .44, .262, .72, 0], tail: [[.1, .12, -.5], [.34, .08, -.6], [.48, .07, -.38], [.49, .07, -.08], [.44, .08, .16], [.36, .1, .34]], sway: [.03, .05, .04], lo: [-.5, -.03, -.75], hi: [.5, .78, .8],
    body: () => [ell(0, .3, -.05, .37, .32, .58), ell(0, .33, .32, .27, .28, .28), cap([0, .45, .36], [0, .56, .46], .2, .17), ell(0, .33, .5, .17, .17, .12, 1), ell(-.25, .17, -.32, .17, .19, .26), ell(.25, .17, -.32, .17, .19, .26), ell(-.13, .05, .52, .085, .055, .11, 1), ell(.13, .05, .52, .085, .055, .11, 1)] },
  curl: { at: [3.55, .03, 3.92], turn: -.35, head: [.22, .29, .4, .14], asleep: true, tail: [[-.48, .13, .22], [-.42, .08, .54], [-.2, .07, .74], [.06, .07, .81], [.3, .07, .8], [.46, .08, .7]], sway: [.02, .02, .03], lo: [-.75, -.03, -.72], hi: [.75, .62, .66],
    body: () => { const P = [.9, .2, -.5, -1.2, -1.9, -2.6, -3.2, -3.8].map(a => [Math.cos(a) * .36, .25, Math.sin(a) * .36]); return [...P.slice(1).map((p, i) => cap(P[i], p, .2 + i * .01, .21 + i * .01)), ell(0, .18, 0, .4, .17, .4), ell(-.4, .24, .1, .25, .25, .29), ell(.3, .14, .36, .17, .11, .14, 1)]; } },
  counter: { at: [6.36, 2.14, -1.32], turn: -HALF, dozy: true, head: [.7, .3, .14, .06], collar: [.5, .262, .07, .2, 0, -1.25], tail: [[-.52, .15, .04], [-.74, .1, .26], [-.77, .04, .44], [-.74, -.2, .5], [-.77, -.44, .5], [-.88, -.62, .5]], sway: [.13, .05, .03], fine: .025, lo: [-.95, -.5, -.36], hi: [.95, .56, .62],
    body: () => [ell(0, .22, 0, .6, .215, .27), ell(-.4, .2, .02, .26, .2, .27), cap([.4, .24, .03], [.62, .28, .1], .2, .17), ell(.58, .2, .2, .14, .12, .1, 1), cap([.5, .13, .16], [.58, .062, .27], .075, .058), ell(.6, .052, .32, .075, .052, .09, 1), cap([.24, .15, .16], [.25, .085, .32], .085, .064), cap([.25, .085, .32], [.255, .0, .425], .064, .058), cap([.255, .0, .425], [.26, -.25, .43], .058, .054), ell(.26, -.31, .435, .064, .085, .064, 1), ell(-.42, .06, .25, .16, .058, .085, 1)] },
};
export const SPOTS = Object.keys(POSES), spotAt = where => POSES[where].at;

export function createCat(where, calm) {
  const pose = POSES[where], cat = new T.Group(), rnd = (a, z) => a + Math.random() * (z - a); cat.position.set(...pose.at); cat.rotation.y = pose.turn; cat.scale.setScalar(.8);
  const fur = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .82, sheen: 1, sheenRoughness: .5, sheenColor: new T.Color("#8d8aa8") }), plainFur = fur.clone(); plainFur.vertexColors = false; plainFur.color.copy(DARK);
  const put = (g, m, p, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const body = put(stretching(breathing(skin(pose.body(), pose.lo, pose.hi, pose.fine || .03)), STRETCH[where].by), fur, cat);

  /* the head */
  const [hx, hy, hz, tilt] = pose.head, head = new T.Group(); head.position.set(hx, hy, hz); head.rotation.order = "YXZ"; cat.add(head);
  put(skin([ell(0, 0, 0, .265, .2, .22), ell(-.11, -.06, .09, .12, .1, .12), ell(.11, -.06, .09, .12, .1, .12), ell(0, -.075, .18, .085, .065, .075, 1)], [-.33, -.27, -.28], [.33, .25, .31], .022), fur, head);
  const nose = put(new T.SphereGeometry(.026, 12, 10), new T.MeshStandardMaterial({ color: "#d98a94", roughness: .6 }), head, 0, -.035, .252); nose.scale.set(1.15, .75, .7);
  // his mouth, which only shows when he yawns
  const mouth = new T.Group(), jaw = new T.Group(); mouth.position.set(0, -.112, .15); mouth.visible = false; head.add(mouth); mouth.add(jaw);
  const chin = plainFur.clone(); chin.color.set("#e9e4da"); const maw = put(new T.SphereGeometry(.05, 20, 14), new T.MeshStandardMaterial({ color: "#5a141d", roughness: .7 }), mouth, 0, -.012, .036); maw.castShadow = false;
  put(new T.SphereGeometry(.05, 20, 14), chin, jaw, 0, -.02, .045).scale.set(1.02, .5, 1.05); put(new T.SphereGeometry(.034, 16, 10), new T.MeshStandardMaterial({ color: "#e08a94", roughness: .5 }), jaw, 0, -.003, .056).scale.set(.85, .35, 1.1);
  const fang = new T.ConeGeometry(.0065, .026, 7), tooth = new T.MeshStandardMaterial({ color: "#fffaf0", roughness: .35 }); for (const s of [-1, 1]) { put(fang, tooth, mouth, s * .027, -.02, .083).rotation.x = Math.PI; put(fang, tooth, jaw, s * .024, .006, .084).scale.y = .7; }
  const earG = skin([cap([0, -.03, 0], [.06, .165, -.02], .085, .016)], [-.13, -.15, -.13], [.13, .22, .13], .018), pink = new T.MeshStandardMaterial({ color: "#a5646f", roughness: .85 }), whisk = new T.MeshStandardMaterial({ color: "#cfcad0", roughness: .5 }), lash = new T.MeshStandardMaterial({ color: "#57535f", roughness: .95 });
  const iris = (() => { const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d"); g.fillStyle = "#8a5d08"; g.fillRect(0, 0, 512, 256); const q = g.createRadialGradient(128, 128, 20, 128, 128, 92); q.addColorStop(0, "#d99a10"); q.addColorStop(.75, "#ffd83a"); q.addColorStop(1, "#8a5d08"); g.fillStyle = q; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.fill(); g.fillStyle = "#050505"; g.beginPath(); g.ellipse(128, 128, 31, 54, 0, 0, 7); g.fill(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
  const eyeM = new T.MeshStandardMaterial({ map: iris, emissive: "#fff", emissiveMap: iris, emissiveIntensity: .35, roughness: .15 }), eyes = [], ears = [], lids = [], hoodM = plainFur.clone(); hoodM.side = T.DoubleSide;      // a hood is the upper eyelid, for sleepy peeks
  for (const s of [-1, 1]) {
    const socket = new T.Group(); socket.position.set(s * .104, .035, .158); head.add(socket); const ball = put(new T.SphereGeometry(.064, 28, 20), eyeM, socket); ball.rotation.order = "YXZ"; const shine = put(new T.SphereGeometry(.0095, 8, 8), new T.MeshBasicMaterial({ color: "#fff" }), socket, -.018, .024, .057); shine.castShadow = false; const hood = put(new T.SphereGeometry(.0675, 26, 14, 0, Math.PI * 2, 0, HALF), hoodM, socket); hood.castShadow = false; hood.visible = false; eyes.push({ socket, ball, s, hood, shine });
    const lid = put(new T.TorusGeometry(.047, .0075, 8, 20, Math.PI * .84), lash, head, s * .108, .05, .216); lid.rotation.set(-.42, s * .36, Math.PI * 1.08); lids.push(lid);
    const ear = new T.Group(); ear.position.set(s * .142, .12, -.01); head.add(ear); put(earG, plainFur, ear).scale.x = s; const inner = put(earG, pink, ear, s * .004, .004, .034); inner.scale.set(s * .66, .76, .72); inner.castShadow = false; ears.push(ear);
    for (let k = -1; k < 2; k++) { const w = put(new T.CylinderGeometry(.0022, .0022, .24, 4), whisk, head, s * .19, -.075 + k * .022, .215); w.rotation.set(0, s * -.35, HALF + s * k * .16); w.castShadow = false; }
  }

  // a red collar with a brass bell (when he's curled up it's tucked out of sight)
  let band0 = null; if (pose.collar) { const [x, y, z, r, rx, rz] = pose.collar, c = band0 = new T.Group(); c.position.set(x, y, z); c.rotation.set(rx, 0, rz); cat.add(c); const band = put(new T.TorusGeometry(r, .024, 10, 44), new T.MeshStandardMaterial({ color: "#d8321f", roughness: .5 }), c); band.rotation.x = HALF; put(new T.SphereGeometry(.04, 18, 14), new T.MeshStandardMaterial({ color: "#e8b63a", metalness: .9, roughness: .25 }), c, 0, -.04, r + .02); }

  /* the tail: a tube that is re-bent as he swishes it */
  const L = 26, RING = 10, tailG = new T.BufferGeometry(), TP = new Float32Array((L + 1) * RING * 3), TN = new Float32Array(TP.length), TI = []; for (let i = 0; i < L; i++) for (let j = 0; j < RING; j++) { const a = i * RING + j, b = i * RING + (j + 1) % RING; TI.push(a, a + RING, b, b, a + RING, b + RING); }
  tailG.setAttribute("position", new T.BufferAttribute(TP, 3)); tailG.setAttribute("normal", new T.BufferAttribute(TN, 3)); tailG.setIndex(TI); const tail = put(tailG, plainFur, cat); tail.frustumCulled = false;
  const pts = pose.tail.map(p => new T.Vector3(...p)), curve = new T.CatmullRomCurve3(pts), P = new T.Vector3(), D = new T.Vector3(), U = new T.Vector3(), V = new T.Vector3();
  const bend = (t, amt) => {
    pose.tail.forEach((p, i) => { const k = (i / (pts.length - 1)) ** 2 * amt; pts[i].set(p[0] + Math.sin(t * 1.9 - i * .7) * pose.sway[0] * k * 2, p[1] + (1 + Math.sin(t * 1.9 - i * .7 + 1)) * pose.sway[1] * k, p[2] + Math.cos(t * 1.3 - i * .6) * pose.sway[2] * k * 2); });
    U.set(0, 1, 0); for (let i = 0, n = 0; i <= L; i++) { const u = i / L; curve.getPoint(u, P); curve.getTangent(u, D); V.crossVectors(D, U).normalize(); if (V.lengthSq() < .1) V.set(1, 0, 0); U.crossVectors(V, D).normalize(); const r = (.074 - u * .024) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - .93) / .07) ** 2)) + .0008; for (let j = 0; j < RING; j++, n += 3) { const a = j / RING * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const [q, ax] of [[0, "x"], [1, "y"], [2, "z"]]) { const v = V[ax] * c + U[ax] * s; TN[n + q] = v; TP[n + q] = P[ax] + v * r; } } }
    tailG.attributes.position.needsUpdate = tailG.attributes.normal.needsUpdate = true;
  }; bend(0, 0);

  /* what he's up to */
  const now0 = performance.now() / 1000, G = { yaw: 0, pitch: tilt, open: pose.asleep || pose.dozy ? 0 : 1, one: 0, swish: .3 }, aim = { yaw: 0, pitch: tilt }, tmp = new T.Vector3(), ray = new T.Vector3(); let rise = 0, nextMood = 0, watching = false, Y = 0, R = 0, yawnAt = -99, reachAt = -99, nextAct = now0 + rnd(25, 70), doze = !!pose.dozy, blinkAt = now0 + 2, twitchAt = now0 + 3, who = 0, petted = -99, stir = -99, slowAt = now0 + rnd(5, 9);
  const draw = () => { const [ux, uy, uz] = STRETCH[where].head; head.rotation.set(G.pitch - Y * .36 - R * .08, G.yaw * (1 - Y * .6), 0); head.position.set(hx + ux * R, hy + uy * R + rise, hz + uz * R); band0?.position.set(pose.collar[0] + ux * R * .8, pose.collar[1] + uy * R * .8, pose.collar[2] + uz * R * .8); body.morphTargetInfluences[1] = R;
    mouth.visible = Y > .02; jaw.rotation.x = Y * .95; jaw.scale.setScalar(.55 + .45 * Math.min(1, Y * 1.3)); maw.scale.set(.86, .25 + Y * .72, .8); mouth.position.y = -.1 - Y * .02; for (const e of ears) e.rotation.x = -(Y * .45 + R * .25); eyes.forEach((e, i) => { const o = (1 - Math.min(1, Y * 1.6)) * (pose.asleep || doze ? Math.max(i ? G.one : 0, doze ? G.open : 0) : G.open); const sleepy = pose.asleep || doze; e.socket.visible = o > .06; e.hood.visible = sleepy; e.shine.visible = !sleepy; e.socket.scale.y = sleepy ? .25 + .55 * o : Math.max(.06, o); e.hood.rotation.x = .75 - .8 * o; lids[i].visible = o <= .06; }); };
  function update(cam, mouse, dt) {
    if (calm) return; const t = performance.now() / 1000, happy = t - petted < 3.2; const breath = Math.sin(t * (pose.asleep || doze ? 1.3 : 1.9)); body.morphTargetInfluences[0] = (breath * .5 + .5) * (pose.asleep || doze ? 1 : .6); rise = breath * .004;
    if (t > nextMood) { nextMood = t + rnd(4, 9); if (pose.dozy) { const was = doze; doze = !doze || Math.random() < .5; if (doze) nextMood = t + rnd(18, 40); else if (was && !happy && nextAct - t < 120) nextAct = t; } watching = !doze && !watching && Math.random() < .75; if (!watching) { aim.yaw = rnd(-.7, .7); aim.pitch = tilt + rnd(-.1, .14); } G.swishTo = doze ? .25 : Math.random() < .55 ? 1 : .2; if (doze) { aim.yaw = 0; aim.pitch = tilt + .12; } }
    // now and then, and often when he's just woken up: a big yawn, usually with a stretch
    if (t > nextAct && !happy) { nextAct = t + rnd(100, 240); yawnAt = t; if (Math.random() < .7) reachAt = t + 1.1; }
    const y = t - yawnAt, q = t - reachAt; Y = ramp(0, .85, y) * (1 - ramp(1.7, 2.4, y)); R = ramp(0, 1.1, q) * (1 - ramp(2.4, 3.6, q)); if (R > .9) R += Math.sin(t * 34) * .012;
    let yaw = 0, pitch = tilt, ex = 0, ey = 0;
    if (!pose.asleep) { yaw = aim.yaw; pitch = aim.pitch;
      if (watching || happy && !doze) { head.getWorldPosition(tmp); ray.set(mouse.x, -mouse.y, .5).unproject(cam).sub(cam.position).normalize().multiplyScalar(cam.position.distanceTo(tmp) * .62).add(cam.position); cat.worldToLocal(ray).sub(head.position); yaw = Math.atan2(ray.x, ray.z); pitch = -Math.atan2(ray.y, Math.hypot(ray.x, ray.z)); ex = clamp(yaw - G.yaw, -.3, .3); ey = clamp(pitch - G.pitch, -.22, .22); }
      yaw = clamp(yaw, -.95, .95); pitch = clamp(pitch, -.42, .4); if (happy) pitch -= .1; }
    G.yaw = smooth(G.yaw, yaw, dt, 3); G.pitch = smooth(G.pitch, pitch + (happy ? Math.sin(t * 7) * .03 : 0), dt, 3);
    const blink = t - blinkAt; if (blink > .17) blinkAt = t + (Math.random() < .2 ? .25 : rnd(2, 6.5)); G.open = happy || doze ? smooth(G.open, 0, dt, doze ? 2.5 : 9) : blink > 0 && blink < .17 ? Math.abs(blink / .085 - 1) : smooth(G.open, 1, dt, 12); const slow = t - slowAt; if (slow > 2) slowAt = t + rnd(9, 22); if (!happy && slow > 0 && slow < 2) G.open = Math.min(G.open, clamp((Math.abs(slow - 1) - .3) / .6, 0, 1));      // the slow blink cats save for people they like
    G.one = smooth(G.one, t - stir < 1.9 ? 1 : 0, dt, 4);
    for (const e of eyes) { e.ball.rotation.y = smooth(e.ball.rotation.y, e.s * .13 + ex, dt, 9); e.ball.rotation.x = smooth(e.ball.rotation.x, ey, dt, 9); }       // both eyes turn together, and rest pointing a hair outward
    const tw = t - twitchAt; if (tw > .4) { twitchAt = t + rnd(3, 8); who = Math.random() < .5 ? 0 : 1; } ears.forEach((e, i) => e.rotation.z = (i ? -1 : 1) * (i == who && tw > 0 && tw < .4 ? Math.sin(tw * 31) * .16 * (1 - tw / .4) : 0));
    G.swish = smooth(G.swish, happy ? 1.5 : pose.asleep ? .35 : G.swishTo ?? .3, dt, 1.5); bend(t, G.swish); draw();
  }
  draw(); for (const e of eyes) e.ball.rotation.y = e.s * .13;
  return { group: cat, dispose() { cat.traverse(o => o.geometry?.dispose()); iris.dispose(); }, update, get asleep() { return !!pose.asleep || doze; }, pet() { petted = stir = performance.now() / 1000; twitchAt = petted; if (pose.dozy) nextMood = petted + 3.2; }, yawn() { nextAct = 0; }, look(yaw, pitch, open = 1, wide = 0, reach = 0) { Y = wide; R = reach; G.yaw = yaw; G.pitch = pitch; G.open = open; G.one = open; draw(); } };
}
