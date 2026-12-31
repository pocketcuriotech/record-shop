// The zine maker. Opens inside the shop so the record keeps playing, and works on its own at /maker.html too. press.js does the drawing.
import { W, H, FONTS, INK, PAPER, uid, setType, fit, STICKERS, trace, drawPage, finished, onPicture, picture, words, pic, sticker, blankPage, LAYOUTS } from "./press.js";
import { shareZine, takeIn, zineFiles, askForZine, macApp } from "./swap.js";
const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const shop = parent !== window && parent.zineMaker || null, noise = k => shop?.sound(k);      // the shop around us, if there is one
const local = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
async function call(path, body) {
  let r; try { r = await fetch(path, body && { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Error("The shop isn't answering. Is it still open?"); }
  const got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error || "Something went wrong."); return got;
}
const send = (what, body) => call("/api/zine/" + what, body);
let toastT; function say(text, act, fn) { $("toast").replaceChildren(text, ...(act ? [el("button", { className: "s", textContent: act, onclick: () => { $("toast").classList.remove("show"); fn(); } })] : [])); $("toast").classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => $("toast").classList.remove("show"), act ? 8000 : 4500); }
const tryTo = fn => async (...a) => { try { return await fn(...a); } catch (e) { say(e.message); } };

let zine = null, zid = "", rev = 0, open = 0, side = 1, sel = null, mode = "page", typing = null, k = 1;      // open: which spread. side: 0 left, 1 right
const base = () => `/my-zines/${zid}/`;
const at = (s = side) => { const i = open * 2 - 1 + s; return i >= 0 && i < zine.pages.length ? i : -1; }, page = (s = side) => zine.pages[at(s)], chosen = () => sel && page()?.els.find(e => e.id === sel);
const sheets = [...document.querySelectorAll(".sheet")];

/* ---------- undo and saving ---------- */
let past = [], ahead = [], lastKey = "", lastAt = 0, dirty = false, saveT, saving = Promise.resolve();
const snap = () => JSON.stringify([zine.pages, open, side]);
function mark(key = "") { const now = Date.now(); if (key && key === lastKey && now - lastAt < 1200) { lastAt = now; return; } lastKey = key; lastAt = now; past.push(snap()); if (past.length > 120) past.shift(); ahead = []; }
function back(from, to) { if (!from.length) return; stopTyping(); to.push(snap()); [zine.pages, open, side] = JSON.parse(from.pop()); lastKey = ""; sel = null; changed(); paint(); strip(); panel(); }
function changed() { dirty = true; $("saved").textContent = "Saving..."; clearTimeout(saveT); saveT = setTimeout(() => save().catch(() => {}), 700); $("undo").disabled = !past.length; $("redo").disabled = !ahead.length; }
function save() {
  clearTimeout(saveT); return saving = saving.catch(() => {}).then(async () => {
    if (!dirty || !zine) return; dirty = false; try { rev = (await send("save", { id: zid, rev, ...zine })).rev; if (!dirty) $("saved").textContent = "Saved"; } catch (e) { dirty = true; $("saved").textContent = "Not saved"; say(e.message, "Try again", () => save().catch(() => {})); throw e; }
  });
}
addEventListener("beforeunload", e => { if (dirty) { save().catch(() => {}); e.preventDefault(); } });
window.leave = async () => { stopTyping(); if (zine) await save(); };      // the shop calls this before it closes us

/* ---------- drawing the bench ---------- */
let rough = false, painting = 0, fineT; const thumbs = new Map();
function paint(quick) { rough = !!quick; if (!painting) painting = requestAnimationFrame(paintNow); }
function paintNow() {
  painting = 0; if (!zine || $("bench").hidden) return;
  sheets.forEach((c, s) => { const p = page(s); c.classList.toggle("none", !p); if (p) drawPage(c, p, { base: base(), guides: true, hide: typing?.id, q: rough && p.finish == "copier" ? .5 : 1 }); });
  clearTimeout(fineT); if (rough) fineT = setTimeout(() => paint(), 160); else later([at(0), at(1)]); frame();
}
let queue = [], busy = 0; function later(list) { for (const i of list) if (i >= 0 && !queue.includes(i)) queue.push(i); if (!busy) busy = setTimeout(work, 60); }
function work() { busy = 0; const i = queue.shift(), p = zine?.pages[i], c = p && thumbs.get(i); if (c) drawPage(c, p, { base: base(), guides: true, q: p.finish == "copier" ? .5 : 1 }); if (queue.length) busy = setTimeout(work, 12); }
onPicture(url => { if (!zine) return drawShelfCovers(url); const hit = zine.pages.map((p, i) => p.els.some(e => e.src && base() + e.src === url) ? i : -1).filter(i => i >= 0); if (hit.some(i => i === at(0) || i === at(1))) paint(); later(hit); });
const whereAmI = s => s == 0 ? "Front cover" : s * 2 >= zine.pages.length ? "Back cover" : `Pages ${s * 2} and ${s * 2 + 1}`;
function strip() {
  thumbs.clear(); const n = zine.pages.length / 2 + 1; $("strip").replaceChildren(...Array.from({ length: n }, (_, s) => { const kids = [s * 2 - 1, s * 2].map(i => { if (i < 0 || i >= zine.pages.length) return el("i"); const c = el("canvas", { width: 156, height: 241 }); thumbs.set(i, c); return c; }); const b = el("button", { className: "pair", onclick: () => goto(s) }, ...kids, el("span", { textContent: whereAmI(s) })); b.setAttribute("aria-current", s === open); return b; })); later(zine.pages.map((_, i) => i)); marks();
}
function marks() { const inner = open > 0 && open * 2 < zine.pages.length; [...$("strip").children].forEach((b, i) => { b.setAttribute("aria-current", i === open); if (i === open) b.scrollIntoView({ block: "nearest" }); }); $("where").textContent = whereAmI(open); $("prev").disabled = open == 0; $("next").disabled = open * 2 >= zine.pages.length; $("dropSpread").disabled = !inner || zine.pages.length <= 4; $("addSpread").disabled = zine.pages.length >= 40; $("undo").disabled = !past.length; $("redo").disabled = !ahead.length; }
function goto(s, which) { stopTyping(); s = Math.max(0, Math.min(zine.pages.length / 2, s)); if (s !== open) noise("page"); open = s; side = which ?? (at(0) < 0 ? 1 : 0); if (!page()) side = 1 - side; pick(null); marks(); paint(); }
function size() {
  if ($("bench").hidden) return; const m = $("mat"), near = m.classList.contains("near"), w = m.clientWidth - 24, h = m.clientHeight - 40; let pw = Math.min(w / 2, h * W / H); if (near) pw = Math.min(780, Math.max(pw * 1.8, 560)); pw = Math.max(80, Math.floor(pw)); k = pw / W;
  $("spread").style.setProperty("--pw", pw + "px"); $("spread").style.setProperty("--ph", Math.round(H * k) + "px"); frame(); if (typing) placeTyping();
}
new ResizeObserver(size).observe($("mat"));

