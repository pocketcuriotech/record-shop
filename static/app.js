import { api, art, store, tapeStore, prizeStore } from "./api.js";
import { player, soundcloudRecords } from "./player.js";
import { sound, rain, thunder, traffic, purr, jingle, shopVolume, playing, leader } from "./sound.js";
import { createShop } from "./shop.js";
import { SPOTS } from "./cat.js";
import { createTour } from "./tour.js";
import { drawFind } from "./share.js";
import { shareZine, takeIn, zineFiles, askForZine, macApp, tapeFiles, takeTapes } from "./swap.js";
import { createTapes, TAPE_ICON } from "./tapes.js";
import { createPaint } from "./paint.js";
import { createMachine } from "./machine.js";
import { PRIZES } from "./back/things.js";
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const btn = (textContent, onclick, className = "s", more = {}) => el("button", { type: "button", textContent, onclick, className, ...more });
let toastT; const say = m => { $("toast").textContent = m; $("toast").classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("show"), 4200); };
const tryTo = fn => async (...a) => { try { return await fn(...a); } catch (e) { say(e.message); } };
const mmss = s => s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";
const line = r => [r.artist, r.title].filter(Boolean).join(", ");
const keepLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, local = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const uid = () => crypto.randomUUID?.() ?? "c" + Date.now() + Math.random().toString(36).slice(2);
let shop, bins = [], floor = [], isNight = local("night", false), stack = local("stack", []); sound.on = local("sound", true);

/* ---------- a record's details ---------- */
function sided(r) {                      // split the tracks into two sides of about equal length
  const len = t => t.seconds || 200, total = r.tracks.reduce((a, t) => a + len(t), 0); let sum = 0, cut = r.tracks.length;
  if (r.tracks.length > 1) for (let i = 0; i < r.tracks.length; i++) { sum += len(r.tracks[i]); if (sum >= total / 2) { cut = Math.min(i + 1, r.tracks.length - 1); break; } }
  return { ...r, sides: [r.tracks.slice(0, cut), r.tracks.slice(cut)] };
}
const full = async r => sided(r.tracks ? r : { ...await api.album(r.id), ...(r.year ? { year: r.year } : {}), cover: r.cover || undefined, artist: r.artist });
const slim = ({ tracks, sides, ...r }) => r;

/* ---------- the menu taped to the counter: it grows into the card, and shrinks back ---------- */
let folding = null;
const putDesk = () => { const a = folding; folding = null; $("desk").hidden = true; a?.cancel(); shop?.menuUp(true); };
function deskMove(back) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const d = $("desk"), to = { left: d.offsetLeft, top: d.offsetTop, width: d.offsetWidth, height: d.offsetHeight }, b = shop.menuBox(), small = `translate(${b.left + b.width / 2 - to.left - to.width / 2}px,${b.top + b.height / 2 - to.top - to.height / 2}px) scale(${b.width / to.width},${b.height / to.height})`;
  return d.animate([{ transform: small }, { transform: "translate(0,0) scale(1,1) rotate(-.5deg)" }], { duration: back ? 260 : 420, easing: back ? "ease-in" : "cubic-bezier(.2,.9,.3,1.08)", direction: back ? "reverse" : "normal", fill: back ? "forwards" : "none" });
}

/* ---------- moving around ---------- */
const setView = v => { if (v != "zine") shut(true); $("mags").hidden = true; if (document.body.dataset.view == "den" && v != "den") { denLoad(false); den?.hide(); shop.rest(false); catDue = spell(.5, 2); } if (document.body.dataset.view == "tape" && v != "tape") tapes.close(); document.body.dataset.view = v; if (v != "room") putDesk(); $("back").textContent = v == "sit" ? "Get up" : v == "machine" ? "Step back" : v == "tape" && tapeFrom ? "Back to the turntable" : v == "dig" || !dig ? "Back to the shop" : v == "pull" ? "Put it back" : "Back to digging"; $("tip").hidden = true; dockUpdate(); };
function toRoom() { shop.letGo(false); shop.closeDig(); dig = null; $("msg").hidden = true; setView("room"); shop.goto("room"); }
function toDig() { if (!dig) return toRoom(); setView("dig"); shop.goto("dig"); drawDig(); $("shop").focus(); }
async function goBack() { const v = document.body.dataset.view; if (v == "den") return den?.back(); if (v == "machine") { if (!curios.busy) { curios.putAway(); toBack(); } return; } if (reading) return shut(); if (!$("mags").hidden) return void ($("mags").hidden = true); if (v == "make") return leaveMaker(); if (v == "tape" && tapeFrom) return toPlayer(); if (v == "dig" || v == "window" || v == "zine" || v == "paint" || v == "back" || v == "sit") return toRoom(); if (v == "pull") { sound.slide(); shop.letGo(); held = null; } toDig(); }
$("back").onclick = goBack;

