// The first-visit tour: dims the shop, circles one thing at a time and explains it on a taped-up card.
// Each step is { title, text, go(), at() }: go() sets the scene, at() says where to draw the circle (or nothing).
// look adds a style to the card, and flip: true makes a step the back of the card before it.
const $ = id => document.getElementById(id);
export function createTour({ steps: whole, onEnd, onFlip = () => {} }) {
  let steps = whole, words = {}, turning = false;
  const d = $("tour"), spot = $("tourSpot"), card = $("tourCard"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches; let n = 0, box = null, last = 0;
  // turn the card over: edge on, swap what it says, and round to the other side
  const go = async i => {
    if (turning) return; const back = i > n ? steps[i].flip : steps[n].flip, way = i > n ? 1 : -1; if (!back || calm) return show(i);
    turning = true; onFlip(); const at = (y, up) => ({ transform: `perspective(1000px) translateY(${up}px) rotateY(${y}deg) rotate(-.6deg)` });
    await card.animate([at(0, 0), at(90 * way, -46)], { duration: 260, easing: "cubic-bezier(.5,0,.9,.6)", fill: "forwards" }).finished.catch(() => {}); if (d.open) show(i); card.getAnimations().forEach(a => a.effect.target == card && a.cancel());
    await card.animate([at(-90 * way, -46), at(0, 0)], { duration: 420, easing: "cubic-bezier(.15,.7,.3,1.15)" }).finished.catch(() => {}); turning = false;
  };
  const show = i => {
    n = i; const s = steps[i], end = i == steps.length - 1; s.go?.(); card.className = "card " + (s.look ?? "");
    $("tourTitle").textContent = typeof s.title == "function" ? s.title() : s.title; $("tourText").textContent = s.text; $("tourNext").textContent = i ? end ? words.last ?? "Start digging" : "Next" : words.first ?? "Show me around"; $("tourSkip").textContent = i ? "Skip the rest" : words.skip ?? "I'll find my way"; $("tourSkip").hidden = end; $("tourPrev").hidden = !i;
    const cards = steps.filter(s => !s.flip), on = steps.slice(0, i + 1).filter(s => !s.flip).length - 1; $("tourDots").replaceChildren(...cards.map((_, k) => Object.assign(document.createElement("i"), { className: k == on ? "on" : "" }))); $("tourDots").ariaLabel = `Card ${on + 1} of ${cards.length}`; $("tourNext").focus();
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
  d.addEventListener("close", () => onEnd(steps === whole)); $("tourSkip").onclick = end; $("tourPrev").onclick = () => go(n - 1); $("tourNext").onclick = () => n < steps.length - 1 ? go(n + 1) : end();
  d.addEventListener("keydown", e => { if (e.key == "ArrowRight" && n < steps.length - 1) go(n + 1); else if (e.key == "ArrowLeft" && n) go(n - 1); e.stopPropagation(); });
  return { start(some, say = {}) { steps = some ?? whole; words = say; box = null; d.showModal(); show(0); last = performance.now(); requestAnimationFrame(place); } };
}
