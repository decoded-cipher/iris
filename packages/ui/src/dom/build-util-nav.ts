import type { UtilityId } from 'iris-editor-core';
import type { IconName } from '../icons.js';
import type { Kit } from '../kit.js';
import { EDITOR_TEXT } from '../text.js';
import { revealIn } from './reveal.js';
import { fadeEnds } from './strip-ends.js';

export interface UtilityNavEntry {
  readonly id: UtilityId;
  readonly label: string;
  /** One of ours, or an `<svg>` as text for a page's own tool. */
  readonly icon: IconName | { readonly svg: string };
}

export interface UtilityNavElements {
  readonly container: HTMLDivElement;
  readonly buttons: ReadonlyMap<UtilityId, HTMLButtonElement>;
  destroy(): void;
}

export interface BuildUtilityNavOptions {
  readonly kit: Kit;
  /** Tabpanel id wired into each tab's `aria-controls` to complete the tablist/tab/tabpanel triple. */
  panelId: string;
}

/** Build the utility nav. Roving-tabindex per WAI-ARIA APG: active tab `tabindex=0`, others `-1`; the arrow keys, Home and End move active state. A side rail on wide screens, a bottom strip on phones, so both arrow axes work. */
export function buildUtilityNav(
  entries: readonly UtilityNavEntry[],
  initialActive: UtilityId,
  onSelect: (id: UtilityId) => void,
  options: BuildUtilityNavOptions,
): UtilityNavElements {
  const container = document.createElement('div');
  container.className = 'iris-util-nav';
  container.setAttribute('role', 'tablist');
  container.setAttribute('aria-label', options.kit.text(EDITOR_TEXT).tools);

  const buttons = new Map<UtilityId, HTMLButtonElement>();
  for (const entry of entries) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-util-nav-button';
    button.dataset.utilityId = entry.id;
    button.id = `${options.panelId}-tab-${entry.id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', entry.id === initialActive ? 'true' : 'false');
    button.setAttribute('aria-controls', options.panelId);
    button.tabIndex = entry.id === initialActive ? 0 : -1;
    button.innerHTML =
      typeof entry.icon === 'string'
        ? options.kit.icon(entry.icon, { width: 17, height: 17, 'stroke-width': 2 })
        : entry.icon.svg;
    const label = document.createElement('span');
    label.textContent = entry.label;
    button.appendChild(label);
    button.addEventListener('click', () => onSelect(entry.id));
    container.appendChild(button);
    buttons.set(entry.id, button);
  }

  // WAI-ARIA APG "automatic activation" pattern: the keys change selection and focus together.
  container.addEventListener('keydown', (event) => {
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    if (!back && !forward && event.key !== 'Home' && event.key !== 'End') return;
    const ids = entries.map((e) => e.id);
    const currentEl = event.target as HTMLElement | null;
    const currentId = currentEl?.dataset?.utilityId as UtilityId | undefined;
    const currentIdx = currentId ? ids.indexOf(currentId) : -1;
    if (currentIdx === -1) return;

    let nextIdx = currentIdx;
    if (back) nextIdx = (currentIdx - 1 + ids.length) % ids.length;
    else if (forward) nextIdx = (currentIdx + 1) % ids.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = ids.length - 1;

    const nextId = ids[nextIdx];
    if (!nextId || nextId === currentId) return;
    event.preventDefault();
    onSelect(nextId);
    buttons.get(nextId)?.focus();
  });

  return { container, buttons, destroy: fadeEnds(container) };
}

/** Update active tab state and scroll the newly-active tab into view (no-op on non-overflowing desktop strips). */
export function setActiveUtilityButton(
  nav: UtilityNavElements,
  active: UtilityId,
  panel?: HTMLElement,
): void {
  for (const [id, button] of nav.buttons.entries()) {
    const isActive = id === active;
    button.setAttribute('aria-selected', isActive ? 'true' : 'false');
    button.tabIndex = isActive ? 0 : -1;
    if (isActive) {
      revealIn(nav.container, button);
      if (panel) panel.setAttribute('aria-labelledby', button.id);
    }
  }
}