/* ---------- picking things up ---------- */
const box = $("box"), over = $("over"), turnBy = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
function frame() {
  const e = chosen(); box.hidden = !e; if (!e) return; Object.assign(box.style, { left: (e.cx - e.w / 2 + side * W) * k + "px", top: (e.cy - e.h / 2) * k + "px", width: e.w * k + "px", height: e.h * k + "px", transform: `rotate(${e.rot || 0}rad)` }); box.classList.toggle("typing", !!typing);
  const kind = e.type + e.id; if (box.dataset.kind === kind) return; box.dataset.kind = kind; const put = (x, y) => { const b = el("b"); b.style.left = (x + 1) * 50 + "%"; b.style.top = (y + 1) * 50 + "%"; b.style.cursor = !x ? "ns-resize" : !y ? "ew-resize" : x == y ? "nwse-resize" : "nesw-resize"; b.onpointerdown = ev => stretch(ev, x, y); return b; };
  const all = [[-1, -1], [1, -1], [1, 1], [-1, 1], ...(e.type == "ink" ? [] : [[-1, 0], [1, 0]]), ...(e.type == "pic" || e.type == "sticker" ? [[0, -1], [0, 1]] : [])]; box.replaceChildren(...all.map(([x, y]) => put(x, y)), el("b", { className: "turn", title: "Turn it", onpointerdown: spin }));
}
function pick(id, s = side) { if (id !== sel || s !== side) { sel = id; side = s; if (mode != "draw") mode = id ? "one" : "page"; panel(); } frame(); }
const spot = ev => { const b = over.getBoundingClientRect(); return [(ev.clientX - b.left) / k, (ev.clientY - b.top) / k]; };      // where the pointer is, across both pages
function under(x, y, s) {
  const p = page(s); if (!p) return null; for (const e of [...p.els].reverse()) {
    if (e.lock) continue; const [dx, dy] = turnBy(x - e.cx, y - e.cy, -(e.rot || 0)), pad = Math.max(0, (46 - Math.min(e.w, e.h)) / 2); if (Math.abs(dx) > e.w / 2 + pad + 6 || Math.abs(dy) > e.h / 2 + pad + 6) continue;
    if (e.type == "ink" && !nearInk(e, dx, dy, 16)) continue; return e;
  } return null;
}
const nearInk = (e, x, y, r) => e.pts.some(([a, b], i) => { const [c, d] = e.pts[i + 1] || [a, b], ax = a * e.w, ay = b * e.h, vx = c * e.w - ax, vy = d * e.h - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(x - ax - vx * t, y - ay - vy * t) < e.size / 2 + r; });
function follow(ev, move, up) { const t = ev.target, id = ev.pointerId; t.setPointerCapture?.(id); const m = e => { if (e.pointerId === id) move(e); }, u = e => { if (e.pointerId !== id) return; t.removeEventListener("pointermove", m); t.removeEventListener("pointerup", u); t.removeEventListener("pointercancel", u); $("gx").style.display = $("gy").style.display = "none"; up?.(e); }; t.addEventListener("pointermove", m); t.addEventListener("pointerup", u); t.addEventListener("pointercancel", u); }
let tapAt = 0, tapId = "";
over.onpointerdown = ev => {
  if (ev.button || ev.target === $("ed")) return; const wasTyping = !!typing; stopTyping(); over.focus({ preventScroll: true }); const [X, Y] = spot(ev), s = X > W ? 1 : 0; if (!page(s)) return pick(null); ev.preventDefault(); if (mode == "draw") return scribble(ev, X, Y, s);
  const e = under(X - s * W, Y, s); if (!e) { tapId = ""; const moved = s !== side; side = s; sel = null; mode = "page"; if (moved || !wasTyping) panel(); return frame(); }
  const again = tapId === e.id && Date.now() - tapAt < 420; tapId = e.id; tapAt = Date.now(); pick(e.id, s); if (mode != "one") { mode = "one"; panel(); } if (again && e.type == "text") { tapId = ""; return type(e); }
  const x0 = e.cx + s * W - X, y0 = e.cy - Y; let started = false;
  follow(ev, m => {
    const [x, y] = spot(m); if (!started) { if (Math.hypot(x - X, y - Y) * k < 4) return; started = true; mark(); }
    let nx = x + x0, ny = y + y0; let to = nx > W ? 1 : 0; if (!page(to)) to = 1 - to; nx = Math.max(to * W - e.w * .4, Math.min(to * W + W + e.w * .4, nx)); ny = Math.max(-e.h * .4, Math.min(H + e.h * .4, ny));
    if (to !== side) { const from = page(); from.els.splice(from.els.indexOf(e), 1); side = to; page().els.push(e); }
    [nx, ny] = m.altKey ? [nx, ny] : line(e, nx - side * W, ny).map((v, i) => i ? v : v + side * W); e.cx = nx - side * W; e.cy = ny; paint(true);
  }, () => { if (started) { changed(); paint(); } });
};
function line(e, x, y) {                 // things click into place on the middle and the margins, and a pink line says so
  const flat = Math.abs(e.rot || 0) < .001, near = 14, tryAt = (v, half, marksAt, full) => { for (const [m, off] of [[full / 2, 0], ...(flat ? [[80, half], [full - 80, -half], [0, half], [full, -half]] : [])]) if (Math.abs(v - off - m) < near) return [m + off, m]; return [v, null]; };
  const [nx, gx] = tryAt(x, e.w / 2, 0, W), [ny, gy] = tryAt(y, e.h / 2, 0, H); Object.assign($("gx").style, { display: gx === null ? "none" : "block", left: ((gx ?? 0) + side * W) * k + "px" }); Object.assign($("gy").style, { display: gy === null ? "none" : "block", top: (gy ?? 0) * k + "px" }); return [nx, ny];
}
function stretch(ev, hx, hy) {
  ev.preventDefault(); ev.stopPropagation(); const e = chosen(), o = { ...e }, a = e.rot || 0, [ax, ay] = turnBy(-hx * o.w / 2, -hy * o.h / 2, a), A = [o.cx + ax, o.cy + ay], [X, Y] = spot(ev), [gx, gy] = turnBy(hx * o.w / 2, hy * o.h / 2, a), off = [o.cx + gx + side * W - X, o.cy + gy - Y]; mark();
  follow(ev, m => {
    const [x, y] = spot(m), [dx, dy] = turnBy(x + off[0] - side * W - A[0], y + off[1] - A[1], -a);
    if (hx && hy) { const f = Math.max(30 / Math.max(o.w, o.h), Math.min(8, (hx * dx * o.w + hy * dy * o.h) / (o.w * o.w + o.h * o.h))); e.w = o.w * f; e.h = o.h * f; if (e.type == "text") { e.size = Math.max(14, Math.min(900, o.size * f)); e.w = o.w * e.size / o.size; e.h = setType(e).h; } if (e.type == "ink") e.size = Math.max(2, o.size * f); }
    else if (hx) e.w = Math.max(e.type == "text" ? e.size * .9 : 16, hx * dx); else e.h = Math.max(16, hy * dy);
    const [cx, cy] = turnBy(hx * e.w / 2, hy * e.h / 2, a); e.cx = A[0] + cx; e.cy = A[1] + cy; if (e.type == "text" && !hy) fit(e); paint(true); reading();
  }, () => { changed(); paint(); });
}
function spin(ev) { ev.preventDefault(); ev.stopPropagation(); const e = chosen(); mark(); follow(ev, m => { const [x, y] = spot(m); let a = Math.atan2(y - e.cy, x - side * W - e.cx) + Math.PI / 2; const q = Math.round(a / (Math.PI / 4)) * Math.PI / 4; if (Math.abs(a - q) < .05) a = q; e.rot = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(e.rot) < 1e-6) e.rot = 0; paint(true); }, () => { changed(); paint(); }); }
over.addEventListener("dblclick", ev => { const [X, Y] = spot(ev), s = X > W ? 1 : 0, e = under(X - s * W, Y, s); if (e?.type == "text" && !typing && mode != "draw") type(e); });

