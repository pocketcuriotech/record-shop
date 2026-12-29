// Little shop noises, made on the spot so there are no audio files to load.
let ctx, noise, master, shopBus, shopVol = .6; export const sound = { on: true, flip(n = 1) { for (let i = 0, k = Math.min(5, Math.abs(n)); i < k; i++) sleeve(i * .045, n < 0, 1.5 - i * .22); }, slide() { hiss(.4, 2600, .06); }, thump() { tone(70, .16, .3); hiss(.05, 500, .2); }, click() { hiss(.02, 3200, .25); }, bell() { ding(); }, strike() { hiss(.35, 3000, .16); hiss(.8, 1500, .03, .2); }, crackle() { for (let i = 0; i < 26; i++) hiss(.006, 1800 + Math.random() * 4000, .03 + Math.random() * .1, Math.random() * 2.6); hiss(2.8, 5200, .012); } };

// The counter bell, heard softly: a gentle strike, a few pure notes that fade at their own pace, and no sharp edge.
function ding() {
  if (!ready()) return; const t = ctx.currentTime + .03, soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 2600; soft.Q.value = .3; soft.connect(shopBus);
  for (const [f, v, len] of [[1046, .027, 1.5], [1049, .016, 1.7], [2110, .007, .6], [3150, .002, .3]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .009); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(soft); o.start(t); o.stop(t + len + .02); }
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
const level = () => wetOn ? .3 * wetVol ** 1.6 : 0;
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
export function thunder() {                // far off, a few overlapping rolls
  if (!wetOn || !wet || ctx.state != "running" || !fuzz()) return; let at = ctx.currentTime;
  for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) { const len = 1.6 + Math.random() * 2.2, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; s.playbackRate.value = .5; f.type = "lowpass"; f.frequency.setValueAtTime(300 - i * 35, at); f.frequency.exponentialRampToValueAtTime(90, at + len); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(2.4 / (i + 1), at + .12 + Math.random() * .3); g.gain.exponentialRampToValueAtTime(.0001, at + len); s.connect(f).connect(g).connect(wet); s.start(at, Math.random()); s.stop(at + len + .05); at += .35 + Math.random() * .8; }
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
