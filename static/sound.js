// Little shop noises, made on the spot so there are no audio files to load.
let ctx, noise, master, shopBus, shopVol = .6; export const sound = { on: true, flip(n = 1) { for (let i = 0, k = Math.min(5, Math.abs(n)); i < k; i++) sleeve(i * .045, n < 0, 1.5 - i * .22); }, slide() { hiss(.4, 2600, .06); }, thump() { tone(70, .16, .3); hiss(.05, 500, .2); }, tape() { hiss(.03, 2400, .12); tone(150, .05, .1); hiss(.04, 1300, .16, .09); tone(95, .08, .16, .09); }, page() { hiss(.2, 2100, .05); hiss(.09, 800, .07, .13); }, click() { hiss(.02, 3200, .25); }, tune() { [1, 1.189, 1.498, 1.782, 1.498, 1.189, 1.335, 1.122, .891, 1].forEach((p, i) => ding(p, i * .33)); }, bell() { ding(); }, strike() { hiss(.35, 3000, .16); hiss(.8, 1500, .03, .2); }, crackle() { for (let i = 0; i < 26; i++) hiss(.006, 1800 + Math.random() * 4000, .03 + Math.random() * .1, Math.random() * 2.6); hiss(2.8, 5200, .012); } };

// The counter bell, heard softly: a gentle strike, a few pure notes that fade at their own pace, and no sharp edge.
function ding(pitch = 1, wait = 0) {
  if (!ready()) return; const t = ctx.currentTime + .03 + wait, soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 2600; soft.Q.value = .3; soft.connect(shopBus);
  for (const [f, v, len] of [[1046, .027, 1.5], [1049, .016, 1.7], [2110, .007, .6], [3150, .002, .3]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * pitch; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .009); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(soft); o.start(t); o.stop(t + len + .02); }
}
// One cardboard sleeve falling against the next: a swish of air, then a soft landing. Every one differs a little.
function sleeve(wait, back, vol) {
  if (!ready()) return; const t = ctx.currentTime + wait, v = () => .85 + Math.random() * .3, out = ctx.createStereoPanner(), slap = t + .055 * v(); const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 1700; soft.Q.value = .3; out.pan.value = Math.random() * .5 - .25; out.connect(soft).connect(shopBus);
  const puff = (at, len, type, f0, f1, peak, rise) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = type; f.Q.value = .7; f.frequency.setValueAtTime(f0 * v(), at); f.frequency.exponentialRampToValueAtTime(f1 * v(), at + len); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(peak * vol, at + rise); g.gain.exponentialRampToValueAtTime(.0001, at + len); s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 2); s.stop(at + len + .01); };
  puff(t, .13, "bandpass", back ? 1300 : 650, back ? 600 : 1300, .3, .06); puff(slap, .12, "lowpass", 620, 260, .5, .014); puff(slap + .01, .16, "bandpass", 380, 230, .22, .02);
}

