/** The way a strip scrolls: sideways, or up and down like the rail on a wide screen. */
export function scrollAxis(strip: HTMLElement): 'x' | 'y' {
  return getComputedStyle(strip).overflowY === 'hidden' ? 'x' : 'y';
}

/** Scroll a strip so `item` sits in its middle. Never scrolls the page, unlike `scrollIntoView`. */
export function revealIn(
  strip: HTMLElement,
  item: HTMLElement,
  behavior: ScrollBehavior = 'smooth',
): void {
  const isWide = strip.scrollWidth > strip.clientWidth;
  const isTall = strip.scrollHeight > strip.clientHeight;
  if (!isWide && !isTall) return;
  const outer = strip.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  const how = reducedMotion() ? 'auto' : behavior;
  if (scrollAxis(strip) === 'x') {
    const left = inner.left + inner.width / 2 - (outer.left + outer.width / 2);
    strip.scrollBy({ left, behavior: how });
  } else {
    const top = inner.top + inner.height / 2 - (outer.top + outer.height / 2);
    strip.scrollBy({ top, behavior: how });
  }
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
