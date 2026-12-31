// Sharing zines and mixtapes: packs one up to send, and takes in the ones people send you.
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
// The Mac app's window can't open a file picker, but dragging and pasting work. It calls itself Safari, so the shop is asked whether it's the installed one.
export let macApp = false;
if (/Macintosh/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent) && !navigator.maxTouchPoints) fetch("/api/app").then(r => r.json()).then(a => { macApp = !!a.installed; }).catch(() => {});
async function put(path, body) {
  let r; try { r = await fetch(path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Error("The shop isn't answering. Is it still open?"); }
  const got = await r.json().catch(() => ({})); if (!r.ok) throw new Error(got.error || "Something went wrong."); return got;
}

const WAYS = [
  ["file", "Zine file", "For somebody who has the shop. They drop it on their rack and flip through it."],
  ["pdf", "PDF to read", "Opens on any phone or computer."],
  ["print", "PDF to print", "Letter paper, both sides, flipped on the short edge. Fold the stack in half and staple the fold."],
];
function handOver({ title, ways, id, before }) {        // before(kind, say): anything to do first
  const said = el("p", { className: "small" }), d = el("dialog", { id: "zshare" }), close = el("button", { type: "button", className: "s", textContent: "Close", onclick: () => d.close() }), head = el("h2", { id: "zshareHead", textContent: "Share " + title }); said.setAttribute("role", "status"); d.setAttribute("aria-labelledby", "zshareHead");
  const all = ways.map(([kind, name, about, own]) => el("button", { type: "button", className: "way", onclick: () => own ? (d.close(), own()) : go(kind) }, el("b", { textContent: name }), el("span", { textContent: about }))), busy = v => { for (const w of [...all, close]) w.disabled = v; };
  async function go(kind) {
    busy(true); said.textContent = "Packing it up...";
    try {
      await before?.(kind, t => { said.textContent = t; }); said.textContent = "Packing it up..."; const got = await put("/api/share", { id, kind });
      if (got.download) { const a = el("a", { href: `/api/share?kind=${kind}&id=${encodeURIComponent(id)}`, download: "" }); document.body.append(a); a.click(); a.remove(); said.textContent = "It's in your downloads."; }
      else said.textContent = `${got.name} is ready in the folder that just opened. Send it from there, or drag it where you want it.`;
    } catch (e) { said.textContent = e.message; } busy(false);
  }
  d.append(el("div", { className: "row top" }, head, close), ...all, said); d.oncancel = e => { if (close.disabled) e.preventDefault(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
}
export function shareZine(z, before) {  // z: { id, title }, with the rack's id. before: anything to do first, given a way to say how it's going
  let ready = !before; handOver({ title: z.title, ways: WAYS, id: z.id, before: async (_, say) => { if (!ready) { await before(say); ready = true; } } });
}
export function shareTape(t, { card, link }) {      // card(): a picture of the printed insert. link(): the picture and YouTube link
  handOver({ title: t.name, id: t.id, before: async kind => { if (kind == "card") await put("/api/tape/card", { id: t.id, data: await card() }); }, ways: [
    ["tape", "Tape file", "For somebody who has the shop, version 1.2 or newer. They drop it in and it joins their tapes, note and all."],
    ["link", "Picture and YouTube link", "For anybody. The link plays the YouTube songs in order.", link],
    ["card", "Insert to print", "A PDF on letter paper. Cut it out, fold it, and it fits a real cassette case."]] });
}
export const tapeFiles = files => [...files].filter(f => /\.tape$/i.test(f.name));
export async function takeTapes(files) { let last; for (const f of files) { if (f.size > 2e6) throw new Error(`${f.name} is too big to be a tape.`); last = await put("/api/tape/add", { data: await f.text() }); } return last; }

export const zineFiles = files => [...files].filter(f => /\.zine$/i.test(f.name));
export async function takeIn(files) {   // puts zine files on the rack, and says which one to show
  let last; for (const f of files) {
    if (f.size > 60e6) throw new Error(`${f.name} is too big to be a zine.`);
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1] || ""); r.onerror = () => no(new Error(`${f.name} couldn't be read.`)); r.readAsDataURL(f); }); last = await put("/api/zine/add", { data });
  } return last;
}
export function askForZine(then, accept = ".zine") { const f = el("input", { type: "file", accept, multiple: true, onchange: () => { if (f.files.length) then([...f.files]); } }); f.click(); }