// Rain outside, heard from indoors: everything passes through "the wall", which swallows the hiss and leaves a dull
// drumming. Only a trace of the real rain leaks in around the window. Has its own switch and volume.
let wet = null, wall, wetOn = false, wetVol = .5;
// Every step of the slider is the same small change to the ear (0.4 dB), from barely there to a proper downpour.
const level = () => wetOn && wetVol > 0 ? .2 * 10 ** (-2 * (1 - wetVol)) : 0;
export function rain(on, vol = wetVol) {
  wetOn = on; wetVol = vol; if (!on && !wet || on && !open()) return;
  if (!wet) {
    const n = ctx.sampleRate * 9, buf = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = (b + .03 * w) / 1.03; d[i] = b * 2.4 + w * .16; } for (let k = 0; k < 620; k++) { const at = Math.floor(Math.random() * (n - 1400)), a = .5 + Math.random() ** 3 * 2.6, fall = 120 + Math.random() * 260; for (let i = 0; i < 1400; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / fall); } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } }
    wet = ctx.createGain(); wet.gain.value = 0; wet.connect(master);
    wall = ctx.createBiquadFilter(); const wall2 = ctx.createBiquadFilter(), body = ctx.createBiquadFilter(); for (const [w, f] of [[wall, 820], [wall2, 1000]]) { w.type = "lowpass"; w.frequency.value = f; w.Q.value = .5; } body.type = "peaking"; body.frequency.value = 430; body.Q.value = .8; body.gain.value = 5; wall.connect(wall2).connect(body).connect(wet);
    const layer = (type, freq, vol, rate, sway, to) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), a = ctx.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 9 - 4000 / ctx.sampleRate; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq; g.gain.value = vol; o.frequency.value = sway; a.gain.value = vol * .28; o.connect(a).connect(g.gain); s.connect(f).connect(g).connect(to); s.start(0, Math.random() * 6); o.start(); };
    const gap = ctx.createStereoPanner(); gap.pan.value = .35; gap.connect(wet);
    layer("highpass", 160, 1.5, 1, .061, wall); layer("bandpass", 520, 2.6, .8, .113, wall); layer("highpass", 2600, .09, 1.05, .17, gap); drip();
  }
  wet.gain.cancelScheduledValues(ctx.currentTime); wet.gain.setTargetAtTime(level(), ctx.currentTime, .5);
}
function drip() { setTimeout(drip, 180 + Math.random() * 900); if (!wetOn || ctx.state != "running" || document.visibilityState != "visible") return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), f = 330 + Math.random() * 420; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + .04); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12 + Math.random() * .2, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .07); o.connect(g).connect(wall); o.start(t); o.stop(t + .08); }
// Thunder from the next town over: a soft swell, then a long uneven rumble. "far" (0 to 1) makes it quieter, duller and
// longer. It follows the rain slider, but only half as steeply, so it still carries over a light drizzle.
export function thunder(far = .5) {
  if (!wetOn || !wetVol || !wet || ctx.state != "running" || !fuzz()) return;
  const t = ctx.currentTime + .05, len = 4.5 + far * 3 + Math.random() * 1.5, s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), low2 = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), g = ctx.createGain(), side = ctx.createStereoPanner();
  s.buffer = noise; s.loop = true; s.playbackRate.value = .6; side.pan.value = Math.random() * 1.2 - .6; high.type = "highpass"; high.frequency.value = 55; high.Q.value = .4;
  for (const [f, top] of [[low, 460 - far * 180], [low2, 620 - far * 220]]) { f.type = "lowpass"; f.Q.value = .4; f.frequency.setValueAtTime(top, t); f.frequency.exponentialRampToValueAtTime(130, t + len); }
  const rolls = Array.from({ length: 4 + Math.floor(Math.random() * 3) }, (_, k) => [k ? .1 + Math.random() * .66 : .17, .035 + Math.random() * .07, k ? .25 + Math.random() * .6 : .8]), N = 160, curve = new Float32Array(N);
  for (let k = 0; k < N; k++) { const x = k / (N - 1); let v = .16 * Math.min(1, x * 9); for (const [at, wide, big] of rolls) v += big * Math.exp(-(((x - at) / wide) ** 2)); curve[k] = v * Math.min(1, x * 8) * (1 - x) ** 1.5; }
  g.gain.setValueCurveAtTime(curve.map(v => v * (1.15 - far * .5) * 10 ** (-(1 - wetVol)) * 2.2), t, len);
  s.connect(high).connect(low).connect(low2).connect(g).connect(side).connect(master); s.start(t, Math.random() * 2); s.stop(t + len + .05);
}
// Something driving past outside, heard through the glass: tires, an engine underneath, and a drift from one side to the
// other that lines up with what the window shows. "near" is 1 at the window and less from across the room.
const MOTORS = { car: [78, .5, 1, 560], van: [62, .85, 1, 480], bus: [47, 1.15, 1.25, 430], chimes: [66, .5, .8, 520], wheels: [0, 0, .55, 1100] };      // engine note, engine, tires, how bright
export function traffic(kind, secs, dir, wet, near = 1) {
  if (!sound.on || ctx?.state != "running" || !fuzz()) return; const [note, engine, tires, bright] = MOTORS[kind], t = ctx.currentTime + .05, out = ctx.createGain(), side = ctx.createStereoPanner(), wall = ctx.createBiquadFilter(), N = 90;
  wall.type = "lowpass"; wall.Q.value = .4; wall.frequency.setValueAtTime(bright * .6, t); wall.frequency.linearRampToValueAtTime(bright * (wet ? 1.7 : 1.15), t + secs * .5); wall.frequency.linearRampToValueAtTime(bright * .5, t + secs);
  const swell = Float32Array.from({ length: N }, (_, i) => { const x = i / (N - 1) - .5; return near * .3 * Math.exp(-((x / .19) ** 2)) * Math.min(1, (.5 - Math.abs(x)) * 12); }); out.gain.setValueCurveAtTime(swell, t, secs);
  side.pan.setValueAtTime(-dir * .75, t); side.pan.linearRampToValueAtTime(dir * .75, t + secs); wall.connect(out).connect(side).connect(shopBus);
  const s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; s.playbackRate.setValueAtTime(.84, t); s.playbackRate.linearRampToValueAtTime(.7, t + secs); low.type = "highpass"; low.frequency.value = 110; g.gain.value = tires * (wet ? .62 : .42); s.connect(low).connect(g).connect(wall); s.start(t, Math.random() * 2); s.stop(t + secs);
  if (engine) for (const [m, v] of [[1, .5], [2.01, .34], [3.02, .16]]) { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(note * m * 1.06, t); o.frequency.setValueAtTime(note * m * 1.06, t + secs * .4); o.frequency.linearRampToValueAtTime(note * m * .93, t + secs * .62); e.gain.value = engine * v * .5; o.connect(e).connect(wall); o.start(t); o.stop(t + secs); }
  if (kind == "chimes") { const tune = [0, 4, 7, 12, 9, 7, 4, 2, 5, 9, 7, 4, 2, 0]; for (let at = 1.2, i = 0; at < secs - 1.6; at += .34, i++) { const o = ctx.createOscillator(), e = ctx.createGain(), n = tune[i % tune.length], x = t + at; o.frequency.value = 523 * 2 ** (n / 12); e.gain.setValueAtTime(.0001, x); e.gain.linearRampToValueAtTime(.13, x + .012); e.gain.exponentialRampToValueAtTime(.0001, x + .55); o.connect(e).connect(out); o.start(x); o.stop(x + .6); } }
}
// The blank stretch at the start of a tape: hiss that comes up as it starts to roll, then sinks under the first song.
let lead = null;
export function leader(on) {
  if (lead) { const { g, s } = lead, t = ctx.currentTime; lead = null; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .05); s.stop(t + .4); }
  if (!on || !ready()) return; const t = ctx.currentTime + .16, s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), g = ctx.createGain(), me = lead = { g, s };
  s.buffer = noise; s.loop = true; s.playbackRate.setValueAtTime(.55, t); s.playbackRate.linearRampToValueAtTime(1, t + .35); high.type = "highpass"; high.frequency.value = 1100; high.Q.value = .4; low.type = "lowpass"; low.frequency.value = 7600; low.Q.value = .4;      // it winds up to speed
  g.gain.setValueAtTime(0, ctx.currentTime); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.045, t + .2); g.gain.setValueAtTime(.045, t + 1.1); g.gain.linearRampToValueAtTime(0, t + 1.7);
  s.connect(high).connect(low).connect(g).connect(shopBus); s.start(t, Math.random() * 2); s.stop(t + 1.8); s.onended = () => { if (lead === me) lead = null; };
}
// Reverb's collar, somewhere in the shop: one tiny brass bell, shaken a few times as he trots in. A bell's overtones don't
// line up like a tune's do, and the high ones die first. That, and the tick of the clapper, is what makes it a bell.
export function jingle() {
  if (!ready()) return; const soft = ctx.createBiquadFilter(), side = ctx.createStereoPanner(); soft.type = "lowpass"; soft.frequency.value = 9500; soft.Q.value = .3; side.pan.value = Math.random() * .8 - .4; soft.connect(side).connect(shopBus);
  [0, .13, .22, .47, .58, .71].forEach((at, i) => { const t = ctx.currentTime + .05 + at + Math.random() * .025, v = [.017, .011, .014, .012, .008, .005][i] * (.85 + Math.random() * .3);
    for (const [m, k, len] of [[1, .8, .85], [1.004, .45, .75], [1.52, .5, .6], [2.03, .7, .55], [2.74, .55, .38], [3.76, .35, .2]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 2280 * m; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v * k, t + .0015); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(soft); o.start(t); o.stop(t + len + .02); }
    const n = ctx.createBufferSource(), h = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noise; h.type = "highpass"; h.frequency.value = 5200; g.gain.setValueAtTime(v * .7, t); g.gain.exponentialRampToValueAtTime(.0001, t + .012); n.connect(h).connect(g).connect(soft); n.start(t, Math.random() * 2); n.stop(t + .02); });
}
// A purr: soft puffs, about 24 a second, that swell as he breathes in and out. A laptop can't play a real purr's low notes,
// so most of it sits a little higher, where small speakers can manage it.
export function purr() {
  if (!ready()) return; const t = ctx.currentTime + .05, len = 3.6, n = ctx.sampleRate * len | 0, buf = ctx.createBuffer(1, n, ctx.sampleRate), D = buf.getChannelData(0); let phase = 0;
  for (let i = 0; i < n; i++) { const x = i / ctx.sampleRate, inn = x % 1.8 < .95, u = inn ? x % 1.8 / .95 : (x % 1.8 - .95) / .85, breath = Math.sin(Math.PI * Math.min(1, u)) ** .6 * (inn ? 1 : .72), end = Math.min(1, x / .2, (len - x) / .5); phase += (inn ? 25.5 : 22.5) / ctx.sampleRate; const p = phase % 1, puff = Math.exp(-p * 7) * Math.min(1, p * 26); D[i] = breath * end * puff * (Math.sin(p * 40) * .55 + (Math.random() * 2 - 1) * .75); }
  const s = ctx.createBufferSource(), body = ctx.createBiquadFilter(), top = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; body.type = "peaking"; body.frequency.value = 380; body.Q.value = .8; body.gain.value = 9; top.type = "lowpass"; top.frequency.value = 850; top.Q.value = .4; g.gain.value = .4; s.connect(body).connect(top).connect(g).connect(shopBus); s.start(t);
}
// Browsers stay silent until the person clicks or types, and disagree about which event counts, so listen for all of them.
for (const e of ["pointerdown", "mousedown", "mouseup", "touchend", "click", "keydown"]) addEventListener(e, () => { if (ctx?.state == "running" && (wet || !wetOn)) return; open(); if (wetOn && !wet) rain(true); }, true);
export const playing = () => ctx?.state == "running";
export function shopVolume(v) { shopVol = v; if (shopBus) shopBus.gain.value = 1.6 * v ** 1.6; }
function open() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createDynamicsCompressor(); master.threshold.value = -9; master.knee.value = 6; master.ratio.value = 12; master.attack.value = .002; master.release.value = .12; const trim = ctx.createGain(); trim.gain.value = .85; master.connect(trim).connect(ctx.destination); shopBus = ctx.createGain(); shopBus.connect(master); shopVolume(shopVol); }
  } catch { return false; }
  if (ctx.state != "running") ctx.resume().catch(() => {}); return true;
}
function ready() { return sound.on && open() && fuzz(); }
function fuzz() { if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return true; }
function hiss(len, freq, vol, wait = 0) { if (!ready()) return; const t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = .8; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(g).connect(shopBus); s.start(t, Math.random()); s.stop(t + len); }
function tone(freq, len, vol) { if (!ready()) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq / 2, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(shopBus); o.start(t); o.stop(t + len); }
