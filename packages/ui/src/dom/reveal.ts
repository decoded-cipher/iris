/** Scroll a strip so `item` sits in its middle. Never scrolls the page, unlike `scrollIntoView`. */
export function revealIn(
  strip: HTMLElement,
  item: HTMLElement,
  behavior: ScrollBehavior = 'smooth',
): void {
  if (strip.scrollWidth <= strip.clientWidth) return;
  const outer = strip.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  const offset = inner.left + inner.width / 2 - (outer.left + outer.width / 2);
  strip.scrollBy({ left: offset, behavior: reducedMotion() ? 'auto' : behavior });
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
