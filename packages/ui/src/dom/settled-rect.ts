import { type Box, boxIn } from './layout-box.js';

/** Where `element` will be in `host` once the tool bars there have slid in. */
export function settledRect(element: HTMLElement, host: HTMLElement): Box {
  const box = boxIn(host, element);
  // Not in the unit tests' DOM.
  const animations = host.getAnimations?.({ subtree: true }) ?? [];
  const moving = new Set(
    animations.map(({ effect }) => (effect instanceof KeyframeEffect ? effect.target : null)),
  );
  let away = 0;
  for (const bar of moving) {
    if (bar?.contains(element)) away += new DOMMatrix(getComputedStyle(bar).transform).m42;
  }
  return { ...box, top: box.top - away, bottom: box.bottom - away };
}