/* ---------- typing on the page ---------- */
function type(e) {
  stopTyping(); if (sel !== e.id) pick(e.id); typing = { id: e.id, e, was: e.text, snap: snap(), starter: e.starter }; const t = typing.t = el("textarea", { id: "ed", value: e.text, spellcheck: true }); t.setAttribute("aria-label", "Words"); over.append(t); placeTyping(); paint(); t.focus({ preventScroll: true }); t.select();
  t.oninput = () => { e.text = t.value; delete e.starter; fit(e); placeTyping(); frame(); }; t.onkeydown = ev => { ev.stopPropagation(); if (ev.key == "Escape") { stopTyping(); over.focus({ preventScroll: true }); } }; t.onblur = () => setTimeout(() => { if (typing?.t === t && !$("panel").contains(document.activeElement)) stopTyping(); }, 0);
}
function placeTyping() { const { e, t } = typing, cut = e.style == "cut", { lh, pad } = setType(e), dark = page().finish == "copier" && page().solid, box = { left: (e.cx - e.w / 2 + side * W + pad) * k, top: (e.cy - e.h / 2 + pad * .3) * k, width: (e.w - pad * 2) * k + 1, height: Math.max(lh, e.h) * k + 2 }; for (const [n, v] of Object.entries(box)) t.style[n] = v + "px"; Object.assign(t.style, { font: `${(cut ? .8 : 1) * e.size * k}px/${lh * k}px ${cut ? "Bowl" : e.font}`, color: e.color, caretColor: dark ? "#fff" : "#1c9bf0", textAlign: e.align, transform: `rotate(${e.rot || 0}rad)`, background: e.style == "strip" ? e.back : "none", height: Math.max(lh, setType(e).lines.length * lh) * k + "px" }); }
function stopTyping() {
  if (!typing) return; const { e, t, was, snap: before } = typing; typing = null; t.remove(); const same = e.text === was;
  if (!same) { past.push(before); ahead = []; lastKey = ""; } if (!e.text.trim()) { const p = zine.pages.find(p => p.els.includes(e)); p.els.splice(p.els.indexOf(e), 1); sel = null; mode = "page"; panel(); } if (!same || !e.text.trim()) changed(); paint();
}

/* ---------- the marker ---------- */
const brush = { color: INK, size: 14, rub: false }, live = $("live");
function scribble(ev, X, Y, s) {
  side = s; const p = page(s); let marked = false; if (brush.rub) { const rub = (x, y) => { const e = [...p.els].reverse().find(e => e.type == "ink" && !e.lock && nearInk(e, ...turnBy(x - e.cx, y - e.cy, -(e.rot || 0)), 14)); if (!e) return; if (!marked) { mark(); marked = true; } p.els.splice(p.els.indexOf(e), 1); if (sel === e.id) sel = null; paint(true); }; rub(X - s * W, Y); return follow(ev, m => { const [x, y] = spot(m); rub(x - s * W, y); }, () => { if (marked) changed(); }); }
  const pts = [[X - s * W, Y]]; live.width = over.clientWidth * devicePixelRatio; live.height = over.clientHeight * devicePixelRatio; live.hidden = false; const g = live.getContext("2d"), f = k * devicePixelRatio, show = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, live.width, live.height); g.setTransform(f, 0, 0, f, s * W * f, 0); g.strokeStyle = brush.color; g.lineWidth = brush.size; g.lineCap = g.lineJoin = "round"; trace(g, { pts, w: 1, h: 1 }); g.stroke(); }; show();
  follow(ev, m => { for (const c of m.getCoalescedEvents?.() || [m]) { const [x, y] = spot(c), q = pts.at(-1); if (Math.hypot(x - s * W - q[0], y - q[1]) > 3) pts.push([x - s * W, y]); } show(); }, () => {
    live.hidden = true; const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), l = Math.min(...xs), t = Math.min(...ys), w = Math.max(8, Math.max(...xs) - l), h = Math.max(8, Math.max(...ys) - t); mark();
    p.els.push({ id: uid(), type: "ink", cx: l + w / 2, cy: t + h / 2, w, h, rot: 0, color: brush.color, size: brush.size, pts: pts.map(([x, y]) => [+((x - l) / w - .5).toFixed(4), +((y - t) / h - .5).toFixed(4)]) }); changed(); paint();
  });
}

