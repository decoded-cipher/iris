/** Where `element` will be once the tool bars in `host` have slid in. */
export function settledRect(element: HTMLElement, host: HTMLElement): DOMRect {
  const rect = element.getBoundingClientRect();
  // Not in the unit tests' DOM.
  const animations = host.getAnimations?.({ subtree: true }) ?? [];
  const moving = new Set(
    animations.map(({ effect }) => (effect instanceof KeyframeEffect ? effect.target : null)),
  );
  for (const bar of moving) {
    if (bar?.contains(element)) rect.y -= new DOMMatrix(getComputedStyle(bar).transform).m42;
  }
  return rect;
}
