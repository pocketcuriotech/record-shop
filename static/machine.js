// The curio machine's rules: how a token is earned, what a turn gives you, and the card beside the machine.
// Tokens and prizes are saved in ~/.crate-digger/prizes.json. The 3D side is shop.machine.
import { COLORS } from "./paint.js";
// Which prize comes out. Everything you haven't found yet is equally likely, drawn with the system's own random numbers so
// nobody's shop follows a pattern. The one rule on top: never three of a kind in a row while there's something else to win.
const roll = n => { const u = new Uint32Array(1), top = 2 ** 32 - 2 ** 32 % n; do crypto.getRandomValues(u); while (u[0] >= top); return u[0] % n; };
export function draw(all, found, pick = roll) {
  const kind = id => all.find(c => c.id === id)?.kind, l = all.filter(c => !found.includes(c.id)), [a, b] = found.slice(-2).map(kind), mix = a && a == b ? l.filter(c => c.kind != a) : [], from = mix.length ? mix : l; return from.length ? from[pick(from.length)] : null;
}
export const DISH = 3;      // the most tokens the dish can hold; the server keeps to the same number

// Listening is what earns tokens. Time spent hearing music counts on its own (onHeard, in seconds), whatever you play and
// however you skip around: a song counts once you've given it half a minute, and jumping ahead or turning the sound off doesn't.
// A record or tape earns a bonus once every song on it has played to its end, if there was at least ALBUM of music on it: a
// one-song single is too quick to count, a one-song hour-long mix isn't. Skipping ahead in a song doesn't count, and
// songs that can't play here are excused. It works from the clock and the song's position, so it's right in a hidden window too.
export const SETTLE = 30, ALBUM = 15 * 60;
export function createListener({ player, onWhole, onHeard = () => {}, now = () => performance.now() / 1000 }) {
  const heard = new Map(); let cur = null, bank = 0;
  const add = (c, s) => { if (!(player.volume > 0) || s <= 0) return; c.heard += s; if (c.heard < SETTLE) return; bank += c.heard - c.told; c.told = c.heard; if (bank >= 5) { const b = bank; bank = 0; onHeard(b); } };
  const note = (t, ok, long = 0) => {
    const id = t.rec.tape || t.rec.id, h = heard.get(id) || { yes: new Map(), no: new Map() }; heard.set(id, h); h[ok ? "yes" : "no"].set(t.id, long);
    const all = t.rec.sides?.flat() ?? player.list.filter(x => x.rec === t.rec); if (all.every(x => h.yes.has(x.id) || h.no.has(x.id)) && h.yes.size >= h.no.size && h.yes.size) { heard.delete(id); if ([...h.yes.values()].reduce((a, b) => a + b, 0) >= ALBUM) onWhole(t.rec); }
  };
  const close = () => { const c = cur; cur = null; if (c?.playing) add(c, Math.min(c.all - c.pos, now() - c.at, 90)); if (bank) { const b = bank; bank = 0; onHeard(b); } if (c?.clean && c.all - c.pos - (c.playing ? now() - c.at : 0) <= 6) note(c.t, true, c.all); };
  function look() {
    const t = player.track, n = now(); if (cur && cur.t !== t) close(); if (!t?.rec) return;
    cur ??= { t, began: n, at: n, pos: 0, all: Infinity, clean: false, fresh: true, playing: false, heard: 0, told: 0 };
    const s = player.spot(); if (!s) return;
    const gap = n - cur.at; if (s.pos < 5 || cur.fresh && s.pos <= n - cur.began + 5) cur.clean = true; else if (s.pos - cur.pos > gap + 4) cur.clean = false;
    if (player.playing || cur.playing) add(cur, Math.min(s.pos - cur.pos, gap + 1, 90));
    Object.assign(cur, { at: n, pos: s.pos, all: s.all, fresh: false, playing: player.playing });
  }
  return { look, end() { if (cur?.t === player.track) close(); }, blocked(t) { if (cur?.t === t) cur = null; if (t?.rec) note(t, false); } };
}

// The meter that listening fills. It's kept between visits, and stands still while the dish is full.
export const SPELL = 45 * 60;
export function createMeter({ get, set, full, onFull }) { return s => { if (full()) return; const t = get() + s; set(t >= SPELL ? t - SPELL : t); if (t >= SPELL) onFull(); }; }