/* ---------- putting things on the page ---------- */
const dark = () => page().finish == "copier" && page().solid;
function add(...els) { mark(); const p = page(); p.els.push(...els); sel = els[0].id; mode = "one"; changed(); panel(); paint(); noise("click"); }
function addWords(text) { stopTyping(); const e = words(text || "Your words", "Marker", 64, 150, 620 + page().els.length % 6 * 60, 800, { color: dark() ? "#ffffff" : INK, starter: !text || undefined }); add(e); if (!text) type(e); }
async function upload(source, name) {    // any picture the browser can open, made a sensible size and kept with the zine
  const url = typeof source == "string" ? source : URL.createObjectURL(source), im = new Image(); im.src = url;
  try { await im.decode(); } catch { throw new Error(`${name || "That picture"} won't open. JPG, PNG, GIF and WebP work.`); } finally { if (url !== source) setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const f = Math.min(1, 1600 / Math.max(im.width, im.height)), c = el("canvas", { width: Math.max(1, Math.round(im.width * f)), height: Math.max(1, Math.round(im.height * f)) }), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data; let clear = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { clear = true; break; }
  const { src } = await send("part", { id: zid, data: c.toDataURL(clear ? "image/png" : "image/jpeg", .9).split(",")[1] }); await picture(base() + src).ready; return { src, w: c.width, h: c.height };
}
const takePictures = tryTo(async (files, where) => {
  const list = [...files].filter(f => f.type.startsWith("image/") || /\.(jpe?g|png|gif|webp|heic)$/i.test(f.name)); if (!list.length) return say("That isn't a picture. JPG, PNG, GIF and WebP work.");
  if (where) side = page(where.s) ? where.s : side; const home = page(), hole = where ? [...home.els].reverse().find(e => e.type == "pic" && !e.src && Math.abs(where.x - e.cx) < e.w / 2 && Math.abs(where.y - e.cy) < e.h / 2) : chosen()?.type == "pic" ? chosen() : null; let n = 0; say(list.length > 1 ? "Bringing them in..." : "Bringing it in...");
  for (const f of list) {
    const got = await upload(f, f.name); if (!zine.pages.includes(home)) return; mark();
    if (!n && hole && home.els.includes(hole)) { Object.assign(hole, { src: got.src, zoom: 1, px: .5, py: .5 }); sel = hole.id; }
    else { const s = Math.min(720 / got.w, 900 / got.h), w = got.w * s, h = got.h * s, e = pic((where?.x ?? W / 2) - w / 2 + n * 40, (where?.y ?? H / 2) - h / 2 + n * 40, w, h, { src: got.src }); home.els.push(e); sel = e.id; } n++;
  } side = home === page(0) ? 0 : home === page(1) ? 1 : side; if (page() !== home) sel = null; mode = sel ? "one" : "page"; changed(); panel(); paint(); later([zine.pages.indexOf(home)]); $("toast").classList.remove("show"); noise("click");
});
const coverOf = r => !r.cover ? "" : r.cover.startsWith("/") ? r.cover : "/img?u=" + encodeURIComponent(r.cover), credit = r => [r.artist, r.year].filter(Boolean).join(", ");
const addRecord = tryTo(async r => {
  const home = page(); let src = ""; if (r.cover) { say("Getting the cover..."); src = (await upload(coverOf(r), "That cover")).src; } if (!page() || page() !== home) return; const c = dark() ? "#ffffff" : INK, n = home.els.length % 5 * 30;
  const name = words(r.title, "Bowl", 58, 260 + n, 1010 + n, 580, { color: c }); add(pic(260 + n, 400 + n, 580, 580, { src, edge: "border", rot: -.015 }), name, words(credit(r) || " ", "Elite", 40, 260 + n, 1020 + n + name.h, 580, { color: c })); $("toast").classList.remove("show");
});
const flip = els => { const f = c => c == INK ? "#ffffff" : c == "#ffffff" ? INK : c; for (const e of els) if (e.type != "pic" && e.style != "cut") for (const k of ["color", "fill", "back"]) if (e[k]) e[k] = f(e[k]); return els; };      // black and white trade places, for a page flooded with ink
function useLayout(key) { const p = page(), had = p.els.length; mark(); p.els = LAYOUTS[key][1](); if (p.solid) flip(p.els); sel = null; changed(); paint(); noise("page"); if (had) say("Swapped for the new layout.", "Undo", () => back(past, ahead)); }

/* ---------- the tray on the right ---------- */
const SHADES = ["#1b1a18", "#6f6c66", "#b4b0a6", "#ffffff"], COLORS = ["#1b1a18", "#ffffff", "#f6efdc", "#ffe04a", "#ff8a2a", "#e2412f", "#ff7ab0", "#7b4bd1", "#2e4fd0", "#38b6d8", "#1f8a70", "#8fe88a"], PAPERS = ["#f1eee4", "#ffffff", "#ffe98a", "#ffc2d6", "#bfe6f5", "#c9efb4", "#ffd0a3", "#d9c9f5"], INKS = ["#1b1a18", "#1f3fa8", "#c22a20", "#1b6b4c", "#6b2fa0", "#d02f7c"];
const names = { "#1b1a18": "Black", "#6f6c66": "Dark dots", "#b4b0a6": "Light dots", "#ffffff": "White", "#f6efdc": "Cream", "#ffe04a": "Yellow", "#ff8a2a": "Orange", "#e2412f": "Red", "#ff7ab0": "Pink", "#7b4bd1": "Purple", "#2e4fd0": "Blue", "#38b6d8": "Sky", "#1f8a70": "Green", "#8fe88a": "Light green", "#f1eee4": "Newsprint", "#ffe98a": "Yellow", "#ffc2d6": "Pink", "#bfe6f5": "Blue", "#c9efb4": "Green", "#ffd0a3": "Orange", "#d9c9f5": "Lilac", "#1f3fa8": "Blue", "#c22a20": "Red", "#1b6b4c": "Green", "#6b2fa0": "Purple", "#d02f7c": "Pink" };
const part = (title, ...kids) => el("section", {}, ...(title ? [el("h3", { textContent: title })] : []), ...kids), b = (textContent, onclick, on, className = "s") => { const x = el("button", { type: "button", textContent, onclick, className }); if (on !== undefined) x.setAttribute("aria-pressed", !!on); return x; };
const choose = (now, opts, set) => el("div", { className: "pick" }, ...opts.map(([v, t]) => b(t, () => set(v), v === now)));
function inks(now, list, set, own = true) { const f = v => { const x = el("button", { type: "button", className: "ink", title: names[v] || v, onclick: () => set(v) }); x.style.background = v; x.setAttribute("aria-label", names[v] || v); x.setAttribute("aria-pressed", v === now); return x; }; return el("div", { className: "pick" }, ...list.map(f), ...(own ? [Object.assign(el("input", { type: "color", className: "own", value: now, title: "Any color", onchange: e => set(e.target.value, true) }), { ariaLabel: "Any color" })] : [])); }
const slide = (label, value, min, max, set, step = 1) => { const i = el("input", { type: "range", min, max, step, value }); i.setAttribute("aria-label", label); i.oninput = () => set(+i.value); return i; };
const edit = (key, fn, again = true) => { const e = chosen(); if (!e) return; const t = typing; if (!t) mark(key); fn(e); if (e.type == "text") fit(e); if (t) { placeTyping(); t.t.focus({ preventScroll: true }); if (e.text === t.was) { past.push(t.snap); t.snap = snap(); } } changed(); paint(true); if (again) panel(); };
const reading = () => { const s = $("panel").querySelector("[data-size]"), e = chosen(); if (s && e) s.value = Math.log2(e.size); };
const palette = () => page().finish == "copier" ? SHADES : COLORS;
const panels = {
  page() {
    const p = page(), set = (key, fn) => { mark(key); fn(p); changed(); paint(); panel(); }, locked = p.els.filter(e => e.lock).length, i = at();
    return [el("h2", { textContent: i == 0 ? "Front cover" : i == zine.pages.length - 1 ? "Back cover" : "Page " + (i + 1) }), part("Start with a layout", el("div", { className: "lay" }, ...Object.entries(LAYOUTS).map(([key, [name]]) => el("button", { type: "button", onclick: () => useLayout(key) }, layoutThumb(key), name)))),
      part("How it's printed", choose(p.finish, [["copier", "Photocopied"], ["color", "Full color"]], v => set("", q => { q.finish = v; }))), part("Paper", inks(p.paper, PAPERS, v => set("paper", q => { q.paper = v; }))),
      ...(p.finish == "copier" ? [part("Ink", inks(p.ink, INKS, v => set("ink", q => { q.ink = v; }))), part("", el("div", { className: "pick" }, b("Flood the page with ink", () => set("", q => { q.solid = !q.solid; flip(q.els); }), p.solid)))] : []),
      part("", el("div", { className: "pick" }, b("Print every page like this", () => { mark(); for (const q of zine.pages) Object.assign(q, { finish: p.finish, paper: p.paper, ink: p.ink }); changed(); paint(); strip(); say("Every page now uses this paper and ink.", "Undo", () => back(past, ahead)); }), ...(locked ? [b(locked == 1 ? "Unlock 1 thing" : `Unlock ${locked} things`, () => set("", q => q.els.forEach(e => delete e.lock)))] : []), ...(p.els.length ? [b("Clear this page", () => { set("", q => { q.els = []; }); say("Page cleared.", "Undo", () => back(past, ahead)); })] : []))),
      ...(i > 0 && i < zine.pages.length - 1 ? [part("Move this page", el("div", { className: "pick" }, ...(i > 1 ? [b("Earlier", () => shift(-1))] : []), ...(i < zine.pages.length - 2 ? [b("Later", () => shift(1))] : [])))] : [])];
  },
  one() {
    const e = chosen(); if (!e) return panels.page(); const p = page(), copy = p.finish == "copier", out = [];
    if (e.type == "text") out.push(el("h2", { textContent: "Words" }), part("", el("div", { className: "pick" }, b("Change the words", () => type(e)))), ...(e.style == "cut" ? [] : [part("Lettering", el("div", { className: "pick" }, ...Object.entries(FONTS).map(([f, [n]]) => { const x = b(n, () => edit("", q => { q.font = f; }), e.font === f, "s face"); x.style.fontFamily = f; return x; })))]), part("Size", Object.assign(slide("Size", Math.log2(e.size), Math.log2(20), Math.log2(620), v => edit("size", q => { q.size = 2 ** v; }, false), .01), { id: "" })), part("Lines up", choose(e.align, [["left", "Left"], ["center", "Middle"], ["right", "Right"]], v => edit("", q => { q.align = v; }))), part("Style", choose(e.style, [["plain", "Plain"], ["strip", "On a strip"], ["cut", "Cut-out letters"]], v => edit("", q => { q.style = v; if (v == "strip" && q.back === q.color) q.back = q.color == "#ffffff" ? INK : "#ffffff"; if (v == "cut" && q.color == "#ffffff") { q.color = INK; q.back = "#ffffff"; } }))), part("Color", inks(e.color, palette(), v => edit("c", q => { q.color = v; }))), ...(e.style != "plain" ? [part(e.style == "cut" ? "Scraps" : "Strip", inks(e.back, palette(), v => edit("b", q => { q.back = v; })))] : []));
    if (e.type == "pic") out.push(el("h2", { textContent: e.src ? "Picture" : "Empty frame" }), part("", chooser(e.src ? "Swap it" : "Choose a picture")), ...(e.src ? [part("Look", choose(e.look, copy ? [["photo", "Dots"], ["hard", "High contrast"]] : [["photo", "As it is"], ["dots", "Dots"], ["hard", "High contrast"], ["wash", "One ink"]], v => edit("", q => { q.look = v; }))), ...(!copy && e.look != "photo" ? [part("Ink", inks(e.ink, COLORS, v => edit("i", q => { q.ink = v; })))] : [])] : []), part("Edge", choose(e.edge, [["none", "Clean cut"], ["border", "White border"], ["torn", "Torn"], ["taped", "Taped down"]], v => edit("", q => { q.edge = v; }))), ...(e.src ? [part("Zoom", slide("Zoom", e.zoom, 1, 4, v => edit("z", q => { q.zoom = v; }, false), .01)), part("Slide it sideways", slide("Sideways", e.px, 0, 1, v => edit("x", q => { q.px = v; }, false), .005)), part("Slide it up and down", slide("Up and down", e.py, 0, 1, v => edit("y", q => { q.py = v; }, false), .005))] : []), part("", el("div", { className: "pick" }, b("Fill the whole page", () => edit("", q => { Object.assign(q, { cx: W / 2, cy: H / 2, w: W, h: H, rot: 0 }); const l = page().els; l.splice(l.indexOf(q), 1); l.unshift(q); })))));
    if (e.type == "sticker") out.push(el("h2", { textContent: STICKERS[e.kind]?.[0] || "Sticker" }), part("Color", inks(e.color, palette(), v => edit("c", q => { q.color = v; }))), ...(/c, f/.test(String(STICKERS[e.kind]?.[3])) && !/^(block|star|ring|rule)$/.test(e.kind) ? [part("Second color", inks(e.fill, palette(), v => edit("f", q => { q.fill = v; })))] : []));
    if (e.type == "ink") out.push(el("h2", { textContent: "Marker line" }), part("Color", inks(e.color, palette(), v => edit("c", q => { q.color = v; }))), part("Thickness", slide("Thickness", e.size, 3, 90, v => edit("s", q => { q.size = v; }, false))));
    const order = up => edit("", q => { const l = page().els; l.splice(l.indexOf(q), 1); up ? l.push(q) : l.unshift(q); });
    out.push(part("", el("div", { className: "pick" }, b("Bring to front", () => order(true)), b("Send to back", () => order(false)), b("Copy it", twin), b("Straighten", () => edit("", q => { q.rot = 0; })), b("Lock in place", () => { edit("", q => { q.lock = true; }); pick(null); say("Locked. You can unlock it from the page's own panel."); }), b("Remove", remove)))); return out;
  },
  pictures() { return [el("h2", { textContent: "Add a picture" }), part("", chooser("Choose pictures")), part("", el("p", { textContent: "Scans, photos, screenshots, drawings from your iPad. They're copied into your zine, so the originals stay put." }), el("div", { className: "pick" }, b("Leave an empty frame", () => add(pic(250, 500, 600, 600)))))]; },
  records() {
    const list = el("div"), find = el("input", { id: "find", type: "search", placeholder: "Find a record" }), show = () => { const q = find.value.trim().toLowerCase(); list.replaceChildren(...(crates || []).map(c => [c, c.records.filter(r => !q || [r.artist, r.title, c.name].join(" ").toLowerCase().includes(q))]).filter(([, r]) => r.length).map(([c, recs]) => part(c.name, el("div", {}, ...recs.slice(0, 80).map(r => el("button", { type: "button", className: "rec", onclick: () => addRecord(r) }, el("img", { src: coverOf(r), alt: "", loading: "lazy" }), el("span", { textContent: [r.title, r.artist].filter(Boolean).join(", ") }))))))); if (!list.children.length) list.replaceChildren(el("p", { textContent: !crates ? "Looking through your crates..." : q ? "Nothing like that in your crates." : "Your crates are empty. Keep a record in the shop and it shows up here." })); }; find.oninput = show; show(); getCrates().then(show); return [el("h2", { textContent: "Add a record" }), find, list];
  },
  stickers() { return [el("h2", { textContent: "Stickers" }), el("div", { className: "stick" }, ...Object.entries(STICKERS).map(([kind, [name, w, h, draw]]) => { const c = el("canvas", { width: 150, height: 150 }), g = c.getContext("2d"), f = 132 / Math.max(w, h); g.translate(75, 75); g.scale(f, f); draw(g, w, h, INK, "#ffffff", kind); const x = el("button", { type: "button", title: name, onclick: () => add(sticker(kind, W / 2 - w / 2, H / 2 - h / 2, w, h, dark() ? { color: "#ffffff", fill: INK } : {})) }, c); x.setAttribute("aria-label", name); return x; }))]; },
  draw() { over.classList.toggle("rub", brush.rub); const go = fn => { fn(); panel(); }; return [el("h2", { textContent: "Draw on it" }), el("div", { className: "pick" }, b("Marker", () => go(() => { brush.rub = false; }), !brush.rub), b("Rub out", () => go(() => { brush.rub = true; }), brush.rub)), ...(brush.rub ? [el("p", { textContent: "Drag across a marker line to rub it out." })] : [part("Color", inks(brush.color, palette(), v => go(() => { brush.color = v; }))), part("Thickness", slide("Thickness", brush.size, 3, 90, v => { brush.size = v; }))]), b("Done drawing", () => { mode = "page"; panel(); }, undefined, "b")]; },
};
function panel() { if (!zine) return; if (mode == "one" && !chosen()) mode = "page"; const top = $("panel").scrollTop, was = $("panel").dataset.at, now = mode + (sel || "") + at(); $("panel").dataset.at = now; $("panel").replaceChildren(...panels[mode]()); const s = $("panel").querySelector('[aria-label="Size"]'); if (s) s.dataset.size = 1; $("panel").scrollTop = was === now ? top : 0; over.classList.toggle("pen", mode == "draw"); if (mode != "draw") over.classList.remove("rub"); document.querySelectorAll("[data-mode]").forEach(x => x.setAttribute("aria-pressed", x.dataset.mode === mode)); }
const minis = new Map(); function layoutThumb(key) { let c = minis.get(key); if (!c) { c = el("canvas", { width: 150, height: 232 }); const p = blankPage({ id: "mini" + key, finish: "color", paper: "#ffffff", els: LAYOUTS[key][1]() }); p.els.forEach(e => { delete e.starter; }); drawPage(c, p, { guides: true }); minis.set(key, c); } return c; }
function chooser(label) { if (macApp) return el("div", { className: "zone", textContent: "Drag pictures in from Finder, or copy one and paste it here." }); const f = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => { if (f.files.length) takePictures(f.files); } }); return el("div", { className: "zone" }, el("p", { textContent: "Drag pictures onto the page, paste one, or" }), f, b(label, () => f.click(), undefined, "b")); }
let crates = null; const getCrates = async () => { try { crates = (await call("/api/crates")).crates.filter(c => c.records.length); } catch { crates ||= []; } return crates; };
function remove() { const e = chosen(); if (!e) return; stopTyping(); mark(); const l = page().els; if (l.includes(e)) l.splice(l.indexOf(e), 1); sel = null; mode = "page"; changed(); paint(); panel(); }
function twin() { const e = chosen(); if (e) { stopTyping(); add({ ...structuredClone(e), id: uid(), cx: e.cx + 40, cy: e.cy + 40 }); } }
function shift(by) { stopTyping(); mark(); const i = at(), l = zine.pages; [l[i], l[i + by]] = [l[i + by], l[i]]; const n = i + by; open = Math.ceil(n / 2); side = n % 2 ? 0 : 1; changed(); marks(); paint(); later([i, n]); panel(); }

