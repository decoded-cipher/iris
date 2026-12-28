import type { Kit } from '../kit.js';

/** Put a tool's controls, and the row that chooses what they are for, in the page's order. */
export function stackControls(
  kit: Kit,
  container: HTMLElement,
  controls: readonly HTMLElement[],
  tabs: HTMLElement,
): void {
  const isAbove = kit.choices.layout.controlTabs === 'above';
  container.append(...(isAbove ? [tabs, ...controls] : [...controls, tabs]));
}