/* ---------- digging ---------- */
let dig = null, pileOf = new Map(), held = null;
const arrange = recs => { const g = new Map(); for (const r of recs) g.set(r.artist, [...g.get(r.artist) || [], r]); return [...g.values()].flat(); };   // file artists together so the tabs work
const note = m => { $("msg").textContent = m || ""; $("msg").hidden = !m; };
async function openPile(p) {             // p: {slot, title, load, more, empty}
  const d = dig = { recs: [], at: 0, ...p }; sound.click(); held = null; shop.letGo(false); shop.openDig(d.slot, [], 0); toDig(); note("Pulling records...");
  try { const recs = arrange(await d.load()); if (dig !== d) return; d.recs = recs; note(recs.length ? "" : d.empty || "Nothing turned up. Try another search."); shop.openDig(d.slot, recs, 0); drawDig(); }
  catch (e) { if (dig === d) note(e.message); }
}
function resume(d) { dig = d; held = null; shop.letGo(false); shop.openDig(d.slot, d.recs, d.at); note(""); toDig(); sound.click(); }
const openBin = (b, fresh) => { const old = pileOf.get(b.id); if (old?.recs.length && !fresh) return resume(old); const job = openPile({ slot: shop.hasSlot(b.id) ? b.id : "clerk", title: b.name, bin: b, load: () => api.dig(b.id) }); pileOf.set(b.id, dig); return job; };
const clerk = (title, load, empty) => { const j = openPile({ slot: "clerk", title, load, empty }); pileOf.set("clerk", dig); return j; };
const FRIEND = { name: "H_Alchemist", url: "https://api.soundcloud.com/users/259275935" };      // the artist on the flyer
const friend = () => clerk(FRIEND.name, () => soundcloudRecords(FRIEND.url), "Nothing on his SoundCloud right now.");
const openCrate = id => { const c = store.crates.find(x => x.id === id); if (!c) return; pick(id); if (!c.records.length) return say(`${c.name} is empty. Keep a record and it lands here.`); const p = { slot: shop.hasSlot("crate:" + id) ? "crate:" + id : "clerk", title: c.name, crate: id, recs: c.records.map(r => ({ ...r })), at: 0 }; resume(p); };
function drawDig() {
  const r = dig?.recs[dig.at], has = !!r; $("digCard").hidden = $("digBtns").hidden = !dig; if (!dig) return;
  $("dArtist").textContent = r ? r.artist || r.title : dig.title; $("dTitle").textContent = r ? [r.artist && r.title, r.year].filter(Boolean).join(", ") : ""; $("dWhere").textContent = has ? dig.title : "";
  for (const id of ["pull", "digPlay", "toStack"]) $(id).disabled = !has; $("restock").hidden = !dig.bin;
}
function flip(n) { if (!dig?.recs.length) return; const at = Math.max(0, Math.min(dig.recs.length - 1, dig.at + n)); if (at === dig.at) return; sound.flip(at - dig.at); dig.at = at; shop.moveDig(at); drawDig(); topUp(); }
function hop(dir) { let i = dig.at; const who = r => r?.artist; if (dir > 0) while (i < dig.recs.length - 1 && who(dig.recs[i]) === who(dig.recs[dig.at])) i++; else { if (i) i--; while (i > 0 && who(dig.recs[i - 1]) === who(dig.recs[i])) i--; } flip(i - dig.at); }
async function topUp() {                 // more records arrive at the back before you run out
  const d = dig; if (!d.bin || d.busy || d.dry > 2 || d.recs.length - d.at > 14) return; d.busy = true;
  try { const have = new Set(d.recs.map(r => r.id)), got = arrange((await api.dig(d.bin.id)).filter(r => !have.has(r.id))); d.dry = got.length ? 0 : (d.dry || 0) + 1; d.recs.push(...got); if (dig === d) shop.moveDig(d.at, d.recs); }
  catch (e) { if (dig === d) say(e.message); d.dry = 3; } finally { d.busy = false; }
}
const canvas = $("shop"); let wheel = 0, y0 = null, x0 = 0, moved = false;
canvas.addEventListener("wheel", e => { e.preventDefault(); if (document.body.dataset.view != "dig") return; wheel += e.deltaMode ? e.deltaY * 30 : e.deltaY; const n = Math.trunc(wheel / 55); if (n) { wheel -= n * 55; flip(Math.max(-4, Math.min(4, n))); } }, { passive: false });
canvas.addEventListener("pointerdown", e => { y0 = e.clientY; x0 = e.clientX; moved = false; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", e => { if (y0 === null) return; if (Math.abs(e.clientY - y0) + Math.abs(e.clientX - x0) > 9) moved = true; if (document.body.dataset.view != "dig") return; const n = Math.trunc((e.clientY - y0) / 32); if (n) { y0 += n * 32; flip(n); } });
canvas.addEventListener("pointerup", e => { const was = y0; y0 = null; if (was !== null && !moved) shop.tap(e); }); canvas.addEventListener("pointercancel", () => { y0 = null; });
window.addEventListener("keydown", e => {
  if (e.target.closest("input,select,dialog") || e.metaKey || e.ctrlKey || e.altKey) return; const v = document.body.dataset.view;
  if (e.key === "l" && (v == "room" || v == "sit" || v == "play")) return lava();
  if (e.key === "Enter" && v == "machine" && !e.target.closest("button,a")) return curios.turn();
  if (v == "den" && (e.key == "ArrowLeft" || e.key == "ArrowRight")) return den?.turnHead(e.key == "ArrowLeft" ? -.14 : .14, 0);
  if (e.key === "Escape") { if (!$("settings").hidden) { gear(false); return $("gear").focus(); } if (!$("desk").hidden) return closeDesk(); if (!$("lava").hidden) return lava(); if (!$("drawer").hidden) return closeDrawer(); if (v != "room") goBack(); return; }
  const onBtn = e.target.closest("button,a"), k = v == "dig" ? { ArrowDown: () => flip(1), ArrowUp: () => flip(-1), s: () => flip(1), w: () => flip(-1), ArrowRight: () => hop(1), ArrowLeft: () => hop(-1), Enter: onBtn ? null : () => pullOut(), e: () => e.repeat || toStack(dig.recs[dig.at]), p: () => playRec(dig.recs[dig.at]) }[e.key.length == 1 ? e.key.toLowerCase() : e.key] : v == "pull" ? { p: () => held && playRec(held) }[e.key] : (v == "zine" || v == "sit") && reading ? { ArrowRight: () => turn(1), ArrowLeft: () => turn(-1) }[e.key] : null;
  if (k && (v == "zine" || v == "sit" || dig?.recs.length)) { e.preventDefault(); k(); }
});

/* ---------- a record in your hands ---------- */
async function pullOut(r = dig?.recs[dig.at]) {
  if (!r) return; const me = held = r; sound.slide(); setView("pull"); $("pullBody").replaceChildren(el("h2", { textContent: r.artist || r.title }), el("p", { textContent: "Reading the back of the sleeve..." }));
  const up = shop.hold(r); let a;
  try { a = await full(r); } catch (e) { if (held === me) $("pullBody").lastChild.textContent = e.message; return; }
  if (held !== me) return; held = a; const n = a.tracks.length, mine = dig?.crate;
  $("pullBody").replaceChildren(el("h2", { textContent: a.artist || a.title }), el("p", { textContent: [a.artist && a.title, a.year].filter(Boolean).join(", ") }),
    el("div", { className: "row" }, btn("Play it", () => playRec(a), "b", { disabled: !n }), btn("Add to my stack", () => toStack(a), "b g", { disabled: !n }), ...(a.artistId ? [btn("Dig for similar", () => similar(a), "b w")] : [])),
    el("div", { className: "row" }, mine ? btn("Take out of this crate", () => { dropFrom(mine, a.id); goBack(); }) : btn("Keep it", () => keep(a, a.tracks), "b w", { disabled: !n }), ...(mine ? [] : [crateSelect()]), btn("Share", () => shareRecord(a), "b w")),
    n ? el("ol", {}, ...a.tracks.map((t, i) => el("li", { className: "tr" }, btn("", () => playRec(a, i), "t", { ariaLabel: `Play ${t.title}` }), ...(mine ? [] : [btn("+", () => keep(a, [t]), "x", { ariaLabel: `Keep only ${t.title}`, title: "Keep only this track" })]), tapeBtn(a, t)))) : el("p", { textContent: "None of these tracks are available to play." }));
  $("pullBody").querySelectorAll("li .t").forEach((b, i) => b.append(el("span", { textContent: a.tracks[i].title }), el("span", { textContent: mmss(a.tracks[i].seconds) })));
  await up; if (held?.id === a.id && document.body.dataset.view == "pull") { sound.slide(); shop.reveal(a); }
}
const tapeBtn = (a, t) => { const b = btn("", () => tapes.add(a, t), "x", { ariaLabel: `Put ${t.title} on a tape`, title: "Put it on a tape" }); b.innerHTML = TAPE_ICON; return b; };
const similar = a => clerk(`Similar to ${a.artist}`, () => api.similar(a.artistId));

/* ---------- my stack ---------- */
// The record on the turntable isn't in the pile. If you swap it before it's finished, it goes back; once it has played through, or you put it away, it's done.
let onTable = null, shown = ""; const waiting = () => stack.filter(r => r.id !== onTable);
function setStack(s) { stack = s; keepLocal("stack", s); showStack(); }
function showStack() { const w = waiting(); shown = onTable; $("stackBtn").textContent = `My stack: ${w.length}`; $("count").textContent = w.length; $("count").hidden = !w.length; $("mine").ariaLabel = `My records: ${w.length} in the stack`; shop.setStack(w); if (drawerMode == "stack") drawStack(); }
function toStack(r) { if (!r) return; if (stack.some(x => x.id === r.id)) return say("That one's already in your stack."); sound.slide(); setStack([...stack, r.source == "soundcloud" || !r.artistId ? { ...slim(r), ...(r.tracks ? { tracks: r.tracks } : {}) } : slim(r)]); say(`${r.title} is in your stack.`); if (document.body.dataset.view == "dig") flip(1); }

/* ---------- playing ---------- */
let landing = 0, discReady = false;
const sideOf = (r, t) => r.sides[1].some(x => x.id === t.id) ? 1 : 0;
const playRec = tryTo(async (r, at = 0) => {
  const a = r.sides ? r : await full(r); if (!a.tracks.length) return say("None of these tracks are available to play.");
  start(a.tracks.map(t => ({ ...t, rec: a })), at);
});
function start(list, at = 0) {           // the record carries itself to the turntable, then the needle drops
  const t = list[at]; if (player.track) player.stop(); if (!t.rec.tape && stack.some(x => x.id === t.rec.id)) { onTable = t.rec.id; showStack(); } held = null; closeDrawer(); setView("play"); if (t.rec.tape) { shop.letGo(false); restTable(); sound.tape(); shop.goto("play"); } else land(t.rec, sideOf(t.rec, t), false); drawSide(t);
  const me = landing; setTimeout(() => { if (me === landing) player.play(list, at); }, 700);
}
const restTable = () => { landing++; discReady = false; if (shop.plateRec) shop.takeOff(); };      // tapes play on the tape player, so the turntable gets a rest
const listen = (list, at) => { if (player.track) player.stop(); player.play(list, at); };             // play without leaving where you are
async function land(rec, side, stay) { const me = ++landing; discReady = false; sound.slide(); if (await shop.playRecord(rec, side, stay) && me === landing) { discReady = true; sound.thump(); sound.crackle(); track(); } }
let inDeck; player.onNotice = say; // When a record runs out it goes back, and the next one in the stack goes on. Tapes and whole crates just end.
player.onBlocked = t => curios.ears.blocked(t); let through = local("through", true), after; player.onEnd = t => {
  curios.ears.end();
  if (!t) return; const id = t.rec.id, was = stack.some(x => x.id === id), one = !t.rec.tape && player.list.every(x => x.rec.id === id); if (was) setStack(stack.filter(x => x.id !== id));
  clearTimeout(after); if (one && (was || document.body.dataset.view != "tape")) after = setTimeout(() => through && player.track === t && !player.playing && nextRec(t), 2400);
};
const nextRec = tryTo(async t => {
  const n = nextUp(t.rec); if (!n) return; const r = await full(n); if (player.track !== t || player.playing) return;      // you put something on yourself in the meantime
  if (!r.tracks.length) { setStack(stack.filter(x => x.id !== n.id)); say(`None of ${n.title} can be played, so it was skipped.`); return nextRec(t); }
  if (document.body.dataset.view == "play") return playRec(r); say(`Next up: ${line(r)}.`); listen(r.tracks.map(x => ({ ...x, rec: r })), 0);
});
setInterval(() => shop?.tvClock(player.track ? player.left() : null), 500);
let rolling = null; const roll = t => {     // hiss at the start of each side, and none if the tape is stopped
  const now = t?.rec.tape ? t.rec.tape + sideOf(t.rec, t) : null; if (now && player.playing) { if (now !== rolling) { rolling = now; leader(true); } } else { leader(false); if (!now) rolling = null; } };
player.onChange = () => {
  curios.ears.look();
  const t = player.track; onTable = t && !t.rec.tape ? t.rec.id : null; if (onTable !== shown) showStack(); document.querySelectorAll("[data-do=toggle]").forEach(b => b.textContent = player.playing ? "Pause" : "Play"); document.querySelectorAll("[data-do=prev]").forEach(b => b.disabled = !(player.at > 0)); document.querySelectorAll("[data-do=next]").forEach(b => b.disabled = player.at >= player.list.length - 1);
  if (t?.rec.tape !== inDeck) { inDeck = t?.rec.tape; shop.setTapes(tapeStore.items, tapes.loaded); }
  if (t) { if (t.rec.tape) { if (shop.plateRec) restTable(); shop.tapeSide(sideOf(t.rec, t), sound.tape); } else if (shop.plateRec?.id !== t.rec.id) land(t.rec, sideOf(t.rec, t), document.body.dataset.view != "play"); $("dockNow").textContent = [t.title, t.artist].filter(Boolean).join(" by "); }
  $("screen").hidden = !t; shop.tvOn(!!t, t?.cover || t?.rec.cover); shop.spinning(!!t && player.playing && !t.rec.tape); shop.tapeOn(!!t?.rec.tape && player.playing); roll(t); drawSide(t); dockUpdate(); track(); tapes.draw();
};
function sideTime(t) { const s = t.rec.sides[sideOf(t.rec, t)], len = x => x.id === t.id ? player.length() || 200 : x.seconds || 200; let before = 0; for (const x of s) { if (x.id === t.id) break; before += len(x); } return (before + Math.min(player.position(), len(t))) / s.reduce((a, x) => a + len(x), 0); }
function track() {
  const t = player.track; if (!t || !discReady || shop.plateRec?.id !== t.rec.id) return;
  const s = sideOf(t.rec, t); if (shop.side !== s) { discReady = false; const me = landing; shop.flipTo(s).then(() => { if (me === landing) { discReady = true; sound.thump(); track(); } }); return; }
  shop.needle(player.playing || player.position() > 0 ? sideTime(t) : null); }
setInterval(() => { if (player.playing && document.visibilityState == "visible") track(); }, 700);
function drawSide(t) {
  const r = t?.rec, has = !!r; for (const id of ["flipBtn", "keep", "putBack", "shareBtn"]) $(id).disabled = !has; $("simBtn").hidden = !r?.artistId; $("ext").hidden = !has; $("tapeIt").hidden = !has || !!r.tape; document.querySelector("#playBtns .keep").hidden = !!r?.tape; $("putBack").textContent = r?.tape ? "Take the tape out" : nextUp(r) ? "Put it back, next in stack" : "Put it back";
  if (!has) { $("sideName").textContent = "Nothing playing"; $("sideRec").textContent = stack.length ? "Pick something from your stack." : "Pull a record from a bin and play it."; $("sideList").replaceChildren(); return; }
  const s = sideOf(r, t); $("sideName").textContent = `Side ${s ? "B" : "A"}`; $("sideRec").textContent = line(r); $("flipBtn").textContent = `Flip to side ${s ? "A" : "B"}`; $("flipBtn").disabled = !r.sides[1 - s].length; $("ext").href = t.videoId ? "https://music.youtube.com/watch?v=" + t.videoId : t.link || r.link || t.scUrl;
  $("sideList").replaceChildren(...r.sides[s].map(x => { const b = btn("", () => jump(x), "t", { ariaLabel: `Play ${x.title}` }); b.append(el("span", { textContent: r.tape && x.artist ? `${x.title}, ${x.artist}` : x.title }), el("span", { textContent: mmss(x.seconds) })); return el("li", { className: "tr" + (x.id === t.id ? " on" : "") }, b); }));
}
const jump = x => { const cur = player.track, i = player.list.findIndex(t => t.id === x.id && t.rec === cur?.rec); if (i >= 0) player.go(i); };
const nextUp = r => stack.find(x => x.id !== r?.id);
$("flipBtn").onclick = () => { const t = player.track; if (t) jump(t.rec.sides[1 - sideOf(t.rec, t)][0]); };
$("simBtn").onclick = () => player.track && similar(player.track.rec);
$("keep").onclick = () => { const r = player.track?.rec; if (r) keep(r, r.tracks); };
$("tapeIt").onclick = () => { const t = player.track; if (t) tapes.add(t.rec, t); };
$("putBack").onclick = () => { const r = player.track?.rec; if (r?.tape) { sound.tape(); stopAll(); return toDig(); } setStack(stack.filter(x => x.id !== r?.id)); const n = nextUp(r); if (n) return playRec(n); stopAll(); toDig(); };
function stopAll() { landing++; discReady = false; player.stop(); shop.takeOff(); }
for (const b of document.querySelectorAll("[data-do]")) b.onclick = () => ({ toggle: () => player.toggle(), next: () => player.next(), prev: () => player.prev(), player: toPlayer })[b.dataset.do]();
const toPlayer = () => { shop.letGo(false); held = null; setView("play"); drawSide(player.track); shop.goto("play"); };

/* ---------- volume: one level for YouTube and SoundCloud, shown in three places ---------- */
player.volume = local("musicVol", 80) / 100; let before = 80; const vols = [...document.querySelectorAll(".vol")].map(d => {
  const mute = btn("", () => setVol(now() ? 0 : before), ""), s = el("input", { type: "range", min: 0, max: 100, step: 1, ariaLabel: d.dataset.label }), n = el("output"); s.oninput = () => setVol(+s.value); s.addEventListener("wheel", e => { e.preventDefault(); setVol(now() - Math.sign(e.deltaY) * 2); }, { passive: false }); d.append(mute, s, n); return { mute, s, n }; });
const now = () => Math.round(player.volume * 100), showVol = () => { const v = now(); if (v) before = v; for (const { mute, s, n } of vols) { s.value = v; n.textContent = v; mute.ariaLabel = mute.title = v ? "Mute the music" : "Turn the music back on"; mute.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path fill="currentColor" stroke="none" d="M2 9h4l6-5v16l-6-5H2z"/>${v ? '<path d="M15.5 9q2.5 3 0 6"/>' + (v > 45 ? '<path d="M18.5 6q5 6 0 12"/>' : "") : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'}</svg>`; } };      // a fixed drawing, nothing from outside
function setVol(v) { player.setVolume(Math.min(100, Math.max(0, v)) / 100); keepLocal("musicVol", now()); showVol(); }
player.onVolume = () => { keepLocal("musicVol", now()); showVol(); }; showVol(); setInterval(() => player.playing && player.followVolume(), 900);
addEventListener("keydown", e => { if (e.target.closest?.("input,select,textarea,dialog") || e.metaKey || e.ctrlKey || e.altKey) return; const d = { "-": -4, "_": -4, "=": 4, "+": 4 }[e.key]; if (d) { setVol(now() + d); say(`Volume ${now()}`); } });

/* ---------- sharing a find ---------- */
const https = u => !u ? "" : /^https?:/i.test(u) ? u : "https://" + u;
const linkTo = (r, t) => t?.videoId ? "https://music.youtube.com/watch?v=" + t.videoId : r.source == "soundcloud" ? https(r.link) : r.playlistId ? "https://music.youtube.com/playlist?list=" + r.playlistId : r.id.startsWith("MPRE") ? "https://music.youtube.com/browse/" + r.id : r.tracks?.[0]?.videoId ? "https://music.youtube.com/watch?v=" + r.tracks[0].videoId : "";
const shopName = () => local("shopName", DEFAULT);
function shareRecord(r, t) { const what = [t?.artist || r.artist, t ? t.title : r.title].filter(Boolean).join(", "); return openShare({ title: t ? "Share this song" : "Share this record", what, big: t?.artist || r.artist || r.title, small: t ? t.title : r.artist ? r.title : "", url: linkTo(r, t), text: `Found this digging at ${shopName()}: ${what}`, covers: [r.cover] }); }
function shareCrate(c) { const ids = c.records.flatMap(r => r.tracks).map(t => t.videoId).filter(Boolean).slice(0, 50), rows = c.records.slice(0, 30).map((r, i) => `${i + 1}. ${line(r)}${r.source == "soundcloud" && r.link ? " " + https(r.link) : ""}`), more = c.records.length - rows.length;
  return openShare({ title: "Share this crate", what: c.name, big: c.name, small: `${c.records.length} record${c.records.length == 1 ? "" : "s"}`, url: ids.length ? "https://www.youtube.com/watch_videos?video_ids=" + ids.join(",") : "", text: `${c.name}, a crate from ${shopName()}:\n${rows.join("\n")}${more > 0 ? `\nand ${more} more` : ""}`, covers: c.records.map(r => r.cover) }); }
let sharing = 0;
async function openShare({ title, big, small, url, text, covers, what, head, foot }) {
  const me = ++sharing, msg = url ? `${text}\n${url}` : text, d = $("share"); $("shareTitle").textContent = title; $("shareText").textContent = text; $("shareImg").hidden = true; $("shareLink").disabled = !url; $("sharePic").disabled = true;
  const label = { shareLink: "Copy link", shareMsg: "Copy message", sharePic: "Copy picture", shareMore: "More ways" }; for (const k in label) $(k).textContent = label[k];
  const did = (id, s) => { $(id).textContent = s; setTimeout(() => me === sharing && ($(id).textContent = label[id]), 1800); }, copy = async (id, s) => { try { await navigator.clipboard.writeText(s); } catch { const t = el("textarea", { value: s }); d.append(t); t.select(); const ok = document.execCommand("copy"); t.remove(); if (!ok) return did(id, "Couldn't copy"); } did(id, "Copied"); };
  $("shareLink").onclick = () => copy("shareLink", url); $("shareMsg").onclick = () => copy("shareMsg", msg); $("shareMore").hidden = !navigator.share; let file;
  $("shareMore").onclick = () => { const data = { title: what, text, ...(url ? { url } : {}) }, both = file && navigator.canShare?.({ files: [file] }) ? { ...data, files: [file] } : data; navigator.share(both).catch(e => e.name != "AbortError" && did("shareMore", "Didn't work")); };
  if (!d.open) d.showModal();
  let blob; try { blob = await drawFind({ covers: covers.map(art).filter(Boolean), big, small, shop: shopName(), seed: big + small, head, foot }); } catch (e) { console.warn(e); } if (me !== sharing || !blob) return;
  file = new File([blob], "found-in-the-crates.png", { type: "image/png" }); URL.revokeObjectURL($("shareImg").src); $("shareImg").src = URL.createObjectURL(blob); $("shareImg").alt = `A flyer for ${what}`; $("shareImg").hidden = false; $("sharePic").disabled = false;
  $("sharePic").onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); did("sharePic", "Copied"); } catch { const a = el("a", { href: $("shareImg").src, download: "found-in-the-crates.png" }); document.body.append(a); a.click(); a.remove(); did("sharePic", "Saved"); } };
}
$("shareClose").onclick = () => $("share").close(); $("share").onclose = () => { sharing++; $("shop").focus({ preventScroll: true }); };
$("shareBtn").onclick = () => { const t = player.track; if (t) shareRecord(t.rec.tape ? { id: t.id, source: t.source, artist: t.artist, title: t.album, cover: t.cover, link: t.link } : t.rec, t); };

/* ---------- the TV: the video is pinned to the 3D screen, or docked while you wander ---------- */
// While the view is moving, the video waits where it was, all but invisible. Sent off the edge of the window instead, the Mac
// app stops drawing it, and it can come back as a blank grey screen.
let docked = true, tvAt = "", small = local("onTv", false);      // small: the floating video is put away and plays on the shop's TV

function warp(p) {                       // maps the 480x360 player onto four screen corners
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d, w = 480, k = 360;
  return `matrix3d(${[(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + h * x3) / k, (y3 - y0 + h * y3) / k, 0, h / k, 0, 0, 1, 0, x0, y0, 0, 1].map(n => n.toFixed(7)).join()})`;
}
function dockUpdate() {
  if (!shop) return; const show = !!player.track && document.body.dataset.view != "play"; $("dock").hidden = !show; $("dock").classList.toggle("mini", small); $("dockMin").textContent = small ? "Show video" : "Minimize"; $("dockWhere").textContent = small ? "On the TV" : "Now playing"; $("screen").classList.toggle("far", small && show); shop.onlyTv(small); if (!player.track) return;
  const b = $("dockTv").getBoundingClientRect(), away = docked && (small || !b.width); $("screen").classList.toggle("away", away);
  if (away) $("screen").style.transform ||= "translate(-9999px)"; else if (docked) $("screen").style.transform = `translate(${b.left}px,${b.top}px) scale(${b.width / 480},${b.height / 360})`;
}
const onFrame = p => { const want = !p; if (want && !docked) { docked = true; dockUpdate(); } if (p) { const t = warp(p); if (docked) { $("screen").classList.remove("away"); if (!small && !still()) $("screen").animate([{ opacity: 0 }, { opacity: 1 }], 220); } if (docked || t != tvAt) $("screen").style.transform = tvAt = t; docked = false; } };
addEventListener("resize", dockUpdate); new ResizeObserver(() => { document.body.style.setProperty("--under", $("left").getBoundingClientRect().bottom + "px"); if (docked && !small && !$("dock").hidden) dockUpdate(); }).observe($("left")); $("dockMin").onclick = () => { small = !small; keepLocal("onTv", small); docked = true; dockUpdate(); shop.wake(); };

/* ---------- crates ---------- */
let crateId = local("crateId", null); const crate = (all = store.crates) => all.find(c => c.id === crateId) || all[0], pick = id => { crateId = id; keepLocal("crateId", id); };
function crateSelect() { const s = el("select", { className: "crateSel", ariaLabel: "Crate to keep it in" }); fillSelect(s); return s; }
function fillSelect(s) { s.replaceChildren(...store.crates.map(c => new Option(c.name, c.id, false, c === crate())), new Option("New crate...", "+")); s.onchange = async () => { if (s.value === "+") await newCrate(); else pick(s.value); refresh(); }; }
const keep = tryTo(async (rec, tracks) => {
  const res = await store.change(all => {
    if (!all.length) all.push({ id: uid(), name: "First crate", records: [] }); const c = crate(all); let r = c.records.find(x => x.id === rec.id); if (!r) c.records.push(r = { ...slim(rec), tracks: [] });
    const fresh = tracks.filter(t => !r.tracks.some(x => x.id === t.id)).map(({ rec, ...t }) => t); r.tracks.push(...fresh); const o = new Map(rec.tracks.map((t, i) => [t.id, i])); r.tracks.sort((a, b) => (o.get(a.id) ?? 999) - (o.get(b.id) ?? 999)); return { n: fresh.length, name: c.name };
  });
  sound.thump(); say(res.n ? `Filed ${tracks.length > 1 ? rec.title : tracks[0].title} in ${res.name}.` : `Already in ${res.name}.`); refresh();
});
const edit = fn => tryTo(async () => { await store.change(fn); refresh(); })();
const dropFrom = (cid, rid) => { if (dig?.crate === cid) { dig.recs = dig.recs.filter(r => r.id !== rid); dig.at = Math.max(0, Math.min(dig.at, dig.recs.length - 1)); if (dig.recs.length) shop.openDig(dig.slot, dig.recs, dig.at); else { shop.closeDig(); dig = null; } } return edit(all => { const c = all.find(x => x.id === cid); if (c) c.records = c.records.filter(r => r.id !== rid); }); };
async function newCrate() { const name = await ask("Name your new crate", "New crate"); if (typeof name !== "string") return; const id = uid(); await edit(all => { all.push({ id, name, records: [], ...(all.length && all.every(c => c.away) ? { away: true } : {}) }); pick(id);      // a tidy floor stays tidy
    }); }
function refresh() { document.querySelectorAll(".crateSel").forEach(fillSelect); shop.setCrates(store.crates); shop.setWall(store.crates.flatMap(c => c.records).slice(-8).reverse()); if (drawerMode == "crates") drawCrates(); }
// Put crates away under the stairs, or bring them back. Nothing in them changes.
async function stow(ids, away) { if (ids.includes(dig?.crate)) { if (document.body.dataset.view == "play") { shop.closeDig(); dig = null; setView("play"); } else toRoom(); } sound.slide(); await edit(all => { for (const c of all) if (ids.includes(c.id)) { if (away) c.away = true; else delete c.away; } }); sound.thump(); }
const flat = () => crate()?.records.flatMap(r => { const a = sided(r); return a.tracks.map(t => ({ ...t, rec: a })); }) ?? [];
const ask = (label, value) => new Promise(ok => { const d = $("ask"); $("askLabel").textContent = label; $("askIn").value = value ?? ""; $("askIn").hidden = value === undefined; d.returnValue = ""; d.showModal(); if (value !== undefined) $("askIn").select(); d.onclose = () => ok(d.returnValue === "ok" ? $("askIn").value.trim() || true : null); });

/* ---------- mixtapes (tapes.js) ---------- */
let tapeFrom = false; const tapes = createTapes({ $, el, btn, say, ask, art, mmss, store: tapeStore, crates: store, stack: () => stack, full, player, sound, api, uid, local, keepLocal, openShare, shopName, start, listen, changed: () => shop?.setTapes(tapeStore.items, tapes.loaded) });
function toTapes() { const v = document.body.dataset.view; if (v == "tape") return closeDrawer(); if (v != "play" && held) { shop.letGo(false); held = null; } tapeFrom = v == "play"; closeDrawer(); gear(false); $("lava").hidden = true; sound.tape(); setView("tape"); shop.goto("tape"); tapes.open(); }
$("tapesBtn").onclick = toTapes;

/* ---------- side panel ---------- */
let drawerMode = null; const thumb = r => el("img", { alt: "", src: art(r.cover) || "data:," });
function openDrawer(m) { if (drawerMode == m) return closeDrawer(); drawerMode = m; const mine = m != "bins"; $("tabs").hidden = !mine; $("drawerTitle").hidden = mine; $("stackBtn").ariaPressed = m == "stack"; $("cratesBtn").ariaPressed = m == "crates"; $("drawer").scrollTop = 0; $("drawer").hidden = false; ({ stack: drawStack, crates: drawCrates, bins: drawBins })[m](); $("closeDrawer").focus(); }
function closeDrawer() { drawerMode = null; $("drawer").hidden = true; } $("closeDrawer").onclick = closeDrawer;
function drawStack() {
  $("drawerTitle").textContent = "My stack"; const w = waiting(), box = el("input", { type: "checkbox", checked: through, onchange: () => { through = box.checked; keepLocal("through", through); } }); $("drawerBody").replaceChildren(el("label", { className: "tick" }, box, "Play the next one when a record ends"), ...(w.length ? w.map(r => el("div", { className: "it" }, el("div", { className: "head" }, thumb(r), el("b", { textContent: line(r) })), el("div", { className: "row" }, btn("Play", () => playRec(r)), btn("Keep it", tryTo(async () => { const a = await full(r); await keep(a, a.tracks); setStack(stack.filter(x => x.id !== r.id)); })), btn("Put it back", () => setStack(stack.filter(x => x.id !== r.id)))))) : [el("p", { textContent: "Your stack is empty. Add records while you dig, then come back here and listen through them." })]));
}
function drawCrates() {
  const c = crate(); $("drawerTitle").textContent = "My crates"; const sel = el("select", { ariaLabel: "Crate" }); sel.append(...store.crates.map(x => new Option(`${x.name} (${x.records.length})${x.away ? ", put away" : ""}`, x.id, false, x === c))); sel.onchange = () => { pick(sel.value); refresh(); };
  const out = store.crates.filter(x => !x.away), body = [el("div", { className: "row" }, sel, btn("New crate", newCrate)), ...(store.crates.length > 1 ? [el("div", { className: "row", style: "margin-top:8px" }, btn("Clear the floor", () => stow(store.crates.map(x => x.id), true), "s", { disabled: !out.length }), btn("Bring them all out", () => stow(store.crates.slice(0, 6).map(x => x.id), false), "s", { disabled: store.crates.slice(0, 6).every(x => !x.away) }))] : [])], list = flat();
  if (c) body.push(el("div", { className: "row", style: "margin:12px 0" }, btn("Play", () => start(flat()), "s", { disabled: !list.length }), btn("Shuffle", () => { const l = flat(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } start(l); }, "s", { disabled: !list.length }), btn("Dig through", () => { closeDrawer(); openCrate(c.id); }, "s", { disabled: !list.length }), btn("Open in YouTube", openYt, "s", { disabled: !list.some(t => t.videoId) }), btn("Share", () => shareCrate(c), "s", { disabled: !list.length }), btn(c.away ? "Put on the floor" : "Put away", () => stow([c.id], !c.away), "s", { disabled: !!c.away && out.length >= 6, title: c.away && out.length >= 6 ? "The floor holds six crates. Put one away first." : "" }),
    btn("Rename", async () => { const n = await ask("Rename this crate", c.name); if (typeof n === "string") edit(all => { const x = all.find(y => y.id === c.id); if (x) x.name = n; }); }), btn("Delete", async () => { if (await ask(`Delete "${c.name}" and everything in it?`)) { if (dig?.crate === c.id) { if (document.body.dataset.view == "play") { shop.closeDig(); dig = null; setView("play"); } else toRoom(); } edit(all => { const i = all.findIndex(x => x.id === c.id); if (i >= 0) all.splice(i, 1); }); } })));
  if (!list.length) body.push(el("p", { textContent: "This crate is empty. Keep a record and it lands here." }));
  else c.records.forEach((r, i) => { const move = d => edit(all => { const l = all.find(x => x.id === c.id)?.records, k = l?.findIndex(x => x.id === r.id); if (l && k >= 0 && l[k + d]) [l[k], l[k + d]] = [l[k + d], l[k]]; });
    body.push(el("div", { className: "it" }, el("div", { className: "head" }, thumb(r), el("b", { textContent: line(r) }), btn("↑", () => move(-1), "x", { ariaLabel: `Move ${r.title} earlier`, disabled: !i }), btn("↓", () => move(1), "x", { ariaLabel: `Move ${r.title} later`, disabled: i == c.records.length - 1 }), btn("×", () => dropFrom(c.id, r.id), "x", { ariaLabel: `Remove ${r.title}` })),
      ...r.tracks.map(t => el("div", { className: "tr" }, btn(t.title, () => { const l = flat(); start(l, l.findIndex(x => x.id === t.id && x.rec.id === r.id)); }, "t"), btn("×", () => r.tracks.length < 2 ? dropFrom(c.id, r.id) : edit(all => { const y = all.find(x => x.id === c.id)?.records.find(z => z.id === r.id); if (y) y.tracks = y.tracks.filter(z => z.id !== t.id); }), "x", { ariaLabel: `Remove ${t.title}` }))))); });
  $("drawerBody").replaceChildren(...body);
}

/* ---------- changing the bins ---------- */
const ROOM = 14, byId = id => bins.find(b => b.id === id);
function takeBins(d) { bins = d.bins; floor = d.floor; const g = (label, l) => { const o = el("optgroup", { label }); o.append(...l.map(b => new Option(b.name, b.id))); return o; }, back = bins.filter(b => !floor.includes(b.id)); $("binSel").replaceChildren(new Option("Pick a bin", ""), g("On the floor", floor.map(byId)), ...(back.length ? [g("In storage", back)] : [])); shop.setBins(floor.map(byId)); }
const saveBins = tryTo(async (next, changed) => { const d = await api.saveBins(next); if (changed) pileOf.delete(changed); if (document.body.dataset.view != "play") toRoom(); else { shop.closeDig(); dig = null; setView("play"); } takeBins(d); refresh(); return true; });
const FRONT = 6;                          // the first six stand in the front row, the rest along the back wall
let binJob = Promise.resolve(), carrying = null;
function drawBins(focus) {
  $("drawerTitle").textContent = "Your bins"; const back = bins.filter(b => !floor.includes(b.id)), full = floor.length >= ROOM, on = el("div", { className: "bins" }), off = el("div", { className: "bins" }), rows = box => [...box.children].filter(r => r.dataset.bin), wall = el("p", { className: "small rowName", textContent: "Back row" });
  const redo = async (f, all = bins) => { if (await saveBins({ floor: f, bins: all })) drawBins(); };
  const mark = () => { const l = rows(on); if (l.length > FRONT) on.insertBefore(wall, l[FRONT]); else wall.remove(); };
  // The list on screen is the order that gets saved, so quick moves in a row can't trip over each other.
  const settle = focus => { mark(); const f = rows(on).map(r => r.dataset.bin), b = rows(off).map(r => r.dataset.bin); binJob = binJob.then(async () => { await saveBins({ floor: f, bins: [...f, ...b].map(byId).filter(Boolean) }); if (on.isConnected && !carrying) drawBins(focus); }); };
  const row = (b, i) => { const out = i !== undefined, step = d => { const l = rows(on), k = l.indexOf(r) + d; if (k < 0 || k >= l.length) return; d < 0 ? l[k].before(r) : l[k].after(r); settle([b.id, d < 0 ? "up" : "down"]); };
    const r = el("div", { className: "it" }, el("div", { className: "head" }, el("i", { className: "binGrip", title: "Drag to move" }), el("b", { textContent: b.name }), ...(out ? [btn("↑", () => step(-1), "x up", { disabled: !i, ariaLabel: `Move ${b.name} earlier` }), btn("↓", () => step(1), "x down", { disabled: i == floor.length - 1, ariaLabel: `Move ${b.name} later` })] : []),
      btn("Edit", () => editBin(b), "s", { ariaLabel: `Edit ${b.name}` }), out ? btn("Put away", () => { off.prepend(r); settle(); }, "s", { ariaLabel: `Put away ${b.name}` }) : btn("Bring out", () => { on.append(r); settle(); }, "s", { disabled: full, ariaLabel: `Bring out ${b.name}` })));
    r.dataset.bin = b.id; r.onpointerdown = e => { if (e.button || e.target.closest("button") || e.pointerType != "mouse" && !e.target.closest(".binGrip")) return; carryBin(e, r, { on, off, rows, mark, settle }); }; return r; };
  on.append(...floor.map((id, i) => row(byId(id), i))); off.append(...back.map(b => row(b))); mark();
  $("drawerBody").replaceChildren(btn("Make a new bin", () => editBin(), "b"), el("h3", { textContent: `On the floor (${floor.length} of ${ROOM})` }), el("p", { className: "small", textContent: "Drag a bin to move it. The order here is left to right in the shop." }), ...(floor.length ? [el("p", { className: "small rowName", textContent: "Front row" })] : []), on,
    el("h3", { textContent: "In storage" }), el("p", { className: "small", textContent: full ? "The floor is full. Drop one of these on a bin to swap them. You can still dig through them from the bin list." : "Drag any of these up onto the floor." }), off,
    el("div", { className: "row", style: "margin-top:18px" }, btn("Go back to the starter bins", async () => { if (await ask("Swap your bins for the starter set? Any bins you made will be removed. Your crates stay.")) { const s = await tryTo(api.starterBins)(); if (s) redo(s.floor, s.bins); } })));
  if (focus) { const r = rows(on).find(r => r.dataset.bin == focus[0]), b = r?.querySelector("." + focus[1]); (b?.disabled ? r.querySelector(".x:not(:disabled)") : b)?.focus(); }
}
// Carrying a bin up and down the list. The others make way as you pass, and the list scrolls when you reach its edge.
function carryBin(e0, r, { on, off, rows, mark, settle }) {
  if (carrying) return; const d = $("drawer"), from = r.parentNode, next = r.nextSibling, full = from == off && rows(on).length >= ROOM, slide = !matchMedia("(prefers-reduced-motion: reduce)").matches; let y = e0.clientY, going = false, swap = null, tick; const inList = () => y - d.getBoundingClientRect().top + d.scrollTop, grab = inList() - r.offsetTop;
  const place = () => {
    const at = inList(), mid = at - grab + r.offsetHeight / 2, box = at < off.offsetTop - 50 ? on : off, l = rows(box).filter(x => x != r); swap?.classList.remove("swap"); swap = null;
    if (box == on && full) { swap = l.find(x => at >= x.offsetTop && at < x.offsetTop + x.offsetHeight) || null; swap?.classList.add("swap"); }
    else { const before = l.find(x => mid < x.offsetTop + x.offsetHeight / 2) || null, last = l.at(-1), now = rows(box); if (r.parentNode != box || now[now.indexOf(r) + 1] != (before || undefined)) { const all = [...rows(on), ...rows(off)].filter(x => x != r), was = all.map(x => x.offsetTop); before ? before.before(r) : last ? last.after(r) : box.append(r); mark(); if (slide) all.forEach((x, i) => { const by = was[i] - x.offsetTop; if (by) x.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 130, easing: "ease-out" }); }); } }
    r.style.transform = `translateY(${inList() - grab - r.offsetTop}px)`;
  };
  const roll = () => { const b = d.getBoundingClientRect(), up = b.top + 70 - y, down = y - b.bottom + 70, by = up > 0 ? -Math.min(14, up / 4) : down > 0 ? Math.min(14, down / 4) : 0; if (by) { const was = d.scrollTop; d.scrollTop += by; if (d.scrollTop != was) place(); } tick = requestAnimationFrame(roll); };
  const move = e => { if (e.pointerId != e0.pointerId) return; y = e.clientY; if (!going) { if (Math.abs(y - e0.clientY) < 5) return; if (!r.isConnected) return stop(); going = true; carrying = r; r.classList.add("carried"); d.classList.add("carrying"); sound.slide(); roll(); } place(); };
  const stop = keep => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", drop); removeEventListener("keydown", esc, true); cancelAnimationFrame(tick); if (!going) return; carrying = null; swap?.classList.remove("swap"); r.classList.remove("carried"); d.classList.remove("carrying"); r.style.transform = "";
    if (!keep) { from.insertBefore(r, next?.parentNode == from ? next : null); mark(); return; } if (swap) { const hole = document.createComment(""); r.replaceWith(hole); swap.replaceWith(r); hole.replaceWith(swap); } sound.thump(); settle();
  };
  const up = e => { if (e.pointerId == e0.pointerId) stop(true); }, drop = e => { if (e.pointerId == e0.pointerId) stop(false); }, esc = e => { if (e.key == "Escape" && going) { e.preventDefault(); e.stopPropagation(); stop(false); } };
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", drop); addEventListener("keydown", esc, true);
}
function editBin(b) {
  const isNew = !b, id = b?.id ?? uid(), artists = (b?.artists ?? []).map(a => ({ ...a })), page = drawerMode;
  $("drawerTitle").textContent = isNew ? "New bin" : `Edit ${b.name}`; $("drawer").scrollTop = 0;
  const name = el("input", { id: "binName", maxLength: 40, value: b?.name ?? "", placeholder: "Acid jazz, 90s R&B, bossa nova..." }), chips = el("div", { className: "chips" }), res = el("div"), who = el("input", { id: "binWho", placeholder: "Artist name" });
  const wander = el("select", { id: "binWander" }); wander.append(...[["0", "Only these artists"], ["0.5", "Mix in similar artists"], ["0.9", "Mostly similar artists"]].map(([v, t]) => new Option(t, v))); wander.value = [0, .5, .9].reduce((x, y) => Math.abs(y - (b?.wander ?? .5)) < Math.abs(x - (b?.wander ?? .5)) ? y : x);
  const show = () => chips.replaceChildren(...(artists.length ? artists.map((a, i) => el("span", { className: "chip" }, a.name, btn("×", () => { artists.splice(i, 1); show(); }, "x", { ariaLabel: `Remove ${a.name}` }))) : [el("p", { className: "small", textContent: "No artists yet." })]));
  const add = a => { if (artists.some(x => x.id && x.id === a.id || x.name.toLowerCase() === a.name.toLowerCase())) return 0; artists.push(a.id ? { name: a.name, id: a.id } : { name: a.name }); return 1; };
  const fillIn = async () => { const g = name.value.trim(); if (!g) { name.focus(); return say("Name the bin first, so there's something to look for."); } auto.disabled = true; auto.textContent = "Looking..."; try { const n = (await api.suggest(g)).reduce((k, a) => k + add(a), 0); show(); say(n ? `Added ${n} artists. Remove any that don't fit.` : `Nothing new turned up for ${g}. Try different words, or add artists by name.`); return n; } catch (e) { say(e.message); } finally { auto.disabled = false; auto.textContent = "Find artists for me"; } };
  const auto = btn("Find artists for me", fillIn), look = tryTo(async e => { e.preventDefault(); const s = who.value.trim(); if (!s) return; const l = await api.artists(s); res.replaceChildren(l.length ? el("div", { className: "res" }, ...l.map(a => btn(a.name, () => { say(add(a) ? `Added ${a.name}.` : `${a.name} is already here.`); show(); res.replaceChildren(); who.value = ""; who.focus(); }, "t", { style: "width:100%" }))) : el("p", { className: "small", textContent: "No artist by that name." })); });
  const save = async () => { const n = name.value.trim(); if (!n) { name.focus(); return say("Give the bin a name."); } if (!artists.length && !await fillIn()) return; const out = { id, name: n, wander: +wander.value, artists }, next = isNew ? [...bins, out] : bins.map(x => x.id === id ? out : x), room = floor.length < ROOM;
    if (await saveBins({ floor: isNew && room ? [...floor, id] : floor, bins: next }, id)) { if (drawerMode === page) drawBins(); say(isNew ? room ? `${n} is on the floor.` : `${n} is in storage, because the floor is full.` : `Saved ${n}.`); } };
  $("drawerBody").replaceChildren(el("div", { className: "fld" }, el("label", { htmlFor: "binName", textContent: "What's in it?" }), name, el("div", { className: "row" }, auto)), el("span", { className: "lab", textContent: "Artists to dig from" }), chips,
    el("form", { className: "row", onsubmit: look, style: "margin-bottom:4px" }, who, el("button", { className: "s", textContent: "Add artist" })), res, el("div", { className: "fld", style: "margin-top:14px" }, el("label", { htmlFor: "binWander", textContent: "How far to wander" }), wander),
    el("div", { className: "row" }, btn("Save bin", save, "b g"), btn("Cancel", () => drawBins(), "b w"), ...(isNew ? [] : [btn("Delete bin", async () => { if (await ask(`Delete the ${b.name} bin?`) && await saveBins({ floor: floor.filter(x => x !== id), bins: bins.filter(x => x.id !== id) }, id)) drawBins(); }, "b r", { disabled: bins.length < 2 })]))); who.setAttribute("aria-label", "Artist to add"); show(); if (isNew) name.focus();
}
function openYt() { const ids = flat().map(t => t.videoId).filter(Boolean); if (ids.length > 50) say(`YouTube takes 50 tracks at a time, so this opens the first 50 of ${ids.length}.`); window.open("https://www.youtube.com/watch_videos?video_ids=" + ids.slice(0, 50).join(","), "_blank", "noopener"); }