/* ---------- buttons and keys ---------- */
$("tools").onclick = ev => { const t = ev.target.closest("button"); if (!t) return; if (t.dataset.add) return addWords(); if (t.dataset.mode) { stopTyping(); if (mode === t.dataset.mode) mode = "page"; else { mode = t.dataset.mode; if (mode != "pictures") sel = null; brush.rub = false; if (mode == "draw" && dark()) brush.color = "#ffffff"; else if (mode == "draw" && brush.color == "#ffffff") brush.color = INK; } panel(); frame(); } };
$("undo").onclick = () => back(past, ahead); $("redo").onclick = () => back(ahead, past); $("prev").onclick = () => goto(open - 1); $("next").onclick = () => goto(open + 1);
$("closer").onclick = () => { const on = $("mat").classList.toggle("near"); $("closer").setAttribute("aria-pressed", on); size(); if (on) { const m = $("mat"); m.scrollLeft = side ? m.scrollWidth : 0; } };
$("addSpread").onclick = () => { stopTyping(); mark(); const p = page(), like = p ? { finish: p.finish, paper: p.paper, ink: p.ink } : {}, i = Math.min(zine.pages.length - 1, open * 2 + 1); zine.pages.splice(i, 0, blankPage(like), blankPage(like)); open = (i + 1) / 2; side = 0; sel = null; mode = "page"; changed(); strip(); paint(); panel(); noise("page"); };
$("dropSpread").onclick = () => { stopTyping(); mark(); zine.pages.splice(open * 2 - 1, 2); open = Math.min(open, zine.pages.length / 2); sel = null; mode = "page"; if (!page()) side = 1 - side; changed(); strip(); paint(); panel(); say("Two pages taken out.", "Undo", () => back(past, ahead)); };
$("title").oninput = () => { zine.title = $("title").value; changed(); }; $("all").onclick = tryTo(async () => { stopTyping(); await save(); await toShelf(); });
addEventListener("keydown", ev => {
  if (!zine || ev.target.closest("input:not([type=range]),textarea,select,dialog")) return; const cmd = ev.metaKey || ev.ctrlKey, key = ev.key.toLowerCase(), e = chosen(), go = fn => { ev.preventDefault(); fn(); };
  if (cmd && key == "z") return go(() => ev.shiftKey ? back(ahead, past) : back(past, ahead)); if (cmd && key == "y") return go(() => back(ahead, past)); if (cmd && key == "d" && e) return go(twin); if (cmd || ev.altKey) return;
  if (key == "escape") return go(() => { mode = "page"; sel = null; panel(); frame(); }); const onBtn = ev.target.closest("button,a,input");
  if (e && !onBtn && (key == "backspace" || key == "delete")) return go(remove); if (e?.type == "text" && key == "enter" && !onBtn) return go(() => type(e));
  const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key]; if (step && !ev.target.closest("input")) go(() => { if (!e) return step[0] && goto(open + step[0]); const n = ev.shiftKey ? 40 : 6; mark("nudge"); e.cx += step[0] * n; e.cy += step[1] * n; changed(); paint(true); });
});
const inField = ev => ev.target.closest?.("input,textarea,dialog");
for (const n of ["copy", "cut"]) addEventListener(n, ev => { const e = zine && !inField(ev) && chosen(); if (!e) return; ev.preventDefault(); ev.clipboardData.setData("text/plain", "zine-bit:" + JSON.stringify({ from: zid, e })); if (n == "cut") remove(); });
addEventListener("paste", ev => { if (!zine || inField(ev)) return; const files = [...ev.clipboardData.files]; if (files.length) { ev.preventDefault(); return takePictures(files); } const t = ev.clipboardData.getData("text/plain"); if (!t.trim()) return; ev.preventDefault(); if (t.startsWith("zine-bit:")) { try { const { from, e } = JSON.parse(t.slice(9)); if (e.src && from !== zid) return say("Pictures can't be copied between zines. Drag the original in instead."); add({ ...e, id: uid(), cx: e.cx + 40, cy: e.cy + 40 }); } catch {} } else addWords(t.trim().slice(0, 6000)); });
let hovering; addEventListener("dragover", ev => { ev.preventDefault(); if (!zine || ![...ev.dataTransfer.types].includes("Files")) return; $("drop").hidden = false; clearTimeout(hovering); hovering = setTimeout(() => { $("drop").hidden = true; }, 250); });
addEventListener("drop", ev => { ev.preventDefault(); $("drop").hidden = true; const sent = zineFiles(ev.dataTransfer.files); if (sent.length) return zineIn(sent); if (!zine && ev.dataTransfer.files.length) return say("Zine files end in .zine. For pictures, open a zine first."); if (!zine || !ev.dataTransfer.files.length) return; const [X, Y] = spot(ev), s = X > W ? 1 : 0, on = X >= 0 && X <= W * 2 && Y >= 0 && Y <= H && page(s); takePictures(ev.dataTransfer.files, on ? { s, x: X - s * W, y: Y } : undefined); });

