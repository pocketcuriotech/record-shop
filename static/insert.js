// The paper insert for a real cassette case: a strip that folds around the case, drawn on a sheet of letter paper to cut out.
// Left to right: back flap, spine, front, the songs, the note. Only the front of the paper is printed.
const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
export async function drawInsert(t, { covers = [], mmss, shop }) {
  const DPI = 250, mm = DPI / 25.4, W = 11 * DPI, H = 8.5 * DPI, cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), c = cv.getContext("2d");
  const words = [t.name, t.to, t.by, t.note, shop, ...[...t.a, ...t.b].flatMap(x => [x.title, x.artist])].join(" "); await Promise.all(["Marker", "Elite", "Anton"].map(f => document.fonts.load(`20px ${f}`, words + "ABC")));
  const pics = []; for (const u of covers) { if (pics.length == 4) break; const i = await load(u); if (i) pics.push(i); }
  const INK = "#1b1a18", PAPER = "#fbf6e8", wide = [16, 12.7, 65, 64, 64].map(x => x * mm), tall = 101.6 * mm, X = [(W - wide.reduce((a, b) => a + b)) / 2], Y = 2.35 * DPI; wide.forEach((w, i) => X.push(X[i] + w));
  const cut = (s, max) => { if (c.measureText(s).width <= max) return s; while (s && c.measureText(s + "...").width > max) s = s.slice(0, -1); return s.trim() + "..."; };
  const wrap = (s, max) => s.split("\n").flatMap(p => { const rows = [""]; for (let w of p.split(" ")) { while (c.measureText(w).width > max) { let n = w.length; while (n > 1 && c.measureText(w.slice(0, n)).width > max) n--; rows.push(w.slice(0, n)); w = w.slice(n); } const now = rows.at(-1); if (now && c.measureText(now + " " + w).width > max) rows.push(w); else rows[rows.length - 1] = now ? now + " " + w : w; } return rows; });
  const block = (s, font, size, low, max, high, gap = 1.25) => { let rows; for (;; size--) { c.font = `${size}px ${font}`; rows = wrap(s, max); if (rows.length * size * gap <= high || size <= low) return { rows, size, gap: size * gap }; } };
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.fillStyle = PAPER; c.fillRect(X[0], Y, X[5] - X[0], tall); c.fillStyle = t.color; c.fillRect(X[0], Y, X[2] - X[0], tall);
  c.textBaseline = "alphabetic"; c.fillStyle = INK;

  // the back flap and the spine read sideways, the way they do on a shelf
  const side = (x, w, draw) => { c.save(); c.translate(x + w / 2, Y + tall / 2); c.rotate(Math.PI / 2); draw(); c.restore(); };
  side(X[1], wide[1], () => { c.textAlign = "left"; c.font = `${50}px Anton`; const n = "C" + t.length, nw = c.measureText(n).width; c.fillText(n, tall / 2 - 28 - nw, 20); let z = 62; do c.font = `${z}px Marker`; while (c.measureText(t.name).width > tall - nw - 90 && --z > 26); c.fillText(cut(t.name, tall - nw - 90), -tall / 2 + 28, z * .34); });
  side(X[0], wide[0], () => { c.textAlign = "center"; c.font = "34px Elite"; const l = [t.to && `For ${t.to}`, t.by && `From ${t.by}`].filter(Boolean).join(", "); c.fillText(cut(l || "Made at " + shop, tall - 60), 0, l ? -10 : 12); if (l) { c.font = "26px Elite"; c.fillText(cut("Made at " + shop, tall - 60), 0, 38); } });

  // the front
  { const x = X[2], w = wide[2], m = 32, S = w - m * 2; c.fillStyle = INK; c.textAlign = "center";
    const n = pics.length == 4 ? 2 : 1, q = S / n; c.fillRect(x + m - 6, Y + m - 6, S + 12, S + 12); c.filter = "grayscale(1) contrast(1.5)"; if (pics.length) for (let i = 0; i < n * n; i++) { const im = pics[i], k = Math.min(im.width, im.height); c.drawImage(im, (im.width - k) / 2, (im.height - k) / 2, k, k, x + m + i % n * q, Y + m + Math.floor(i / n) * q, q, q); } c.filter = "none";
    c.save(); c.globalCompositeOperation = "multiply"; c.fillStyle = t.color; c.fillRect(x + m, Y + m, S, S); c.restore();
    c.fillStyle = INK; const top = Y + m + S + 18, high = Y + tall - top - 74, b = block(t.name, "Marker", 92, 30, S, high, 1.05); let y = top + (high - b.rows.length * b.gap) / 2 + b.size * .9; for (const r of b.rows) { c.fillText(cut(r, S), x + w / 2, y); y += b.gap; }
    c.font = "32px Elite"; c.fillText(cut(t.to ? `for ${t.to}` : `${t.a.length + t.b.length} songs`, S), x + w / 2, Y + tall - 34); }

  // the songs, as big as they'll go
  { const x = X[3] + 30, w = wide[3] - 60, sides = [["Side A", t.a], ["Side B", t.b]].filter(s => s[1].length), lines = sides.reduce((n, s) => n + s[1].length + 1.9, 0), row = Math.min(58, (tall - 40) / lines), rows = [...t.a, ...t.b].map(s => [s.title, s.artist].filter(Boolean).join(", ")); let z = row * .62; for (;; z--) { c.font = `${z}px Elite`; const most = w - c.measureText("00. 00:00").width - 14; if (z <= 25 || rows.every(r => c.measureText(r).width <= most)) break; } let y = Y + 26 + row * .7; c.textAlign = "left";
    for (const [name, l] of sides) { c.font = `${Math.min(46, row * .95)}px Marker`; c.fillText(name, x, y + row * .2); c.fillRect(x, y + row * .42, w, 3); y += row * 1.35;
      l.forEach((s, i) => { c.font = `${z}px Elite`; const tm = mmss(s.seconds), tw = tm ? c.measureText(tm).width + 12 : 0; if (tm) c.fillText(tm, x + w - tw + 12, y); const no = `${i + 1}. `; c.fillText(no + cut([s.title, s.artist].filter(Boolean).join(", "), w - tw - c.measureText(no).width), x, y); y += row; }); y += row * .55; } }

  // the note
  { const x = X[4] + 34, w = wide[4] - 68; let y = Y + 74; c.textAlign = "left"; if (t.to) { c.font = "50px Marker"; c.fillText(cut(t.to + ",", w), x, y); y += 26; } else y = Y + 34; const end = Y + tall - (t.by ? 92 : 34);
    if (t.note) { const b = block(t.note, "Marker", 40, 15, w, end - y, 1.32); y += b.size; for (const r of b.rows) { c.fillText(r, x, y); y += b.gap; } } else { c.fillStyle = "#1b1a1840"; for (y += 60; y < end; y += 62) c.fillRect(x, y, w, 2); c.fillStyle = INK; }
    if (t.by) { c.textAlign = "right"; c.font = "46px Marker"; c.fillText(cut(t.by, w), x + w, Y + tall - 40); } }

  // cut and fold marks, kept outside the strip so they get trimmed away
  c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(X[0], Y, X[5] - X[0], tall); c.textAlign = "center"; c.font = "27px Elite"; c.fillStyle = INK;
  for (const [i, way] of [[1, "back"], [2, "back"], [3, "back"], [4, "forward"]]) { c.setLineDash([10, 8]); for (const [a, b] of [[Y - 46, Y - 6], [Y + tall + 6, Y + tall + 46]]) { c.beginPath(); c.moveTo(X[i], a); c.lineTo(X[i], b); c.stroke(); } c.fillText(way, X[i], Y - 58 - (i == 1 ? 34 : 0)); } c.setLineDash([]);
  c.font = "56px Marker"; c.fillText("Cut out the strip and fold it on the marks", W / 2, 260); c.font = "34px Elite"; c.fillText("Print at 100%, not \"fit to page\". The folds marked back go away from you, and the one marked forward comes toward you.", W / 2, 330);
  const y = Y + tall + 210; c.fillRect(W / 2 - DPI, y, DPI * 2, 4); for (const k of [-1, 0, 1]) c.fillRect(W / 2 + k * DPI - 2, y - 18, 4, 40); c.fillText("These marks should be 1 inch apart.", W / 2, y + 74);
  return cv.toDataURL("image/jpeg", .92).split(",")[1];
}
