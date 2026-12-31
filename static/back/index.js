// The back room's buttons and cards. room.js does everything in 3D, things.js lists what can be found, and app.js opens the door.
import { createRoom } from "./room.js";
import { CURIOS, DECKS } from "./things.js";
import { MAJOR } from "./tarot.js";
// a * marks the drawer that holds the tarot decks. The rest are only drawers.
const DRAWERS = ["odd keys", "twine", "matchbooks", "cat's things", "one glove", "receipts", "tuning forks", "secrets", "*tarot decks", "maps, old", "misc.", "more misc."], HOME = DRAWERS.indexOf("*tarot decks");
const JOKES = { "odd keys": "Forty keys. No locks.", "twine": "Mostly too short to be useful. Kept anyway.", "bus tokens": "Good for one ride in 1987.", "cat's things": "He knows exactly what's in here.", "glass eyes": "They were all facing the back of the drawer. Now they aren't.", "one glove": "Left hand. Still hopeful.", "misc.": "Everything that didn't fit in the other drawers.", "more misc.": "Everything that didn't fit in misc.", "receipts": "Faded to blank paper. Filed by year.", "maps, old": "Several roads here no longer exist.", "secrets": "It's locked. Obviously.", "instructions": "For things that aren't here anymore.", "rubber bands": "Two good ones left.", "tuning forks": "All of them say A. One is lying.", "moth wings": "Found, not taken.", "doorknobs": "For doors still to be decided.", "tea": "Smells like chamomile and pencils.", "fuses": "Probably good. Possibly not.", "matchbooks": "All from places that closed." };
// what each curio does, right there on its shelf: [button, how, how much, sound, what you find out]
const roll = n => () => `You rolled a ${1 + Math.floor(Math.random() * n)}.`, one = (...a) => () => a[Math.floor(Math.random() * a.length)];
const ACTS = { head: ["Ask it a question", "act", 3, "", one("It's thinking about it.", "No comment.")], planchette: ["Ask it something", "act", 4.5, "slide", one("It spelled out EGGS.", "It spelled out LOUDER.", "It went to \"ask later\".")], radio: ["Tune it in", "act", 3, "crackle", one("Weather, a waltz, and somebody selling tractors.", "Mostly the inside of a cloud.")], storm: ["Tap the glass", "act", 5, "click", one("Rain by the weekend. Or it's already been.", "It thinks something's coming.")], mandrake: ["Give it a little tug", "act", 2.6, "thump", one("It said no. Quite loudly.", "You were told.")], globe: ["Give it a shake", "run", 22, "slide", one("Snowed in. They don't seem to mind.")], metronome: ["Nudge it faster", "run", 3, "click", one("Now it's a punk song.")], abacus: ["Do some sums", "act", 4, "click", one("Carry the one. It comes to a lot of records.")], ship: ["Make some waves", "run", 6, "", one("All hands accounted for. Both of them.")], owl: ["Whistle at it", "act", 4, "slide", one("It was already looking at you.", "It blinked first. You win.")], trap: ["Wave a pencil at it", "act", 4, "click", one("It got the pencil.")], dolls: ["Open them up", "act", 3.4, "thump", one("Still four. Good.")],
  cradle: ["Give it a push", "run", 1.4, "click"], gyro: ["Spin it up", "run", 4, "slide"], mill: ["Shine a light on it", "run", 7, ""], bird: ["Nudge the bird", "run", 5, "click"], moon: ["Turn the lights down", "dark", 0, ""], robot: ["Wind it up", "run", 4, "tape"], trilobite: ["Tap the stone", "ring", 0, "click", one("No answer. It's been a long day. 146 billion of them.", "You're fairly sure it moved.")], orrery: ["Skip ahead a year", "run", 14, "tape"], sand: ["Turn it over", "flip", 0, "slide", one("Time starts again.")], geode: ["Catch the light", "spin", 0, ""], hare: ["Look away, then back", "act", 4.5, "", one("It was facing the other way a second ago.", "Its ears moved. You both know it.")], bone: ["Tap the jar", "act", 1.4, "click", one("It tapped back.", "It has settled against the other side.")],
  phono: ["Drop the needle", "run", 2, "crackle", one("Mostly crackle. Beautiful crackle.")], sphere: ["Set the sky turning", "run", 9, "tape"], helmet: ["Knock on it", "ring", 0, "thump", one("Nobody home.", "Something knocked back.")], plasma: ["Turn the lights down", "dark", 0, ""],
  "s-marble": ["Roll it", "roll", 0, "click"], "s-key": ["Try the lock", "ring", 0, "click", one("Doesn't fit. Next door, maybe.", "It turned a little! No. It didn't.")], "s-button": ["Flip it", "roll", 0, "click"], "s-thimble": ["Tap it", "ring", 0, "click"], "s-d20": ["Roll it", "roll", 0, "click", roll(20)], "s-shell": ["Hold it to your ear", "drift", 0, "", one("The sea, and a bit of side B.")], "s-quartz": ["Catch the light", "spin", 0, ""], "s-acorn": ["Drop it", "hop", 0, "thump"], "s-adapter": ["Spin it", "spin", 0, "slide", one("45 times a minute, give or take.")], "s-ammonite": ["Follow the spiral", "spin", 0, ""], "s-bell": ["Ring it", "ring", 0, "bell"], "s-spool": ["Unwind a bit", "spin", 0, "slide"], "s-moth": ["Blow on it gently", "drift", 0, "page"],
  "s-mushroom": ["Tap it", "ring", 0, "bell"], "s-die": ["Roll it", "roll", 0, "click", one("You rolled a 3.", "You rolled a 3. Again.", "You rolled a 3. Of course.")], "s-vial": ["Shake it", "ring", 0, "slide", one("Greener.")], "s-eye": ["Catch its eye", "act", 4.2, "", one("It looked at you last.", "It blinked. It has no eyelid.")], "s-teeth": ["Wind them up", "act", 2.6, "tape", one("Strong opinions. No words.")], "s-beetle": ["Wind it up", "act", 3.4, "tape", one("Once around, and back to where it started.")], "s-music": ["Turn the handle", "act", 3.6, "tune", one("You almost know this one.")], "s-ball": ["Give it a swing", "act", 3, "", one("For a moment the room in it wasn't this one.")], "s-tooth": ["Shake it", "ring", 0, "click", one("Definitely a molar.")], "s-hand": ["Offer to shake", "act", 3, "", one("It wants you to come closer.")], "s-star": ["Turn the lights down", "dark", 0, ""], "s-pick": ["Flick it", "roll", 0, "click"] };
