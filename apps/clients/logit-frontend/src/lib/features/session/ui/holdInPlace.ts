/**
 * Keeps `el`'s bottom edge where it is on screen for a moment while things above it open or fold, by scrolling
 * its scroller the same amount, so what comes after it doesn't move under the next tap (round 30, call E: the
 * effort question opening under a ticked set pushed the next set's tick away and a tap answered "0").
 */
export function holdInPlace(el: Element, ms = 600): void {
  if (typeof window === "undefined") return;
  const scroller = scrollParent(el);
  const start = el.getBoundingClientRect().bottom;
  const end = performance.now() + ms;
  const step = () => {
    if (!el.isConnected || el.getClientRects().length === 0) return;
    const moved = el.getBoundingClientRect().bottom - start;
    if (Math.abs(moved) >= 0.5) scroller.scrollTop += moved;
    if (performance.now() < end) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function scrollParent(el: Element): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if (y === "auto" || y === "scroll") return p;
  }
  return document.scrollingElement ?? document.documentElement;
}
