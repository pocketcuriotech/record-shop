// Shop colors: which colors have been found, what each thing is painted, and the menu for choosing.
// One color works on everything in THINGS. The 3D side is shop.paint(id, hex); null puts the original back.
export const COLORS = [   // [saved name, shown name, color, catalog number shown until it's found]. Never rename or remove a saved name: people's shops use them.
  ["tomato", "Tomato soup", "#c43a28", "667.11"], ["tangerine", "Tangerine", "#ec7a2a", "667.14"], ["marigold", "Marigold", "#dfa02c", "667.17"], ["butter", "Butter yellow", "#eccb62", "667.2"],
  ["avocado", "Avocado fridge", "#84923c", "667.23"], ["pool", "Pool table", "#1f7048", "667.26"], ["bottle", "Bottle glass", "#1c4a3c", "667.29"], ["seafoam", "Seafoam", "#7dbfa6", "667.31"],
  ["robin", "Robin's egg", "#8fd0d4", "667.34"], ["swim", "Swimming pool", "#2fb0c4", "667.38"], ["cornflower", "Cornflower", "#6b8cd8", "667.4"], ["jeans", "Blue jeans", "#34558f", "667.43"],
  ["ink", "Spilled ink", "#1b2244", "667.47"], ["plum", "Midnight plum", "#4a2350", "667.5"], ["grape", "Grape soda", "#7a45b2", "667.52"], ["lavender", "Lavender soap", "#b8a2dc", "667.56"],
  ["gum", "Bubblegum", "#f08cb4", "667.6"], ["lipstick", "Hot lipstick", "#d6226a", "667.63"], ["cola", "Cola", "#41230f", "667.68"], ["caramel", "Caramel", "#b9783c", "667.7"],
  ["oatmeal", "Oatmeal", "#d6c6a8", "667.74"], ["bone", "Bone", "#f0ead8", "667.79"], ["pewter", "Pewter", "#868b90", "667.8"], ["blackout", "Blackout", "#19191c", "667.9"]];
export const THINGS = [["player", "Record player", "#8d9196"], ["tv", "TV", "#c9bfa6"], ["tape", "Tape player", "#2f5fa8"], ["rug", "Carpet", "#a8481f"], ["couch", "Couch", "#5f5a2c"], ["machine", "Curio machine", "#93281f"]];

export function createPaint({ $, el, btn, local, keepLocal, sound, getShop, found }) {
  const worn = local("paint", {}), hex = id => COLORS.find(c => c[0] === id)?.[2] ?? null;
  let thing = "player";
  const has = id => found().includes(id) || Object.values(worn).includes(id), nameOf = id => COLORS.find(c => c[0] === id)?.[1] ?? "The original";
  const things = THINGS.map(([id, name]) => btn(name, () => { sound.click(); choose(id); }, "s"));
  $("paintThings").append(...things);
  function wear(id) { if (id) worn[thing] = id; else delete worn[thing]; keepLocal("paint", worn); getShop().paint(thing, hex(id)); sound.click(); draw(); }
  function draw() {
    const now = worn[thing] ?? null, first = THINGS.find(t => t[0] === thing);
    things.forEach((b, i) => { b.ariaPressed = String(THINGS[i][0] === thing); });
    const tell = t => { $("paintName").textContent = t; }, rest = () => tell(nameOf(now));
    const swatch = (id, name, color) => {
      const b = el("button", { type: "button", className: "sw", title: name, ariaLabel: name, ariaPressed: String(id === now) });
      b.style.background = color; b.dataset.c = id ?? "";
      b.onclick = () => { wear(id); $("paintSet").querySelector(`[data-c="${id ?? ""}"]`).focus(); };
      b.onpointerenter = b.onfocus = () => tell(name); b.onpointerleave = b.onblur = rest; return b;
    };
    $("paintSet").replaceChildren(swatch(null, "The original", first[2]), ...COLORS.filter(c => has(c[0])).map(c => swatch(...c))); rest();
    $("paintCount").textContent = "More colors come out of the curio machine.";
  }
  function choose(id) { thing = id; draw(); getShop().look(id); }
  return { open: () => choose(thing), dress: () => { for (const [id] of THINGS) if (hex(worn[id])) getShop().paint(id, hex(worn[id])); } };
}
