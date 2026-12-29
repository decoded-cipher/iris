import { shownScale } from './layout-box.js';

/** The way a strip scrolls: sideways, or up and down like the rail on a wide screen. */
export function scrollAxis(strip: HTMLElement): 'x' | 'y' {
  return getComputedStyle(strip).overflowY === 'hidden' ? 'x' : 'y';
}

/** Kept clear at the ends, which fade while there is more. */
const EDGE_PX = 32;

/**
 * Scroll a strip so `item` sits in its middle. In the rail, which shows most tools at once, no
 * further than needed. Never scrolls the page, unlike `scrollIntoView`.
 */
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
  const scale = shownScale(strip);
  const how = reducedMotion(strip) ? 'auto' : behavior;
  if (scrollAxis(strip) === 'x') {
    const left = inner.left + inner.width / 2 - (outer.left + outer.width / 2);
    strip.scrollBy({ left: left / scale.x, behavior: how });
  } else {
    const above = (inner.top - outer.top) / scale.y - EDGE_PX;
    const below = (inner.bottom - outer.bottom) / scale.y + EDGE_PX;
    const top = above < 0 ? above : Math.max(0, below);
    if (top !== 0) strip.scrollBy({ top, behavior: how });
  }
}

/** Whether the editor this is in should jump to where it would otherwise glide. */
export function reducedMotion(element: Element): boolean {
  const wanted = element.closest<HTMLElement>('.iris-editor')?.dataset.animations;
  if (wanted) return wanted === 'never';
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
