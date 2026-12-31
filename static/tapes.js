import { shareTape } from "./swap.js";
import { drawInsert } from "./insert.js";
// Mixtapes: the menu at the tape player, and everything you can do to a tape. A tape is a list of songs, never a recording.
const COLORS = [["Yellow", "#ffe04a"], ["Green", "#8fe88a"], ["Pink", "#ff7ab0"], ["Blue", "#7cc4f0"], ["Orange", "#ff9d4d"], ["Purple", "#c3a1ff"], ["Red", "#ff6f61"], ["White", "#f6efdc"]];
export const TAPE_ICON = '<svg viewBox="0 0 24 16" width="21" height="14" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M2 0h20a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2zm5.5 4.6a2.9 2.9 0 1 0 0 5.8h9a2.9 2.9 0 1 0 0-5.8zm0 1.7a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4zm9 0a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4zM6 16l1.5-3.4h9L18 16z"/></svg>';
const len = t => t.seconds || 200, total = l => l.reduce((n, t) => n + len(t), 0), room = tape => tape.length * 30;      // seconds on one side
const mins = s => s < 60 ? "Full" : `${Math.floor(s / 60)} min left`;

export function createTapes({ $, el, btn, say, ask, art, mmss, store, crates, stack, full, player, sound, api, uid, local, keepLocal, openShare, shopName, start, listen, changed }) {
  let id = local("tapeId", null), from = "crates", crateId = null, found = null, drag = null, opened = new Set(), wait = 0, noted = false, saving; const got = new Map();
  const all = () => store.items, cur = (l = all()) => l.find(t => t.id === id) || l.at(-1), pick = v => { id = v; keepLocal("tapeId", v); };
  const asRec = t => ({ id: "tape:" + t.id, tape: t.id, title: t.name, artist: "Mixtape", cover: "", tracks: [...t.a, ...t.b], sides: [t.a, t.b] }), asList = t => { const rec = asRec(t); return rec.tracks.map(x => ({ ...x, rec })); };
  const onAir = t => player.track?.rec.tape === t?.id && !!t;
  const song = (rec, t) => { const o = { id: t.id, source: t.source, title: t.title, artist: t.artist || rec.artist || "", seconds: Math.round(t.seconds || 0), cover: t.cover || rec.cover || "", album: t.album || rec.title || "", link: t.link || rec.link || "" }; if (t.videoId) o.videoId = t.videoId; if (t.scUrl) o.scUrl = t.scUrl; return o; };
  const blank = l => { const used = l.map(t => t.color), n = l.length + 1; return { id: uid(), name: `Mixtape ${n}`, color: (COLORS.find(c => !used.includes(c[1])) || COLORS[l.length % COLORS.length])[1], length: 90, to: "", by: local("tapeBy", ""), note: "", a: [], b: [] }; };

  async function edit(fn) { try { const r = await store.change(fn); follow(); draw(); changed(); return r; } catch (e) { say(e.message); } }
  // If the tape that's playing was changed, carry on with the new order without interrupting the song.
  function follow() { const t = player.track, tape = t?.rec.tape && all().find(x => x.id === t.rec.tape); if (!tape) return; const l = asList(tape), at = l.findIndex(x => x.id === t.id); if (at >= 0) { player.list = l; player.at = at; player.onChange(); } }
  async function add(rec, track, side, index) {
    const s = song(rec, track), r = await edit(l => {
      if (!l.length) l.push(blank(l)); const t = cur(l); if (t.a.some(x => x.id === s.id) || t.b.some(x => x.id === s.id)) return { have: t };
      const free = [t.a, t.b].map(x => room(t) - total(x)), to = side ?? (len(s) <= free[0] ? 0 : 1); if (len(s) > free[to]) return { full: t, free: side === undefined ? Math.max(...free) : free[to], over: len(s) > room(t) };
      const x = to ? t.b : t.a; x.splice(index ?? x.length, 0, s); return { ok: t, side: to }; });
    if (!r) return; const min = n => Math.max(0, Math.floor(n / 60));
    if (r.ok) { sound.tape(); pick(r.ok.id); draw(); say(`${s.title} is on ${r.ok.name}, side ${r.side ? "B" : "A"}.`); } else if (r.have) say(`That's already on ${r.have.name}.`);
    else say(r.over ? `That runs ${mmss(len(s))}, which is longer than a whole side of this tape.` : `That runs ${mmss(len(s))}, and ${r.full.name} only has ${min(r.free)} min left. Take something off, or start another tape.`);
  }
  const off = sid => edit(l => { const t = cur(l); for (const k of ["a", "b"]) t[k] = t[k].filter(x => x.id !== sid); }).then(() => sound.click());
  async function move(sid, side, index) {
    const no = await edit(l => { const t = cur(l), was = t.a.some(x => x.id === sid) ? 0 : 1, src = was ? t.b : t.a, i = src.findIndex(x => x.id === sid), dst = side ? t.b : t.a; if (i < 0) return; if (was !== side && len(src[i]) > room(t) - total(dst)) return `Side ${side ? "B" : "A"} doesn't have room for that.`; const [s] = src.splice(i, 1); dst.splice(was === side && index > i ? index - 1 : index, 0, s); });
    no ? say(no) : sound.flip();
  }
  // The note saves itself: a moment after you stop typing, and right away when you leave the page.
  // The page remembers whose note it's showing, and a save that finishes late never writes over newer typing.
  let page = null, writing = 0;
  async function words() {
    clearTimeout(saving); saving = null; const t = all().find(x => x.id === page); if (!t) return; const v = { to: $("tpTo").value.trim(), by: $("tpBy").value.trim(), note: $("tpWords").value.trim() }; if (!writing && Object.keys(v).every(k => (t[k] || "") === v[k])) return;
    if (v.by) keepLocal("tapeBy", v.by); writing++; try { await edit(l => { const x = l.find(x => x.id === t.id); if (x) Object.assign(x, v); }); } finally { writing--; }
  }
  const turn = v => { words(); noted = v; sound.page(); draw(); if (v && !cur().note) $("tpWords").focus(); };
  const step = (side, i, d) => { const t = cur(), l = side ? t.b : t.a, s = l[i]; if (i + d < 0) return side ? move(s.id, 0, t.a.length) : undefined; if (i + d >= l.length) return side ? undefined : move(s.id, 1, 0); return move(s.id, side, d > 0 ? i + 2 : i - 1); };
  async function fresh() { const t = await edit(l => { const t = blank(l); l.push(t); return t; }); if (!t) return; noted = false; pick(t.id); sound.tape(); draw(); changed(); $("tpName").focus(); $("tpName").select(); }
  async function resize(n) { const no = await edit(l => { const t = cur(l); if (Math.max(total(t.a), total(t.b)) > n * 30) return true; t.length = n; }); if (no) say("There's too much on this tape to fit on a shorter one."); else sound.click(); }
  const covers = t => [...new Set([...t.a, ...t.b].map(x => x.cover).filter(Boolean))];
  async function share() { await words(); const t = cur(); shareTape(t, { card: () => drawInsert(t, { covers: covers(t).map(u => art(u)), mmss, shop: shopName() }), link }); }
  function link() { const t = cur(), l = [...t.a, ...t.b], ids = l.map(x => x.videoId).filter(Boolean).slice(0, 50), rows = (x, s) => x.length ? [`Side ${s}`, ...x.map((y, i) => `${i + 1}. ${[y.artist, y.title].filter(Boolean).join(", ")}${y.source == "soundcloud" && y.link ? " " + y.link : ""}`)] : [];
    openShare({ title: "Share this tape", what: t.name, big: t.name, small: `A mixtape, ${l.length} song${l.length == 1 ? "" : "s"}`, head: "MADE YOU A TAPE", foot: "Made at " + shopName(), url: ids.length ? "https://www.youtube.com/watch_videos?video_ids=" + ids.join(",") : "", text: `${t.name}, a mixtape from ${shopName()}:\n${[...rows(t.a, "A"), ...rows(t.b, "B")].join("\n")}`, covers: [...new Set(l.map(x => x.cover).filter(Boolean))] }); }

  /* ---------- drawing the menu ---------- */
  const key = (n, k) => { n.dataset.k = k; return n; };
  function line(t, side, s, i, n) {
    const on = onAir(t) && player.track.id === s.id, who = el("span", { className: "who" }, el("b", { textContent: s.title }), el("em", { textContent: s.artist }));
    const row = el("li", { className: "ln" + (on ? " on" : ""), draggable: true }, el("i", { className: "grip", ariaHidden: "true" }), key(btn("", () => { const l = asList(t); listen(l, l.findIndex(x => x.id === s.id)); }, "play", { ariaLabel: `Play ${s.title}` }), "p" + s.id),
      el("span", { className: "mv" }, key(btn("↑", () => step(side, i, -1), "x", { ariaLabel: `Move ${s.title} earlier`, disabled: !side && !i }), "u" + s.id), key(btn("↓", () => step(side, i, 1), "x", { ariaLabel: `Move ${s.title} later`, disabled: !!side && i == n - 1 }), "d" + s.id), key(btn("×", () => off(s.id), "x", { ariaLabel: `Take ${s.title} off the tape` }), "x" + s.id)), el("span", { className: "tm", textContent: mmss(s.seconds) }));
    row.children[1].append(who); row.ondragstart = e => { drag = { id: s.id }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.title); requestAnimationFrame(() => row.classList.add("lift")); }; row.ondragend = endDrag; return row;
  }
  const mark = el("li", { className: "mark" }), endDrag = () => { drag = null; mark.remove(); document.querySelectorAll("#tapes .lift").forEach(x => x.classList.remove("lift")); };
  for (const side of [0, 1]) { const box = $(side ? "tpB" : "tpA"), ol = box.querySelector("ol"); let at = 0;
    box.ondragover = e => { if (!drag) return; e.preventDefault(); const rows = [...ol.querySelectorAll(".ln")]; at = rows.findIndex(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; }); if (at < 0) at = rows.length; const next = rows[at] || ol.querySelector(".hint"); if (mark.nextSibling !== (next || null) || mark.parentNode !== ol) ol.insertBefore(mark, next || null); };
    box.ondragleave = e => { if (!box.contains(e.relatedTarget)) mark.remove(); }; box.ondrop = e => { if (!drag) return; e.preventDefault(); const d = drag, i = at; endDrag(); d.id ? move(d.id, side, i) : add(d.rec, d.track, side, i); }; }

  const tracksOf = async r => got.get(r.id) || (r.tracks ? { ...r } : await full(r));
  function record(r, t) {
    const open = opened.has(r.id), data = r.tracks ? r : got.get(r.id), on = new Set(t ? [...t.a, ...t.b].map(x => x.id) : []), head = key(btn("", async () => { if (opened.delete(r.id)) return draw(); opened.add(r.id); draw(); if (!r.tracks && !got.has(r.id)) { try { got.set(r.id, await tracksOf(r)); } catch (e) { opened.delete(r.id); say(e.message); } draw(); } }, "alb", { ariaExpanded: String(open) }), "r" + r.id);
    head.append(el("img", { alt: "", loading: "lazy", src: art(r.cover) || "data:,", draggable: false }), el("span", {}, el("b", { textContent: r.title }), el("em", { textContent: r.artist })), el("i", { className: "ar", textContent: open ? "−" : "+", ariaHidden: "true" }));
    const rows = !open ? [] : !data ? [el("p", { className: "small pad", textContent: "Reading the sleeve..." })] : data.tracks.length ? data.tracks.map(s => { const has = on.has(s.id), row = el("div", { className: "sg" + (has ? " got" : ""), draggable: !has }, key(btn("", async () => { const f = await full(data); listen(f.tracks.map(x => ({ ...x, rec: f })), f.tracks.findIndex(x => x.id === s.id)); }, "play", { ariaLabel: `Listen to ${s.title}`, title: "Listen" }), "l" + s.id), el("span", { className: "tm", textContent: mmss(s.seconds) }), key(btn(has ? "✓" : "+", () => has ? off(s.id) : add(data, s), "put", { ariaLabel: has ? `Take ${s.title} off the tape` : `Put ${s.title} on the tape`, title: has ? "Take it off the tape" : "Put it on the tape" }), "a" + s.id));
      row.firstChild.append(el("span", { textContent: s.title })); row.ondragstart = e => { drag = { rec: data, track: s }; e.dataTransfer.effectAllowed = "copyMove"; e.dataTransfer.setData("text/plain", s.title); }; row.ondragend = endDrag; return row; }) : [el("p", { className: "small pad", textContent: "None of these songs are available to play." })];
    return el("div", { className: "rec" }, head, ...rows);
  }
  let shown = "", flipping = 0;
  function turnTo(t, side) {              // the big cassette turns over when the side changes
    const now = t.id + side, was = shown; if (now === was) return; shown = now; clearTimeout(flipping); const set = () => { $("tpSide").textContent = side; };
    if (was.slice(0, -1) !== t.id || matchMedia("(prefers-reduced-motion: reduce)").matches) return set(); const p = "perspective(900px) ";
    $("tpCas").animate([{ transform: p + "rotateX(0)", easing: "ease-in" }, { transform: p + "rotateX(90deg)", offset: .5 }, { transform: p + "rotateX(-90deg)", offset: .5, easing: "ease-out" }, { transform: p + "rotateX(0)" }], 760); sound.tape(); flipping = setTimeout(set, 380);
  }
  function draw() {
    if (document.body.dataset.view != "tape") return; const t = cur(), had = document.activeElement?.closest?.("#tapes") && document.activeElement.dataset.k, tops = ["tpShelf", "tpAList", "tpBList", "tpFind"].map(k => $(k).scrollTop);
    $("tpShelf").replaceChildren(...all().slice().reverse().map(x => { const b = key(btn(x.name, () => { words(); if (x !== t) noted = false; pick(x.id); sound.tape(); draw(); changed(); }, "case", { ariaPressed: String(x === t) }), "t" + x.id); b.style.setProperty("--c", x.color); b.replaceChildren(el("span", { textContent: x.name }), el("small", { textContent: onAir(x) ? "Playing" : x.got && x.by ? "from " + x.by : "C" + x.length })); return b; }));
    $("tpNone").hidden = !!t; $("tpDeck").hidden = !t;
    if (t) {
      $("tapes").style.setProperty("--c", t.color); if (document.activeElement !== $("tpName") || !$("tpName").value) $("tpName").value = t.name; $("tpLen").textContent = "C" + t.length; $("tpCas").classList.toggle("run", onAir(t) && player.playing); turnTo(t, onAir(t) && t.b.some(x => x.id === player.track.id) ? "B" : "A");
      for (const b of $("tpInk").children) b.ariaPressed = String(b.dataset.c === t.color); for (const n of [60, 90]) $("tp" + n).ariaPressed = String(t.length === n);
      [t.a, t.b].forEach((l, side) => { const S = side ? "B" : "A", left = room(t) - total(l); $(`tp${S}Left`).textContent = mins(left); $(`tp${S}Bar`).style.width = Math.min(100, total(l) / room(t) * 100) + "%"; $(`tp${S}List`).replaceChildren(...l.map((s, i) => line(t, side, s, i, l.length)), ...(l.length ? [] : [el("li", { className: "hint", textContent: side ? "Then flip it over and fill this side." : "Drag a song here, or press + beside one." })])); });
      $("tpCard").classList.toggle("noted", noted); $("tpNotes").textContent = noted ? "The songs" : "Liner notes"; for (const [k, v] of [["tpTo", t.to], ["tpBy", t.by], ["tpWords", t.note]]) if (page !== t.id || document.activeElement !== $(k) && !saving && !writing) $(k).value = v || ""; page = t.id;
      const n = t.a.length + t.b.length; $("tpPlay").disabled = $("tpShare").disabled = !n; $("tpPlay").textContent = onAir(t) ? player.playing ? "Pause" : "Keep playing" : "Play this tape";
    }
    for (const [k, b] of [["crates", "tpCrates"], ["stack", "tpStack"], ["search", "tpSearch"]]) $(b).ariaPressed = String(from === k); $("tpForm").hidden = from != "search"; const pickC = $("tpCrate"), cs = crates.crates, c = cs.find(x => x.id === crateId) || cs.find(x => x.records.length) || cs[0]; pickC.hidden = from != "crates" || cs.length < 2; pickC.replaceChildren(...cs.map(x => new Option(`${x.name} (${x.records.length})`, x.id, false, x === c)));
    const list = from == "crates" ? c?.records || [] : from == "stack" ? stack() : found || [], none = { crates: "Nothing in this crate yet. Keep a few records, or use Search.", stack: "Your stack is empty. Add records while you dig, or use Search.", search: wait ? "Looking..." : found ? "Nothing turned up. Try another search." : "Look for a song, an album or an artist." }[from];
    $("tpFind").replaceChildren(...(list.length && !(from == "search" && wait) ? list.map(r => record(r, t)) : [el("p", { className: "small", textContent: none })]));
    ["tpShelf", "tpAList", "tpBList", "tpFind"].forEach((k, i) => $(k).scrollTop = tops[i]); if (had) [...$("tapes").querySelectorAll("[data-k]")].find(x => x.dataset.k === had)?.focus({ preventScroll: true });
  }

  /* ---------- wiring ---------- */
  $("tpInk").append(...COLORS.map(([n, c]) => { const b = btn("", () => edit(l => { cur(l).color = c; }), "ink", { ariaLabel: `${n} label`, title: n }); b.style.background = c; b.dataset.c = c; return b; }));
  const named = () => { const v = $("tpName").value.replace(/\s+/g, " ").trim(), t = cur(); if (!t) return; if (!v) return void ($("tpName").value = t.name); if (v !== t.name) edit(l => { cur(l).name = v; }); };
  $("tpName").onchange = named; $("tpName").onkeydown = e => { if (e.key == "Enter" || e.key == "Escape") { e.preventDefault(); e.stopPropagation(); if (e.key == "Escape") $("tpName").value = cur().name; $("tpName").blur(); } };
  $("tpNew").onclick = $("tpFirst").onclick = fresh; for (const n of [60, 90]) $("tp" + n).onclick = () => cur()?.length !== n && resize(n);
  $("tpPlay").onclick = () => { const t = cur(); if (onAir(t)) return player.toggle(); start(asList(t)); }; $("tpShare").onclick = share; $("tpNotes").onclick = () => turn(!noted);
  for (const k of ["tpTo", "tpBy", "tpWords"]) { $(k).oninput = () => { clearTimeout(saving); saving = setTimeout(words, 900); }; $(k).onchange = words; }
  $("tpBin").onclick = async () => { const t = cur(), n = t.a.length + t.b.length; if (n && !await ask(`Throw out "${t.name}" and the ${n} song${n == 1 ? "" : "s"} on it?`)) return; await edit(l => { const i = l.findIndex(x => x.id === t.id); if (i >= 0) l.splice(i, 1); }); pick(null); draw(); changed(); sound.thump(); };
  for (const [k, b] of [["crates", "tpCrates"], ["stack", "tpStack"], ["search", "tpSearch"]]) $(b).onclick = () => { from = k; $("tpFind").scrollTop = 0; draw(); if (k == "search") $("tpQ").focus(); }; $("tpCrate").onchange = e => { crateId = e.target.value; draw(); };
  $("tpForm").onsubmit = async e => { e.preventDefault(); const s = $("tpQ").value.trim(); if (!s) return; const me = ++wait; draw(); try { const r = await api.search(s); if (me !== wait) return; found = r; } catch (x) { if (me === wait) say(x.message); } if (me === wait) { wait = 0; draw(); } };
  return { draw, add, asList, close: words, show(v) { words(); pick(v); noted = !!cur()?.note; draw(); changed(); }, get tape() { return cur(); }, get loaded() { return all().find(onAir) || cur(); },      // what's in the player: the tape that's playing, or else the one you're working on
    open() { if (!crates.crates.some(c => c.records.length) && from == "crates") from = stack().length ? "stack" : "search"; draw(); } };
}