const WHEN = ["The past", "The present", "What comes next"], BINS = { "Ambient": "ambient", "City Pop": "citypop", "Classic House": "house", "Deep House": "deephouse", "Disco": "disco", "Global": "global", "Hip-Hop": "hiphop", "Jazz": "jazz", "Psych": "psych", "Punk": "punk", "Reggae": "reggae", "Samples": "samples", "Soul": "soul" };

export async function createBackRoom({ $, el, btn, local, keepLocal, sound, purr, low, owned, binName, toShop, toMachine, toBin, showBack }) {
  const den = $("den"), nav = $("denNav"), card = $("denCard"), tag = $("denTag"), say = $("denSay"), canvas = $("denRoom"), b = (text, fn, cls = "") => btn(text, fn, "b " + cls);
  let found = new Set(), open = null, hand = null, busy = false, carrying = null, here = false, deck = DECKS[0];
  await Promise.all(["Marker", "Dirt", "Bowl", "Elite", "Anton"].map(f => document.fonts.load(`40px ${f}`).catch(() => {})));
  const rattle = () => { for (let i = 0; i < 9; i++) setTimeout(() => sound.click(), i * 55 + Math.random() * 50); };
  const room = createRoom({ canvas, drawerNames: DRAWERS, items: CURIOS, low, on: { beads: rattle, card: () => sound.page(), click: () => sound.click(), thump: () => sound.thump(), puff: () => sound.slide(), slide: () => sound.slide(), hover, hit } });

  /* ---------- cards and buttons ---------- */
  function show({ no = "", title, kind = "", text = "", list = [], buttons = [], at }) {
    card.classList.toggle("left", at?.x > .5); card.classList.toggle("up", at?.y > .5); const p = (className, textContent) => textContent ? [el("p", { className, textContent })] : [];
    card.replaceChildren(...p("no", no), el("h2", { textContent: title }), el("p", { className: "kind", textContent: kind }), ...p("text", text), ...(list.length ? [el("ul", {}, ...list.map(([s, on, head]) => el("li", { className: on ? "" : "off" }, ...(head ? [el("b", { textContent: head })] : []), s)))] : []), el("div", { className: "row" }, ...buttons));
    open = null; tag.hidden = say.hidden = true; card.hidden = false; nav.hidden = true; card.scrollTop = 0; showBack("Step back"); sound.page();
  }
  const hide = () => { open = null; card.hidden = true; nav.hidden = false; }, shut = () => { hide(); room.drawer(null); menu(); };
  const act = fn => async () => { if (busy || room.moving || !here) return; busy = true; hide(); tag.hidden = say.hidden = true; nav.replaceChildren(); try { await fn(); } finally { busy = false; if (here && card.hidden) menu(); } };
  const go = (v, i) => act(async () => { room.drawer(null); if (v == "drawers") room.lookAt(i ?? HOME); await room.go(v); });
  const leave = then => act(async () => { room.drawer(null); await room.leave(); if (here) then(); });
  const own = () => DECKS.filter(d => found.has(d.id));
  function menu() {
    const to = (label, view, cls) => b(label, go(view), cls), left = hand ? [0, 1, 2].filter(n => !hand.up.includes(n)) : [], shelfL = to("Left side", "shelfL"), shelfR = to("Right side", "shelfR"), small = to("Small things", "small"), drawers = to("Drawers", "drawers", "w");
    nav.replaceChildren(...{
      room: [to("Look at the shelves", "shelfL"), to("See the small things", "small"), to("Turn to the tarot nook", "nook")], shelfL: [to("Lower shelves", "lowL"), small, shelfR, drawers], lowL: [to("Upper shelves", "shelfL"), drawers, to("Right side", "lowR")], lowR: [to("Upper shelves", "shelfR"), drawers, to("Left side", "lowL")], small: [shelfL, shelfR, drawers], shelfR: [shelfL, small, to("Lower shelves", "lowR"), drawers], drawers: [to("Left side", "lowL"), small, to("Right side", "lowR")], nook: [to("Sit down for a reading", "tarot", "g")],
      tarot: [...!hand ? [b("Deal three cards", read, "g")] : left.length ? [b(["Turn the last card", "Turn the next card", "Turn the first card"][left.length - 1], turnUp(left[0]), "g")] : [b("See the reading", reading, "g")], ...own().length > 1 && (!hand || !left.length) ? [b("Change deck", nextDeck, "w")] : []] }[room.view] ?? []);
    showBack(room.view == "room" ? "Back to the shop" : room.view == "tarot" ? "Get up" : "Step back");
  }

  /* ---------- what's on the shelf ---------- */
  const on = new Set();
  function stock() {
    found = new Set([...CURIOS, ...DECKS].filter(c => c.have || owned().includes(c.id)).map(c => c.id)); if (carrying) found.delete(carrying.id);
    CURIOS.forEach((c, i) => { const want = found.has(c.id); if (want == on.has(i)) return; if (want) { room.setCubby(i, c.build()); on.add(i); } else { room.clearCubby(i); on.delete(i); } });
    const d = own().find(d => d.id == local("deck", "")) ?? DECKS[0]; if (d != deck) { deck = d; hand = null; room.setDeck(d); }
  }
  async function putUp() {      // what you carried in goes where it belongs
    const p = carrying; if (p.kind == "deck") { await room.file(HOME); carrying = null; stock(); if (here) openCard(HOME); return; }
    const i = CURIOS.indexOf(p); await room.shelve(i); on.add(i); carrying = null; found.add(p.id); if (here) cubby(i, true, true);
  }
  function openCard(i) {
    const name = DRAWERS[i].replace("*", ""), title = name[0].toUpperCase() + name.slice(1), buttons = [b("Close the drawer", shut, "w")]; if (i != HOME) return show({ title, text: JOKES[name] || "Exactly what it says on the label.", buttons });
    show({ title, list: own().map(d => [d.text, true, d.name]), buttons });
  }
  // it moves on its own shelf. What you find out goes on its card if that's open, and floats beside it if not
  const playing = new Set(), whisper = (line, at) => { say.textContent = line; say.style.left = Math.min(Math.max(at.x * innerWidth, 130), innerWidth - 130) + "px"; say.style.top = Math.max(at.y * innerHeight, 90) + "px"; say.hidden = false; clearTimeout(whisper.t); whisper.t = setTimeout(() => say.hidden = true, 3200); };
  async function poke(i) {
    if (playing.has(i)) return; playing.add(i); const c = CURIOS[i], [, how, much, noise, says] = ACTS[c.act]; if (noise) sound[noise](); try { await room.play(i, how, much); } finally { playing.delete(i); }
    const line = says?.(); if (!line || busy || !here || !found.has(c.id)) return; if (open === i && !card.hidden) card.querySelector(".kind").textContent = line; else if (card.hidden && room.view == room.viewOf(i)) whisper(line, room.whereIs(i));
  }
  function cubby(i, wantCard, quiet) {
    const c = CURIOS[i], at = room.whereIs(i), back = b("Put the card back", shut, "w"); if (!found.has(c.id)) return show({ no: "No. " + c.no, title: "Not found yet", at, text: "There's a clean spot here, about the right size for something.", buttons: [b("Go to the machine", leave(toMachine), "g"), back] });
    if (wantCard) { show({ no: "No. " + c.no, title: c.name, text: c.text, at, buttons: [b(ACTS[c.act][0], () => poke(i), "g"), back] }); open = i; } if (!quiet) poke(i);
  }

  /* ---------- a reading: three cards, turned over one at a time ---------- */
  const read = act(async () => { const ids = [...MAJOR.keys()]; for (let i = ids.length - 1; i; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } hand = { ids: ids.slice(0, 3), up: [] }; await room.deal(hand.ids); });
  const turnUp = n => act(async () => { if (!hand || hand.up.includes(n)) return; hand.up.push(n); await room.flip(n); });
  const told = n => { const [name, says] = MAJOR[hand.ids[n]]; show({ no: WHEN[n], title: name, text: says[n + 1], kind: `This card means ${says[0]}.`, buttons: [b("Lay it back down", shut, "w")] }); };
  function reading() {
    const id = BINS[MAJOR[hand.ids[2]][2]], name = binName(id); show({ title: "Your reading", list: [...hand.ids.map((c, n) => [MAJOR[c][1][n + 1], true, `${WHEN[n]}: ${MAJOR[c][0]}`]), ...name ? [["To play while you think it over", true, `Something from the ${name} bin`]] : []],
      buttons: [...name ? [b("Dig in that bin", leave(() => toBin(id)), "g")] : [], b("Done", shut, "w")] });
  }
  const nextDeck = act(async () => { const d = own(); deck = d[(d.indexOf(deck) + 1) % d.length]; keepLocal("deck", deck.id); hand = null; room.setDeck(deck); sound.page(); });

  /* ---------- pointing ---------- */
  function hover(h, e) {
    const c = h && CURIOS[h.id], s = !h || busy || !here ? "" : { tcard: () => hand?.up.includes(h.id) ? MAJOR[hand.ids[h.id]][0] : "Turn it over", deck: () => room.view == "tarot" ? deck.name : "The tarot table", tarot: () => "The tarot table", cubby: () => found.has(c.id) ? c.name : "Not found yet", label: () => found.has(c.id) ? "Read the card" : "Not found yet", drawer: () => DRAWERS[h.id].replace("*", ""), cat: () => "Reverb", curtain: () => "Back to the shop" }[h.type]();
    canvas.style.cursor = s ? "pointer" : room.view == "room" || room.view == "nook" ? "grab" : ""; tag.hidden = !s || e.pointerType == "touch"; if (s) { tag.textContent = s; tag.style.left = Math.min(e.clientX, innerWidth - 230) + "px"; tag.style.top = Math.min(e.clientY, innerHeight - 60) + "px"; }
  }
  async function hit(h) {
    if (busy || !here) return; const v = room.view;
    if (h.type == "curtain") leave(toShop)(); else if (h.type == "tcard") hand && (hand.up.includes(h.id) ? told(h.id) : turnUp(h.id)());
    else if (h.type == "tarot" || h.type == "deck") v != "tarot" ? go(v == "room" ? "nook" : "tarot")() : (!hand || hand.up.length == 3) && read();
    else if (h.type == "cat") { room.pet(); purr(); } else if (h.type == "cubby" || h.type == "label") { const to = room.viewOf(h.id); if (v != to && (v == "room" || to == "small" || v == "drawers" || v == "small" || v.startsWith("low") != to.startsWith("low"))) go(to)(); else cubby(h.id, h.type == "label"); }
    else { if (v != "drawers") { await go("drawers", h.id)(); if (v == "room") return; } await room.drawer(h.id); if (here) openCard(h.id); }
  }

  return {
    async warm() { stock(); await room.warm(); },
    async enter(prize, outlook) {
      while (room.moving) await new Promise(q => setTimeout(q, 60)); room.drop(); carrying = prize ?? null; hide(); nav.replaceChildren(); showBack("Back to the shop"); den.hidden = false; stock(); room.outlook(outlook); room.run(true); here = busy = true;
      requestAnimationFrame(() => requestAnimationFrame(() => den.classList.add("in"))); if (prize) room.hold(prize); await room.enter(); if (here && prize) await putUp(); if (!here) return; busy = false; if (card.hidden) menu();
    },
    back() { if (busy || room.moving) return; if (!card.hidden) return shut(); room.view == "room" ? leave(toShop)() : go(room.view == "tarot" ? "nook" : "room")(); },
    hide() {
      if (!here) return; here = busy = false; hide(); nav.replaceChildren(); tag.hidden = say.hidden = true; den.classList.remove("in");
      const rest = () => { if (here) return; if (room.moving) return setTimeout(rest, 100); den.hidden = true; room.drop(); carrying = null; room.run(false); }; setTimeout(rest, 450);      // let whatever was moving finish first
    },
    turnHead: room.turnHead, get busy() { return busy; }, room
  };
}