export function createMachine({ $, el, btn, sound, say, prizes, getShop, toPaint, toShelf, curios, player, local, keepLocal }) {
  let busy = false, showing = false; const have = () => prizes.items?.tokens ?? 0, found = () => prizes.items?.found ?? [], all = [...COLORS.map(([id, name, hex, no]) => ({ id, name, hex, no, kind: "color" })), ...curios], left = f => all.filter(c => !f.includes(c.id));
  const card = (...kids) => { $("mach").hidden = false; $("mach").replaceChildren(...kids); };
  const p = (textContent, className = "") => el("p", { textContent, className }), dish = () => getShop().machine.tokens(have());
  const change = async fn => { try { return await prizes.change(fn); } catch (e) { say(e.message); } finally { dish(); } };
  function rest() {
    const n = have(), done = !left(found()).length;
    card(el("h2", { textContent: done ? "Empty for now" : n ? "Turn the crank" : "The dish is empty" }), p(`${n} of ${DISH} tokens`, "no"),
      p(done ? "Nothing but gumball dust in there. Check back another time." : n ? "Click the machine to spend a token. You never get the same prize twice." : "Every 45 minutes of music you listen to drops a token in the dish, whatever you play. Hear a whole album or mixtape and you get a bonus token."),
      ...(n < DISH && !done ? [p(toGo(), "no")] : []),
      ...(n >= DISH && !done ? [p("The dish is full, so spend one before you earn more.")] : []));
  }
  const toGo = () => { const m = Math.max(1, Math.ceil((SPELL - local("music", 0)) / 60)); return `${m} more minute${m == 1 ? "" : "s"} of music to the next one`; };
  async function turn() {
    if (busy) return; if (showing) { putAway(); return rest(); } if (!left(found()).length) return say("It's empty for now. Check back another time."); if (!have()) return say("The dish is empty. Put some music on to earn a token.");
    busy = true; $("tip").hidden = true; try {
      const got = await change(x => { const c = draw(all, x.found); if (x.tokens < 1 || !c) return null; x.tokens--; x.found.push(c.id); return c; }); if (!got) return rest();
      $("mach").hidden = true; const { name, no, kind } = got, color = kind == "color"; await getShop().machine.turn(color ? got.hex : got, { click: () => sound.click(), thump: () => sound.thump(), open: () => sound.slide() });
      showing = true; card(p(color ? "Shop color unlocked" : kind == "deck" ? "Tarot deck" : "Curio", "no"), el("h2", { textContent: name }), p(`No. ${no}`, "no"), p(color ? "It works on anything in the color menu." : got.text),
        el("div", { className: "row" }, ...(color ? [btn("Got it", () => { putAway(); rest(); }, "b g"), btn("Use it now", () => { putAway(); toPaint(); }, "b")] : [btn(kind == "deck" ? "File it in its drawer" : "Put it on the shelf", () => { putAway(); toShelf(got); }, "b g"), btn("Later", () => { putAway(); rest(); say("It'll be waiting in the back room."); }, "b")]))); $("mach").querySelector("button").focus({ preventScroll: true });
    } finally { busy = false; }
  }
  const putAway = () => { showing = false; getShop().machine.away(); };
  const full = () => !left(found()).length || have() >= DISH;      // nothing to win, or nowhere to put it
  const earn = async why => {
    if (full()) return; const n = await change(x => x.tokens < DISH ? ++x.tokens : 0); if (!n) return;
    sound.click(); say(why + (n >= DISH ? "A token dropped in the dish, and now it's full. The curio machine is behind you." : "A token dropped in the dish. The curio machine is behind you.")); if (document.body.dataset.view == "machine" && !busy && $("mach").querySelector(".test")) rest();
  }, ears = createListener({ player, onWhole: () => earn("You heard the whole thing, so here's a bonus. "), onHeard: createMeter({ get: () => local("music", 0), set: t => keepLocal("music", t), full, onFull: () => earn("That's 45 minutes of music. ") }) });
  setInterval(ears.look, 500);
  // the one on the house: it lands when the tour (or the news about it) is over, once
  const gift = async () => {
    if (local("gift", 0) || have() >= DISH) return; const n = await change(x => x.tokens < DISH ? ++x.tokens : 0); if (!n) return; keepLocal("gift", 1);
    sound.click(); say("Your free token is in the dish. Turn around and give the machine a crank.");
  };
  return { ears, gift, turn, rest, dish, putAway, get busy() { return busy; }, tip: () => busy ? "" : showing ? "Put it away" : "Turn the crank" };
}
