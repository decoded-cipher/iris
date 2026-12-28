/** The dark bar of actions that floats by a selection. */

import type { IconName } from '../icons.js';
import type { Kit } from '../kit.js';

const GAP = 14;
const EDGE = 6;

export interface FloatBar {
  readonly container: HTMLElement;
  /** Buttons in one group share a background. */
  addGroup(): HTMLElement;
  addButton(
    group: HTMLElement,
    name: IconName,
    label: string,
    onClick: () => void,
  ): HTMLButtonElement;
  /** Above these bounds, or below when there is no room. */
  place(bounds: { left: number; right: number; top: number; bottom: number }): void;
}

export function buildFloatBar(kit: Kit, stage: HTMLElement, label: string): FloatBar {
  const container = document.createElement('div');
  container.className = 'iris-shape-toolbar';
  container.setAttribute('role', 'toolbar');
  container.setAttribute('aria-label', label);
  container.hidden = true;
  stage.appendChild(container);
  return {
    container,
    addGroup() {
      const group = document.createElement('div');
      group.className = 'iris-shape-toolbar-group';
      container.append(group);
      return group;
    },
    addButton(group, name, text, onClick) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'iris-shape-toolbar-button';
      button.dataset.action = name;
      button.title = text;
      button.setAttribute('aria-label', text);
      button.innerHTML = kit.icon(name);
      button.addEventListener('click', onClick);
      group.append(button);
      return button;
    },
    place(bounds) {
      const { offsetWidth: width, offsetHeight: height } = container;
      const maxLeft = stage.clientWidth - width - EDGE;
      const maxTop = stage.clientHeight - height - EDGE;
      const above = bounds.top - GAP - height;
      const top = above >= EDGE ? above : bounds.bottom + GAP;
      const left = (bounds.left + bounds.right - width) / 2;
      container.style.left = `${Math.round(Math.max(EDGE, Math.min(left, maxLeft)))}px`;
      container.style.top = `${Math.round(Math.max(EDGE, Math.min(top, maxTop)))}px`;
    },
  };
}