/* ---------- onto the rack ---------- */
async function runCopier(id, pages, tell) { for (let i = 0; i < pages.length; i++) { tell(`Copying page ${i + 1} of ${pages.length}`); noise("page"); await new Promise(r => setTimeout(r, 30)); await send("page", { id, n: i + 1, data: await finished(pages[i], `/my-zines/${id}/`) }); } return send("rack", { id }); }
const zineIn = tryTo(async files => { stopTyping(); if (zine) await save(); const got = await takeIn(files); if (shop) return shop.racked(got.id, got.again ? "You already had this one." : undefined); await toShelf(); say(got.again ? "You already had this one." : "It's on the rack."); });
$("newSent").onclick = () => macApp ? say("Drag the zine file from Finder and drop it here.") : askForZine(zineIn);
const shareMine = z => shareZine({ id: "mine/" + z.id, title: z.title || "this zine" }, z.racked && !z.stale ? null : async tell => { const d = await call("/api/zine?id=" + encodeURIComponent(z.id)); await runCopier(z.id, d.pages, tell); z.racked = true; z.stale = false; await toShelf(); });
$("rackIt").onclick = () => {
  stopTyping(); $("copyTitle").value = zine.title; $("copyBy").value = zine.by || local("zineBy", ""); const left = zine.pages.map((p, i) => p.els.some(e => e.starter || e.type == "pic" && !e.src) ? i + 1 : 0).filter(Boolean), empty = zine.pages.map((p, i) => p.els.some(e => !e.starter && (e.type != "pic" || e.src)) ? 0 : i + 1).filter(Boolean), pages = l => l.length == 1 ? "Page " + l[0] : "Pages " + l.slice(0, -1).join(", ") + " and " + l.at(-1);
  $("copyNote").textContent = [left.length && `${pages(left)} still ${left.length == 1 ? "has" : "have"} sample words or empty frames. Those won't be printed.`, empty.length && `${pages(empty)} will come out blank.`].filter(Boolean).join(" ") || "Every page has something on it. Nice."; $("copyGo").disabled = $("copyNo").disabled = false; $("copyGo").textContent = "Run the copier"; $("copy").showModal();
};
$("copy").oncancel = ev => { if ($("copyGo").disabled) ev.preventDefault(); }; $("copyTitle").onkeydown = $("copyBy").onkeydown = ev => { if (ev.key == "Enter") { ev.preventDefault(); $("copyGo").click(); } };
$("copyGo").onclick = async () => {
  if (!$("copyTitle").value.trim()) { $("copyNote").textContent = "It needs a title first."; return $("copyTitle").focus(); } $("copyGo").disabled = $("copyNo").disabled = true;
  try {
    zine.title = $("title").value = $("copyTitle").value.trim(); zine.by = $("copyBy").value.trim(); keep("zineBy", zine.by); changed(); await save();
    const { id } = await runCopier(zid, zine.pages, t => { $("copyGo").textContent = t; }); $("copy").close(); if (shop) shop.racked(id); else say("It's on the rack.", "Go and see", () => { location.href = "/"; });
  } catch (e) { $("copyNote").textContent = e.message; $("copyGo").textContent = "Try again"; $("copyGo").disabled = $("copyNo").disabled = false; }
};

