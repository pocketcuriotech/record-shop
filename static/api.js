// Talks to the helper. No interface code in here.
async function call(path, opts) {
  let r;
  try { r = await fetch(path, opts); }
  catch { throw new Error("The helper isn't running. Start it again with: bash start.sh"); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(body.error || "Something went wrong."); e.status = r.status; e.body = body; throw e; }
  return body;
}
const q = encodeURIComponent;
export const api = {
  bins: () => call("/api/bins"),
  starterBins: () => call("/api/starter"),
  saveBins: b => call("/api/bins", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }),
  artists: s => call("/api/artists?q=" + q(s)),
  suggest: s => call("/api/suggest?q=" + q(s)),
  dig: id => call("/api/dig?bin=" + q(id)),
  search: s => call("/api/search?q=" + q(s)),
  similar: id => call("/api/similar?artist=" + q(id)),
  album: id => call("/api/album?id=" + q(id)),
  zines: () => call("/api/zines"),
  update: () => call("/api/update"),
  install: () => call("/api/update", { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" }),
  link: u => call("/api/link?url=" + q(u)),
};
export const art = url => !url ? "" : url.startsWith("/") ? url : "/img?u=" + q(url);

// Crates and tapes live in ~/.crate-digger. Changes apply to the latest saved
// copy, so two open windows (or your iPad) can't silently overwrite each other.
const shelf = (what, path) => ({
  version: 0, items: [], queue: Promise.resolve(),
  async load() { this.take(await call(path)); },
  take(d) { this.version = d.version; this.items = d[what]; },
  change(fn) {
    const run = async () => {
      for (let n = 0; n < 5; n++) {
        const next = structuredClone(this.items), out = fn(next);
        try {
          this.take(await call(path, { method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ version: this.version, [what]: next }) }));
          return out;
        } catch (e) { if (e.status !== 409) throw e; this.take(e.body); }
      }
      throw new Error(`Couldn't save your ${what}. Try that again.`);
    };
    return this.queue = this.queue.catch(() => {}).then(run);
  },
});
export const store = Object.defineProperty(shelf("crates", "/api/crates"), "crates", { get() { return this.items; } }), tapeStore = shelf("tapes", "/api/tapes"), prizeStore = shelf("prizes", "/api/prizes");
