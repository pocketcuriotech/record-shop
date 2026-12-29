// The first-visit tour: dims the shop, circles one thing at a time and explains it on a taped-up card.
// Each step is { title, text, go(), at() }: go() sets the scene, at() says where to draw the circle (or nothing).
const $ = id => document.getElementById(id);
export function createTour({ steps, onEnd }) {
  const d = $("tour"), spot = $("tourSpot"), card = $("tourCard"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let n = 0, box = null, last = 0;
  const show = i => {
    n = i; const s = steps[i], end = i == steps.length - 1; s.go?.();
    $("tourTitle").textContent = typeof s.title == "function" ? s.title() : s.title; $("tourText").textContent = s.text; $("tourNext").textContent = i ? end ? "Start digging" : "Next" : "Show me around"; $("tourSkip").textContent = i ? "Skip the rest" : "I'll find my way"; $("tourSkip").hidden = end; $("tourPrev").hidden = !i;
    $("tourDots").replaceChildren(...steps.map((_, k) => Object.assign(document.createElement("i"), { className: k == i ? "on" : "" }))); $("tourDots").ariaLabel = `Step ${i + 1} of ${steps.length}`; $("tourNext").focus();
  };
  const place = now => {
    if (!d.open) return; const W = innerWidth, H = innerHeight, dt = Math.min(.1, (now - last) / 1000), r = steps[n].at?.(), cw = card.offsetWidth, ch = card.offsetHeight; last = now;
    let want = r ? { l: Math.max(6, r.left - 10), t: Math.max(6, r.top - 10), r: Math.min(W - 6, r.left + r.width + 10), b: Math.min(H - 6, r.top + r.height + 10) } : { l: W / 2, t: H / 2, r: W / 2, b: H / 2 };
    const k = calm || !box ? 1 : 1 - Math.exp(-dt * 9); box = box ? Object.fromEntries(Object.keys(want).map(q => [q, box[q] + (want[q] - box[q]) * k])) : want;
    Object.assign(spot.style, { left: box.l + "px", top: box.t + "px", width: Math.max(0, box.r - box.l) + "px", height: Math.max(0, box.b - box.t) + "px" }); spot.classList.toggle("none", !r);
    let x = (W - cw) / 2, y = (H - ch) / 2;
    if (r) { const left = want.l, right = W - want.r; if (Math.max(left, right) > cw + 16) { const gap = Math.min(22, (Math.max(left, right) - cw) / 2); x = right >= left ? want.r + gap : want.l - cw - gap; y = (want.t + want.b - ch) / 2; } else y = want.t > H - want.b ? want.t - ch - 22 : want.b + 22; }
    card.style.left = Math.max(10, Math.min(W - cw - 10, x)) + "px"; card.style.top = Math.max(16, Math.min(H - ch - 10, y)) + "px"; requestAnimationFrame(place);
  };
  const end = () => { if (d.open) d.close(); };
  d.addEventListener("close", () => onEnd()); $("tourSkip").onclick = end; $("tourPrev").onclick = () => show(n - 1); $("tourNext").onclick = () => n < steps.length - 1 ? show(n + 1) : end();
  d.addEventListener("keydown", e => { if (e.key == "ArrowRight" && n < steps.length - 1) show(n + 1); else if (e.key == "ArrowLeft" && n) show(n - 1); e.stopPropagation(); });
  return { start() { box = null; d.showModal(); show(0); last = performance.now(); requestAnimationFrame(place); } };
}