/* ---------- buttons ---------- */
$("pull").onclick = () => pullOut(); $("digPlay").onclick = () => playRec(dig.recs[dig.at]); $("toStack").onclick = () => toStack(dig.recs[dig.at]); $("restock").onclick = () => openBin(dig.bin, true);
for (const [id, m] of [["stackBtn", "stack"], ["cratesBtn", "crates"]]) $(id).onclick = () => drawerMode != m && openDrawer(m); $("mine").onclick = () => ["stack", "crates"].includes(drawerMode) ? closeDrawer() : openDrawer(waiting().length ? "stack" : "crates"); $("binsBtn").onclick = () => { putDesk(); openDrawer("bins"); };
const lights = () => { isNight = !isNight; keepLocal("night", isNight); sound.click(); shop.night(isNight); };
let isRain = local("rain", false), isLit = local("incense", true), storming; $("rainVol").value = local("rainVol", 50);
const bolt = () => { storming = setTimeout(() => { if (document.visibilityState == "visible") { shop.flash(); if (Math.random() < .7) { const far = Math.random(); setTimeout(thunder, 1500 + far * 4500, far); } } bolt(); }, 14000 + Math.random() * 30000); };
const weather = v => { isRain = v; keepLocal("rain", v); $("rain").ariaPressed = v; $("rainVol").hidden = !v; shop.rain(v); rain(v, $("rainVol").value / 100); clearTimeout(storming); if (v) bolt(); };
$("rain").onclick = () => { weather(!isRain); if (isRain) heard(); }; $("rainVol").oninput = e => { keepLocal("rainVol", +e.target.value); rain(true, e.target.value / 100); };
const incense = () => { isLit = !isLit; keepLocal("incense", isLit); shop.incense(isLit); if (isLit) sound.strike(); };
const gear = v => { $("settings").hidden = !v; $("gear").ariaExpanded = String(v); }; $("gear").onclick = () => gear($("settings").hidden); addEventListener("pointerdown", e => { if (!$("settings").hidden && !e.target.closest("#settings,#gear")) gear(false); }, true);
const heard = () => setTimeout(() => playing() || say("Your browser is holding back the sound. Click anywhere in the shop, and check that this tab isn't muted."), 900);
const showSnd = () => { $("snd").ariaPressed = sound.on; $("snd").textContent = `Shop sounds ${sound.on ? "on" : "off"}`; $("sndVol").hidden = !sound.on; };
const paints = createPaint({ $, el, btn, local, keepLocal, sound, getShop: () => shop, found: () => prizeStore.items.found ?? [] }), toPaint = () => { closeDrawer(); gear(false); $("lava").hidden = true; sound.click(); setView("paint"); paints.open(); }; $("paintBtn").onclick = toPaint; $("paintClose").onclick = toRoom;
const toMachine = () => { closeDrawer(); gear(false); sound.click(); setView("machine"); shop.goto("machine"); curios.rest(); }, curios = createMachine({ $, el, btn, sound, say, prizes: prizeStore, getShop: () => shop, toPaint, toShelf: p => toDen(p), curios: PRIZES, player, local, keepLocal });
const toBack = () => { closeDrawer(); gear(false); $("lava").hidden = true; sound.click(); setView("back"); shop.goto("back"); }, sit = () => { closeDrawer(); gear(false); sound.slide(); setView("sit"); shop.goto("sit"); }; $("turnBtn").onclick = toBack;
const LAVA = [["Orange", "#ff5a2a"], ["Red", "#ff2038"], ["Pink", "#ff3d9a"], ["Purple", "#9a4bff"], ["Blue", "#2f7bff"], ["Teal", "#1fd8c0"], ["Green", "#5fe04a"], ["Gold", "#ffb020"]];
const lavaIs = v => { keepLocal("lava", v); shop.lava(v); for (const b of $("lavaSet").children) b.ariaPressed = String((b.dataset.c || null) === v); if (v) $("lavaOwn").value = v; };
const lava = () => { $("lava").hidden = !$("lava").hidden; if (!$("lava").hidden) { sound.click(); $("lavaSet").firstChild.focus(); } };
$("lavaSet").append(...LAVA.map(([n, c]) => { const b = btn("", () => lavaIs(c), "sw", { ariaLabel: n, title: n }); b.style.background = c; b.dataset.c = c; return b; }), btn("Follow the lights", () => lavaIs(null), "s"));
$("lavaOwn").oninput = e => lavaIs(e.target.value); $("lavaClose").onclick = lava;
$("snd").onclick = () => { sound.on = !sound.on; keepLocal("sound", sound.on); showSnd(); if (sound.on) { sound.flip(3); heard(); } };
$("sndVol").value = local("sndVol", 60); shopVolume($("sndVol").value / 100); $("sndVol").oninput = e => { keepLocal("sndVol", +e.target.value); shopVolume(e.target.value / 100); }; $("sndVol").onchange = () => sound.flip(); showSnd();
const rename = async () => { const n = await ask("What's the shop called?", local("shopName", DEFAULT)); if (typeof n === "string") { keepLocal("shopName", n); shop.setName(n); document.title = n; } }, DEFAULT = "Spin Again Records";
const openDesk = () => { closeDrawer(); $("lava").hidden = true; $("tip").hidden = true; if (!$("desk").hidden && !folding) return $("q").focus(); folding?.cancel(); folding = null; $("desk").hidden = false; shop.menuUp(false); deskMove(false); $("q").focus({ preventScroll: true }); }, closeDesk = () => { if (folding) return; $("shop").focus(); const a = folding = deskMove(true); if (a) a.onfinish = putDesk; else putDesk(); };
const ringBell = () => { sound.bell(); shop.ring(); if (document.body.dataset.view == "room") return openDesk(); toRoom(); setTimeout(() => document.body.dataset.view == "room" && openDesk(), 1100); }; $("ring").onclick = ringBell; $("deskClose").onclick = closeDesk; $("desk").onkeydown = e => { if (e.key === "Escape") { e.stopPropagation(); closeDesk(); } };
$("desk").onsubmit = tryTo(async e => { e.preventDefault(); const s = $("q").value.trim(); if (!s) return; $("q").blur();
  if (/^(https?:\/\/|www\.)|(youtube\.com|youtu\.be|soundcloud\.com)\//i.test(s)) { const r = await api.link(s); $("q").value = ""; const sc = r.source == "soundcloud" && r.tracks[0].scUrl;
    if (/\/users\//.test(sc)) return clerk(r.title, () => soundcloudRecords(sc), "That artist has no public tracks.");
    if (/\/playlists\//.test(sc)) { const l = await soundcloudRecords(sc); if (l.length) r.tracks = l.flatMap(x => x.tracks); }
     dig = { slot: "clerk", title: "Clerk's pulls", recs: [r], at: 0 }; pileOf.set("clerk", dig); resume(dig); return pullOut(r); }
  clerk(`Results for ${s}`, () => api.search(s)); });
$("binSel").onchange = e => { const b = bins.find(x => x.id === e.target.value); e.target.value = ""; if (b) openBin(b); };

/* ---------- the tour (first visit, or from the settings) ---------- */
const plain = () => { gear(false); $("lava").hidden = true; closeDrawer(); putDesk(); }, inRoom = () => { plain(); if (document.body.dataset.view != "room") toRoom(); }, near = id => () => $(id).getBoundingClientRect();
const inBin = () => { plain(); if (document.body.dataset.view != "dig") { if (held) goBack(); else if (dig?.bin) toDig(); else openBin(byId(floor[Math.min(2, floor.length - 1)])); } };
const HOWS = 5;      // raise this when these cards change, and everyone sees them once more
const HOW = [
  { title: "Music earns tokens", text: "You get a token for every 30 minutes of music you listen to, whatever you play. Hear a whole album or mixtape and you get a bonus token.", go: inRoom, at: () => shop.spot("player") },
  { title: "Spend them behind you", text: "Press Turn around to find the curio machine, then click it to spend a token. What comes out is a surprise. The dish only holds 3, so use them up.", go: () => { plain(); if (document.body.dataset.view != "back") toBack(); }, at: () => shop.spot("machine") },
  { title: "New: shop colors", text: "The paint bucket is where you change how the shop looks. Colors you win at the machine work on the record player, TV, tape player, carpet, couch and the machine itself.", go: inRoom, at: near("paintBtn") },
];
// people who already know the shop get this one first: a gold token with two sides, and it's theirs to keep
const NEWS = [{ look: "gold front", title: "\u201cThe Flip Side\u201d", text: "Version 1.3", go: inRoom }, { look: "gold", flip: true, title: "Feature Update Version 1.3!", text: "Turn around and there's a whole other half of the shop: a couch, a curio machine, and a back room behind the beads. This token is yours. Spend it at the machine!", go: inRoom }];
const tour = createTour({ onFlip: () => sound.click(), onEnd: all => { keepLocal("toured", 1); keepLocal("howTokens", HOWS); curios.gift(); if (all) inRoom(); $("shop").focus({ preventScroll: true }); }, steps: [
  { title: () => `Welcome to ${local("shopName", DEFAULT)}`, text: "A basement full of records from YouTube Music and SoundCloud. Here's how to dig, listen and keep what you like. It takes about a minute.", go: inRoom },
  { title: "Pick a bin", text: "Every bin is a genre. Click one to walk up to it. The records change each time you restock, so there's always more to find.", go: inRoom, at: () => shop.spot("bin", floor[Math.min(2, floor.length - 1)]) },
  { title: "Flip through", text: "Scroll, drag, or press W and S or the up and down keys to flip. Click a divider tab to jump to that artist, or any sleeve to bring it forward.", go: inBin, at: () => shop.spot("dig") },
  { title: "Found something?", text: "Pull it out to see the track list. Play it to hear it now. Add it to your stack for later. Found a good one? Pull it out and choose Share to send it to a friend.", go: inBin, at: near("digBtns") },
  { title: "Listen", text: "The record goes on the turntable and its video plays on the TV. Pause, skip, set the volume, or flip to side B. You can go back to digging while it plays.", go: () => { plain(); if (document.body.dataset.view != "play") toPlayer(); }, at: () => shop.spot("player") },
  { title: "Make a mixtape", text: "The tape player by the turntable is for mixtapes. Pick songs from any records, put them in order on side A and side B, and name it. Then play it here or send it to a friend.", go: () => { plain(); if (document.body.dataset.view != "play") toPlayer(); }, at: () => shop.spot("tape") },
  { title: "Your stack and crates", text: "The stack is what you want to hear next. Crates are for keeps: choose Keep it on any record and it's saved, even after you close the shop. Both are under this button. If crates crowd the floor, put some away.", go: inRoom, at: near("mine") },
  { title: "Ring the bell", text: "Looking for something? Ring the bell on the counter. Search for an artist or album, or paste a YouTube or SoundCloud link. The clerk puts what turns up in the Clerk's pulls bin.", go: inRoom, at: () => shop.spot("bell") },
  { title: "Make it your shop", text: "Ring the bell and choose Change the bins to get here. Make a bin for any genre, edit the artists in it, put bins away, or bring others out of storage.", go: () => { inRoom(); openDrawer("bins"); }, at: near("drawer") },
  ...HOW,
  { title: "That's the shop", text: "Sound levels and this tour are under the cog. Have a poke around while you're here. Not everything is just decoration.", go: inRoom, at: near("gear") },
] });
$("tourBtn").onclick = () => tour.start();

/* ---------- looking out of the window ---------- */
const seen = new Set(local("seen", []).filter(id => id != "lostcat")); let quiet;
const spotted = (id, words) => { if (document.body.dataset.view != "window") return; seen.add(id); keepLocal("seen", [...seen]); $("winSay").textContent = words; tally(); clearTimeout(quiet); quiet = setTimeout(() => { $("winSay").textContent = "All quiet. Give it a minute."; }, 20000); };
const tally = () => { const n = seen.size, all = shop.street.total; $("winCount").textContent = n >= all ? `You've seen all ${all} things that happen out here.` : `You've seen ${n} of ${all} things that happen out here.`; };
function lookOut() { closeDrawer(); setView("window"); shop.goto("window"); $("winSay").textContent = "All quiet out there. Give it a minute."; shop.street.soon(); tally(); const on = shop.street.now()[0]; if (on) spotted(...on); }

/* ---------- the back room, through the beads: built the first time you go in ---------- */
let den = null, making = null;
const denLoad = on => { $("denLoad").classList.toggle("on", on); $("denLoad").lastElementChild.textContent = on ? "Loading the back room..." : ""; }, pause = ms => new Promise(q => setTimeout(q, ms));
async function makeDen() {
  const [mod] = await Promise.all([import("./back/index.js"), pause(450)]);      // the record has to be up and spinning before the hard work starts
  const d = await mod.createBackRoom({ $, el, btn, local, keepLocal, sound, purr, low: new URLSearchParams(location.search).has("low"), owned: () => prizeStore.items?.found ?? [], binName: id => bins.find(b => b.id === id)?.name,
    showBack: t => { $("back").textContent = t; }, toShop: () => { outside(); toRoom(); }, toMachine: () => { outside(); toMachine(); }, toBin: id => { outside(); openBin(bins.find(b => b.id === id)); } });
  await d.warm(); return d;
}
async function toDen(prize) {
  if (document.body.dataset.view == "den") return; closeDrawer(); gear(false); setView("den"); $("back").textContent = "Back to the shop"; const there = shop.goto("door"); shop.brush(); sound.flip(3);
  try {
    await there; if (document.body.dataset.view != "den") return;
    if (!den) { denLoad(true); const least = pause(1400); try { den = await (making ??= makeDen()); } finally { making = null; } if (document.body.dataset.view == "den") await least; }
    if (document.body.dataset.view != "den") return; if (catHere) { shop.setCat(null); catHere = null; } catDue = Infinity;      // Reverb beats you to it, by whatever way cats use
    den.enter(prize, shop.outlook()); setTimeout(() => denLoad(false), 120); setTimeout(() => { if (document.body.dataset.view == "den") shop.rest(true); }, 700);
  } catch (e) { console.error(e); denLoad(false); say("The door's stuck. Try again in a moment."); toBack(); }
}
const outside = () => { shop.rest(false); shop.stand("out"); };

/* ---------- Reverb: he comes and goes, but never while you're looking ---------- */
const MIN = 6e4, spell = (a, z) => Date.now() + (a + Math.random() * (z - a)) * MIN; let catHere = null, catDue = 0, hello = false;
function catArrive(quiet, spots) { const last = local("catSpot", ""), left = spots.filter(s => s !== last); if (!left.length) return; catHere = left[Math.floor(Math.random() * left.length)]; keepLocal("catSpot", catHere); shop.setCat(catHere); hello = true; catDue = spell(4, 8); if (!quiet) jingle(); }
function catTick() {
  if (Date.now() < catDue) return; const away = document.hidden, unseen = s => away || !shop.sees(s);
  if (!catHere) catArrive(away, SPOTS.filter(unseen)); else if (unseen(catHere)) { shop.setCat(null); catHere = null; catDue = spell(3, 7); }
}
const catIn = () => { if (!local("pets", 0) || Math.random() < .5) catArrive(true, SPOTS); else catDue = spell(1.5, 4); setInterval(catTick, 2500); };      // until you've met him, he's always in when you open up
function pet() {
  if (!shop.cat) return; shop.cat.pet(); purr(); const n = local("pets", 0) + 1; keepLocal("pets", n); if (n == 1) { hello = false; return say("You found Reverb! He comes and goes. Listen for his bell."); }
  if (shop.cat.asleep) return say("Reverb opens one eye, then goes back to sleep."); const lines = hello ? ["Reverb came to see you.", "Reverb remembers you.", "Reverb bumps his head on your hand."] : ["Reverb purrs.", "Reverb leans into it.", "Reverb would like you to keep going.", ...(player.track ? ["Reverb likes this one."] : [])];
  if (hello) { hello = false; catDue = Math.max(catDue, Date.now() + 3 * MIN); } say(lines[Math.floor(Math.random() * lines.length)]);      // say hello and he stays a while longer
}

/* ---------- the zine rack ---------- */
let zines = [], reading = null, at = 0, fold;
const stock = async () => { try { zines = await api.zines(); await shop.setZines(zines); if (reading) shop.zineOut(reading.id); } catch {} };      // read again on every visit, so a zine dropped in the folder just turns up
// the one on the coffee table: every zine on the rack, without getting up
async function toMags() {
  sound.page(); await stock(); if (document.body.dataset.view != "sit" || reading) return; const pick = z => { $("mags").hidden = true; readZine(z); };
  $("magList").replaceChildren(...zines.map(z => el("button", { type: "button", onclick: () => pick(z) }, el("img", { src: z.pages[0], alt: "", loading: "lazy" }), el("span", { textContent: z.title })))); $("magNone").hidden = zines.length > 0; $("mags").hidden = false; $("tip").hidden = true; ($("magList").firstChild ?? $("magsClose")).focus({ preventScroll: true });
}
$("magsClose").onclick = () => { $("mags").hidden = true; };
function toRack() { closeDrawer(); setView("zine"); sound.click(); shop.goto("zine"); stock(); }
let turning = 0;
function leafs(mover = -1) {        // Flat layers, in a set order. Only the pages you can see are drawn: the top one on each side, what a turning page uncovers, and the turning page. At rest the next ones along wait underneath, already painted.
  const n = reading.pages.length, L = $("book").children, last = L.length; [...L].forEach((l, i) => { l.classList.toggle("over", i < at); l.style.zIndex = i === mover ? 999 : i < at ? i + 1 : last - i; const top = mover < 0 ? [at - 2, at - 1, at, at + 1] : [mover - 1, mover, mover + 1]; l.classList.toggle("off", !top.includes(i)); });
  $("book").classList.toggle("shut", at == 0); $("book").classList.toggle("done", at == last && last > 0); const a = at * 2, b = a + 1; $("pgNow").textContent = at == 0 ? "Front cover" : a >= n ? "Back cover" : `Pages ${a} and ${b}`; $("pgPrev").disabled = at == 0; $("pgNext").disabled = at == last || last == 1 && n < 2;
}
function turn(by) { const to = Math.max(0, Math.min($("book").children.length, at + by)); if (to === at) return; const me = ++turning, mover = Math.min(at, to), l = $("book").children[mover]; if ($("book").dataset.busy) for (const x of $("book").children) x.getAnimations().forEach(a => a.finish()); at = to; $("book").dataset.busy = 1; sound.page(); leafs(mover); Promise.allSettled(l.getAnimations().map(a => a.finished)).then(() => { if (me !== turning || !reading) return; delete $("book").dataset.busy; leafs(); }); }
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function carry(out) {                    // the cover grows out of its pocket, or shrinks back into it
  const from = shop.zineBox(document.body.dataset.view == "sit" ? "table" : reading.id), l = $("book").getBoundingClientRect(); if (!from || still()) return null; const w = l.width / 2, x = innerWidth, cx = l.left + l.width / 2, cy = l.top + l.height / 2; if (!w || !x) return null;
  return $("desktop").animate([{ transform: `translate(${from.left + from.width / 2 - cx}px,${from.top + from.height / 2 - cy}px) scale(${from.width / w})`, transformOrigin: `${cx - $("desktop").getBoundingClientRect().left}px ${cy - $("desktop").getBoundingClientRect().top}px` }, { transform: "none", transformOrigin: `${cx - $("desktop").getBoundingClientRect().left}px ${cy - $("desktop").getBoundingClientRect().top}px` }], { duration: out ? 420 : 280, easing: out ? "cubic-bezier(.2,.85,.3,1)" : "ease-in", direction: out ? "normal" : "reverse" });
}
async function readZine(z) {
  const cover = new Image(); cover.src = z.pages[0]; try { await cover.decode(); } catch { return say("That one's stuck together. Its pages wouldn't open."); } if (!["zine", "sit"].includes(document.body.dataset.view) || reading) return;
  fold?.cancel(); turning++; delete $("book").dataset.busy; reading = z; at = 0; closer(false); $("book").style.setProperty("--ar", (cover.naturalWidth / cover.naturalHeight).toFixed(4)); const leaves = [];
  for (let i = 0; i < z.pages.length; i += 2) { const side = k => k < z.pages.length ? el("img", { src: z.pages[k], alt: `${z.title}, page ${k + 1}`, draggable: false, decoding: "sync" }) : el("i"); leaves.push(el("div", { className: "leaf" }, side(i), side(i + 1))); }
  await Promise.allSettled(leaves.flatMap(l => [...l.querySelectorAll("img")].slice(0, 2)).slice(0, 4).map(i => i.decode())); if (reading !== z) return; $("book").replaceChildren(...leaves); $("readTitle").replaceChildren(z.title, ...(z.by ? [el("small", { textContent: "by " + z.by })] : [])); $("reader").hidden = false; $("back").textContent = "Put it back"; leafs(); sound.page(); shop.zineOut(z.id); $("pgNext").focus({ preventScroll: true }); carry(true);
}
function shut(now) {
  if (!reading) return; const z = reading, done = () => { fold = null; $("reader").hidden = true; $("book").replaceChildren(); shop.zineOut(null); }; closer(false); if (!now) { sound.page(); fold = at == 0 ? carry(false) : null; } reading = null; $("back").textContent = document.body.dataset.view == "sit" ? "Get up" : "Back to the shop"; $("shop").focus({ preventScroll: true });
  if (fold) { $("reader").inert = true; fold.onfinish = fold.oncancel = () => { $("reader").inert = false; done(); }; } else done();
}
const closer = v => { $("desktop").classList.toggle("big", v); $("pgBig").setAttribute("aria-pressed", v); $("pgBig").textContent = v ? "Whole page" : "Look closer"; if (v) { const d = $("desktop"); d.scrollLeft = (d.scrollWidth - d.clientWidth) / 2; d.scrollTop = 0; } };
$("pgNext").onclick = () => turn(1); $("pgPrev").onclick = () => turn(-1); $("pgBack").onclick = () => shut(); $("pgBig").onclick = () => closer(!$("desktop").classList.contains("big"));
{ let grab = null; const d = $("desktop"); d.onpointerdown = e => { grab = [e.clientX, e.clientY, d.scrollLeft, d.scrollTop, false]; }; d.onpointermove = e => { if (!grab || !e.buttons) return; const x = e.clientX - grab[0], y = e.clientY - grab[1]; if (Math.hypot(x, y) > 7) grab[4] = true; if (d.classList.contains("big") && e.pointerType == "mouse") { d.scrollLeft = grab[2] - x; d.scrollTop = grab[3] - y; } };
  d.onclick = e => { const g = grab; grab = null; if (g?.[4]) return; const b = $("book").getBoundingClientRect(), mid = b.left + b.width / 2, x = e.clientX; if (e.clientY < b.top || e.clientY > b.bottom || x < (at == 0 ? mid : b.left) || x > (at == $("book").children.length ? mid : b.right)) return shut(); turn(x > mid ? 1 : -1); }; }

/* ---------- making a zine: the maker is its own page (maker.html), laid over the shop so the record keeps playing ---------- */
let bench = null;
const roomForUs = () => { const b = $("left").getBoundingClientRect(); bench?.contentWindow.beside?.(b.bottom + 14, !$("dock").hidden); }; new ResizeObserver(roomForUs).observe($("left"));
function toMaker() { if (bench) return; closeDrawer(); setView("make"); $("back").textContent = "Back to the rack"; sound.page(); bench = el("iframe", { src: "maker.html", title: "Zine maker" }); $("maker").replaceChildren(bench); $("maker").hidden = false; shop.rest(true); }
function closeMaker() { bench = null; $("maker").hidden = true; $("maker").replaceChildren(); shop.rest(false); toRack(); }
let leaving = false; async function leaveMaker() { if (leaving) return; leaving = true; try { await bench?.contentWindow.leave?.(); closeMaker(); } catch (e) { say(e.message); } finally { leaving = false; } }
window.zineMaker = { sound: k => sound[k]?.(), ready: () => { roomForUs(); bench?.contentWindow.focus(); }, async racked(id, news = "It's on the rack.") { closeMaker(); await show(id, news); } };
async function show(id, news) { await stock(); const z = zines.find(z => z.id === id); say(zines.indexOf(z) < 8 ? news : "The rack only holds eight, so this one didn't fit. In the zine maker you can take one off to make room."); if (z) setTimeout(() => readZine(z), 900); }
const zineIn = tryTo(async files => { const got = await takeIn(files); shut(true); if (document.body.dataset.view != "zine") { shop.letGo(false); shop.closeDig(); dig = null; $("msg").hidden = true; toRack(); } await show(got.id, got.again ? "You already had this one." : "It's on the rack."); });
$("pgShare").onclick = () => reading && shareZine(reading); $("addZine").onclick = () => macApp ? say("Drag the zine file from Finder and drop it anywhere in the shop.") : askForZine(zineIn);
addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => { e.preventDefault(); const f = zineFiles(e.dataTransfer.files); const t = tapeFiles(e.dataTransfer.files); if (t.length) tapeIn(t); else if (f.length) zineIn(f); else if (e.dataTransfer.files.length) say("The shop takes zine files and tape files, the kind that end in .zine or .tape."); });
const tapeIn = tryTo(async files => { const got = await takeTapes(files); await tapeStore.load(); shut(true); if (document.body.dataset.view == "make") await leaveMaker(); if (document.body.dataset.view != "tape") toTapes(); tapes.show(got.id); const t = tapes.tape; say(got.again ? "You already had this one." : t.by ? `${t.name} is in your tapes, from ${t.by}.` : `${t.name} is in your tapes.`); });
$("tpGot").onclick = () => macApp ? say("Drag the tape file from Finder and drop it anywhere in the shop.") : askForZine(tapeIn, ".tape");
$("makeBtn").onclick = toMaker;

/* ---------- open the shop ---------- */
const openClerk = () => { const p = pileOf.get("clerk"); if (p?.recs.length) return resume(p); say("Ask for something and the clerk will pull records for you."); openDesk(); };
const onTap = u => { const f = { bin: () => u.id == "clerk" ? openClerk() : openBin(bins.find(b => b.id === u.id)), crate: () => openCrate(u.id), player: () => document.body.dataset.view == "room" && toPlayer(), stack: () => openDrawer("stack"), tape: toTapes, switch: lights, sign: rename, window: () => document.body.dataset.view == "window" ? (weather(!isRain), sound.click()) : lookOut(), store: () => openDrawer("crates"), incense, lava, cat: pet, couch: sit, machine: () => document.body.dataset.view == "machine" ? curios.turn() : toMachine(), door: () => toDen(), rack: toRack, mag: toMags, zine: () => { if (document.body.dataset.view == "room") return toRack(); const z = zines.find(z => z.id === u.id); z ? readZine(z) : toMaker(); }, flyer: friend, bell: ringBell, gold: () => say("The fourth pressing. Version 1.3, \u201cThe Flip Side,\u201d December 2026."), record: () => u.id === dig.at ? pullOut() : flip(u.id - dig.at), tab: () => flip(u.id - dig.at), held: () => held?.sides && playRec(held), disc: () => {
  if (document.body.dataset.view == "pull") return held?.sides && playRec(held); const t = player.track; if (!t || !(u.frac >= 0 && u.frac <= 1)) return; const s = t.rec.sides[sideOf(t.rec, t)], tot = s.reduce((a, x) => a + (x.seconds || 200), 0); let at = 0; for (const x of s) { at += (x.seconds || 200) / tot; if (u.frac <= at) return jump(x); } } }[u.type]; f?.(); };
const tipFor = u => ({ bin: () => u.id == "clerk" ? "Clerk's pulls" : bins.find(b => b.id === u.id)?.name, crate: () => store.crates.find(c => c.id === u.id)?.name, player: () => document.body.dataset.view == "room" ? "Turntable" : "", stack: () => "My stack", tape: () => "Mixtapes", switch: () => isNight ? "Lights on" : "Night mode", sign: () => "Rename the shop", window: () => document.body.dataset.view != "window" ? "Look outside" : isRain ? "Clear skies" : "Make it rain", store: () => u.id == 1 ? "A crate you put away" : `${u.id} crates you put away`, cat: () => "Pet Reverb", couch: () => "Sit down", machine: () => document.body.dataset.view == "machine" ? curios.tip() : "The curio machine", door: () => "The back room", clock: () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }), rack: () => "Zines", mag: () => "Read a zine", zine: () => document.body.dataset.view == "room" ? "Zines" : zines.find(z => z.id === u.id)?.title || "Make a zine", lava: () => "Change the lamp color", bell: () => "Ring the bell", gold: () => "Fourth pressing, version 1.3", flyer: () => `Dig through ${FRIEND.name}'s records`, incense: () => isLit ? "Put out the incense" : "Light the incense", record: () => u.id !== dig?.at && dig?.recs[u.id] ? line(dig.recs[u.id]) : "", tab: () => "", held: () => "Play it", disc: () => document.body.dataset.view == "pull" ? "Play it" : "Drop the needle here" })[u.type]?.();
(async () => {
  // the first time, and after an update, this Mac or PC has to prepare the graphics from scratch, so say so if it takes a while
  const note = setTimeout(() => { $("loading").textContent = "Unlocking the shop... The first time takes the longest."; }, 2500);
  try {
    shop = window.shop = await createShop({ canvas, art, shopName: local("shopName", DEFAULT), night: isNight, low: new URLSearchParams(location.search).has("low"), on: { tap: onTap, frame: onFrame, hover: (u, e) => { const t = u && $("loading").style.opacity === "0" && tipFor(u); $("tip").hidden = !t; if (t) { $("tip").textContent = t; $("tip").style.left = Math.min(e.clientX, innerWidth - 200) + "px"; $("tip").style.top = Math.min(e.clientY, innerHeight - 60) + "px"; } } } });
  } catch (e) { clearTimeout(note); console.error(e); $("loading").textContent = "The shop needs 3D graphics (WebGL), and this browser has them turned off. Try Chrome or Safari."; return; }
  document.title = local("shopName", DEFAULT); shop.street.onEvent = spotted; shop.street.onPass = (kind, secs, dir, wet) => traffic(kind, secs, dir, wet, document.body.dataset.view == "window" ? 1 : .5);
  let shelf; try { [shelf] = await Promise.all([api.bins(), store.load(), tapeStore.load(), prizeStore.load().catch(() => {})]); } catch (e) { clearTimeout(note); $("loading").textContent = e.message; return; }
  takeBins(shelf); refresh(); stock(); catIn(); shop.setTapes(tapeStore.items, tapes.loaded); lavaIs(local("lava", null)); paints.dress(); curios.dish(); if (!isLit) shop.incense(false); if (isRain) weather(true); setStack(stack); drawSide(); player.onChange(); await shop.unlock(); clearTimeout(note); $("loading").style.opacity = 0; $("shop").focus({ preventScroll: true }); if (!local("toured", 0)) tour.start(); else if (local("howTokens", 0) < HOWS) tour.start([...NEWS, ...HOW], { first: "Flip it over", skip: "Skip", last: "Got it" });
})();

/* ---------- updates (only the installed Mac and Windows apps ever offer one) ---------- */
async function checkUpdate() {
  let u; try { u = await api.update(); } catch { return; }
  if (u.version) $("build").textContent = "Build " + u.version;
  if (!u.available || local("skipUpdate", "") === u.available) return;
  $("updateText").textContent = "There's a new version of the shop. It takes a few seconds, and your crates, tapes and bins stay as they are."; $("update").hidden = false;
  $("updateNo").onclick = () => { keepLocal("skipUpdate", u.available); $("update").hidden = true; };
  $("updateGo").onclick = async () => {
    $("updateGo").disabled = $("updateNo").disabled = true; $("updateText").textContent = "Updating...";
    try {
      const { version } = await api.install();
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 700)); try { if ((await api.update()).version === version) return location.reload(); } catch {} }
      $("updateText").textContent = "Updated. Close the shop and open it again to finish.";
    } catch (e) { $("updateText").textContent = e.message; $("updateGo").disabled = $("updateNo").disabled = false; }
  };
}
setTimeout(checkUpdate, 3000); setInterval(checkUpdate, 6 * 3600 * 1000);