/* ---------- all your zines ---------- */
let shelf = []; const covers = new Map(), coverBase = z => `/my-zines/${z.id}/`;
function drawShelfCovers(url) { for (const [z, c] of covers) if (!url || url.startsWith(coverBase(z))) drawPage(c, z.cover, { base: coverBase(z), guides: true, q: z.cover.finish == "copier" ? .5 : 1 }); }
async function toShelf() {
  zine = null; sel = null; $("toast").classList.remove("show"); $("bench").hidden = true; $("shelf").hidden = false; document.title = "Make a zine"; shelf = await call("/api/zine"); covers.clear(); const does = (what, text, fn) => b(text, tryTo(fn)), toss = (z, name) => does("bin", "Throw away", async () => { const { undo } = await send("bin", { id: z.id }); await toShelf(); say(`${name} thrown away.`, "Undo", tryTo(async () => { await send("unbin", { name: undo }); await toShelf(); })); });
  const sent = shelf.filter(z => z.got); shelf = shelf.filter(z => !z.got); $("sentHead").hidden = !sent.length; $("mineHead").textContent = shelf.length ? "Your zines" : "Your zines will pile up here";
  $("sent").replaceChildren(...sent.map(z => { const s = z.racked ? "off" : "on"; return el("div", { className: "zine" }, el("img", { src: z.face, alt: "" }), el("b", { textContent: z.title }), el("span", { className: "small", textContent: `${z.by ? `By ${z.by}. ` : ""}${z.racked ? "On the rack." : "Not on the rack."}` }), el("div", { className: "row" }, does(s, z.racked ? "Take off the rack" : "Put on the rack", async () => { await send(s, { id: z.id }); await toShelf(); }), b("Share", () => shareZine({ id: "mine/" + z.id, title: z.title })), toss(z, z.title))); }));
  $("myZines").replaceChildren(...shelf.map(z => { const c = el("canvas", { width: 330, height: 510 }); covers.set(z, c); const name = z.title || "No name yet", o = el("button", { type: "button", className: "open", onclick: () => openZine(z.id) }, c); o.setAttribute("aria-label", "Open " + name); return el("div", { className: "zine" }, o, el("b", { textContent: name }), el("span", { className: "small", textContent: `${z.count} pages. ${z.stale ? "The rack has an older copy." : z.racked ? "On the rack." : "Not on the rack."}` }), el("div", { className: "row" }, b("Open", () => openZine(z.id)), b("Share", () => shareMine(z)), does("copy", "Make a copy", async () => { await send("copy", { id: z.id }); await toShelf(); }), ...(z.racked ? [does("unrack", "Take off the rack", async () => { await send("unrack", { id: z.id }); await toShelf(); })] : []), toss(z, name))); })); drawShelfCovers();
}
const openZine = tryTo(async id => { const d = await call("/api/zine?id=" + encodeURIComponent(id)); zid = id; rev = d.rev; zine = { title: d.title || "", by: d.by || "", pages: d.pages }; past = []; ahead = []; dirty = false; open = 0; side = 1; sel = null; mode = "page"; $("title").value = zine.title; $("saved").textContent = "Saved"; $("shelf").hidden = true; $("bench").hidden = false; size(); strip(); panel(); paint(); });
$("newBlank").onclick = tryTo(async () => { const { id } = await send("new", { title: "", by: local("zineBy", ""), pages: Array.from({ length: 8 }, () => blankPage()) }); await openZine(id); });
$("newCrate").onclick = async () => { $("crateList").replaceChildren(el("p", { textContent: "Looking through your crates..." })); $("pickCrate").showModal(); const all = await getCrates(); $("crateList").replaceChildren(...(all.length ? all.map(c => el("button", { type: "button", className: "rec", onclick: () => { $("pickCrate").close(); fromCrate(c); } }, el("img", { src: coverOf(c.records[0]), alt: "" }), el("span", { textContent: `${c.name}, ${c.records.length} ${c.records.length == 1 ? "record" : "records"}` }))) : [el("p", { textContent: "Your crates are empty. Keep a few records in the shop, then come back." })])); };
const fromCrate = tryTo(async c => {     // a cover, a page for each record, the whole list, and a back cover
  const recs = c.records.slice(0, 13), by = local("zineBy", ""), S = { starter: true }, made = await send("new", { title: c.name, by, pages: [blankPage()] }); zid = made.id; say("Photocopying the sleeves..."); const src = new Array(recs.length).fill("");
  let next = 0; await Promise.all([0, 1, 2].map(async () => { while (next < recs.length) { const i = next++; if (recs[i].cover) try { src[i] = (await upload(coverOf(recs[i]), "A cover")).src; } catch {} } }));
  const four = src.filter(Boolean).slice(0, 4), spots = four.length > 3 ? [[110, 640, -.03], [570, 620, .02], [130, 1060, .025], [560, 1080, -.02]] : [[230, 640, -.02]], big = four.length > 3 ? 430 : 640, head = words(c.name, "Bowl", c.name.length > 14 ? 120 : 170, 60, 90, 980, { style: "cut", align: "center" });
  while (head.h > 460) { head.size *= .85; fit(head); } const cover = blankPage({ els: [head, ...four.slice(0, spots.length).map((s, i) => pic(spots[i][0], spots[i][1], big, big, { src: s, rot: spots[i][2], edge: "border" })), words(recs.length == 1 ? "a zine about one record" : `a zine about ${recs.length} records`, "Elite", 46, 150, 1555, 800, { align: "center", style: "strip", rot: -.01 })] });
  const pages = recs.map((r, i) => { const flip = i % 2, name = words(r.title, "Bowl", r.title.length > 26 ? 66 : 92, 80, 0, 940); while (name.h > 300) { name.size *= .88; fit(name); } const y = 830; name.cy = y + name.h / 2; const who = words(credit(r) || "Unknown", "Marker", 50, 80, y + name.h + 14, 940); return blankPage({ els: [...(flip ? [sticker("record", 90, 170, 540, 540), pic(400, 120, 620, 620, { src: src[i], edge: "border", rot: .02 })] : [sticker("record", 470, 170, 540, 540), pic(80, 120, 620, 620, { src: src[i], edge: "border", rot: -.02 })]), name, who, words("Why did you keep this one? Which song do you go back to?", "Elite", 48, 80, who.cy + who.h / 2 + 34, 940, S)] }); });
  const list = blankPage({ els: [sticker("block", 80, 80, 940, 200, { rot: -.01 }), words("THE WHOLE CRATE", "Anton", 128, 80, 108, 940, { align: "center", color: "#ffffff", rot: -.01 })] }), names = words(c.records.slice(0, 30).map((r, i) => `${i + 1}. ${r.title}${r.artist ? ", " + r.artist : ""}`).join("\n"), "Elite", 44, 80, 340, 940); while (names.h > 1260 && names.size > 20) { names.size *= .93; fit(names); } list.els.push(names);
  const end = blankPage({ solid: true, els: flip(LAYOUTS.back[1]()) }); const all = [cover, ...pages, list, ...(pages.length % 2 == 0 ? [blankPage({ els: [words("NOTES", "Anton", 170, 80, 90, 940, S), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => sticker("rule", 80, 380 + i * 130, 940, 36))] })] : []), end];
  await send("save", { id: zid, rev: made.rev, title: c.name, by, pages: all }); await openZine(zid); if (c.records.length > recs.length) say(`Made pages for the first ${recs.length}. The rest are in the list at the back.`); else $("toast").classList.remove("show");
});

/* ---------- opening up ---------- */
window.beside = (top, docked) => { document.documentElement.style.setProperty("--dock", Math.round(top) + "px"); document.body.classList.toggle("docked", docked); $("shelf").classList.toggle("beside", docked); };      // the shop tells us how much room its own buttons need
$("home").hidden = !!shop; (async () => { await Promise.all([...Object.keys(FONTS)].map(f => document.fonts.load("40px " + f))); shop?.ready(); await toShelf(); })().catch(e => say(e.message));
