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
  const left = inner.left + inner.width / 2 - (outer.left + outer.width / 2);
  const top = inner.top + inner.height / 2 - (outer.top + outer.height / 2);
  strip.scrollBy({
    left: isWide ? left : 0,
    top: isTall ? top : 0,
    behavior: reducedMotion() ? 'auto' : behavior,
  });
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
