/**
 * A button that opens a list of choices, in the editor's own look on every device.
 * Focus stays on the button; the highlighted choice is announced through it.
 */

import type { Kit } from '../kit.js';
import { ownsKey } from './key-owner.js';
import { onResize } from './on-resize.js';
import { isTopOverlay, pushOverlay, removeOverlay } from './overlays.js';
import { POP_GAP, placeArrow } from './pop-arrow.js';
import { settledRect } from './settled-rect.js';

export interface DropdownItem<T extends string> {
  readonly value: T;
  readonly label: string;
  /** SVG markup, shown before the label. */
  readonly icon?: string;
  /** Shows the choice in this font. */
  readonly fontFamily?: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
}

export interface Dropdown<T extends string> {
  readonly button: HTMLButtonElement;
  /** Show a choice without calling `onChange`. */
  set(value: T): void;
  /** Grey a choice out, with the reason next to it. */
  disable(value: T, reason: string): void;
  /** Close the list, if it is open. */
  close(): void;
}

export interface DropdownOptions<T extends string> {
  readonly kit: Kit;
  readonly label: string;
  readonly items: ReadonlyArray<DropdownItem<T>>;
  readonly value: T;
  readonly className?: string;
  onChange(value: T): void;
}

const EDGE = 8;
const TYPING_PAUSE_MS = 600;
let count = 0;

export function buildDropdown<T extends string>(options: DropdownOptions<T>): Dropdown<T> {
  const { items } = options;
  const id = `iris-dropdown-${++count}`;
  const disabled = new Map<T, string>();
  let value = options.value;
  let menu: { close(): void } | undefined;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = `iris-dropdown ${options.className ?? ''}`.trim();
  button.setAttribute('role', 'combobox');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', options.label);
  // The canvas shortcuts (Delete, arrows) stay off while it has focus.
  button.dataset.irisOwnKeys = '';
  const text = document.createElement('span');
  text.className = 'iris-dropdown-value';
  button.appendChild(text);
  button.insertAdjacentHTML('beforeend', options.kit.icon('triangleDown', { width: 6, height: 6 }));

  function set(next: T): void {
    value = next;
    button.dataset.value = next;
    text.textContent = items.find((item) => item.value === next)?.label ?? '';
  }
  set(value);

  button.addEventListener('click', (event) => {
    // Inside a <label>, the click would otherwise come round twice.
    event.preventDefault();
    if (menu) menu.close();
    // Enter and Space also click, without a click count.
    else open(event.detail === 0);
  });
  button.addEventListener('keydown', (event) => {
    if (menu || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    open(true);
  });

  function open(byKeys: boolean): void {
    const host = button.closest<HTMLElement>('.iris-editor') ?? document.body;
    // Safari doesn't focus a clicked button.
    button.focus({ preventScroll: true });

    const overlay = document.createElement('div');
    overlay.className = 'iris-nested-overlay iris-dropdown-overlay';
    const list = document.createElement('div');
    list.id = `${id}-list`;
    list.className = 'iris-dropdown-list';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', options.label);
    if (byKeys) list.dataset.keys = '';
    const rows = items.map((item, index) => {
      const row = document.createElement('div');
      row.id = `${id}-${index}`;
      row.className = 'iris-dropdown-item';
      row.dataset.value = item.value;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(item.value === value));
      const name = document.createElement('span');
      name.textContent = item.label;
      if (item.fontFamily) name.style.fontFamily = item.fontFamily;
      if (item.bold) name.style.fontWeight = '700';
      if (item.italic) name.style.fontStyle = 'italic';
      if (item.icon) row.innerHTML = item.icon;
      row.appendChild(name);
      const reason = disabled.get(item.value);
      if (reason !== undefined) {
        row.setAttribute('aria-disabled', 'true');
        const note = document.createElement('small');
        note.textContent = reason;
        row.appendChild(note);
      }
      row.addEventListener('click', () => choose(index));
      row.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        delete list.dataset.keys;
        if (active !== index) highlight(index, false);
      });
      list.appendChild(row);
      return row;
    });
    overlay.appendChild(list);
    host.appendChild(overlay);
    pushOverlay(overlay, () => close());

    let active = -1;
    function highlight(index: number, scroll = true): void {
      const row = rows[index];
      if (!row) return;
      rows[active]?.classList.remove('is-active');
      active = index;
      row.classList.add('is-active');
      button.setAttribute('aria-activedescendant', row.id);
      if (!scroll) return;
      const over = row.offsetTop + row.offsetHeight - (list.scrollTop + list.clientHeight);
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
      else if (over > 0) list.scrollTop += over;
    }

    function choose(index: number): void {
      const item = items[index];
      if (!item || disabled.has(item.value)) return;
      close();
      if (item.value === value) return;
      set(item.value);
      options.onChange(item.value);
    }

    let typed = '';
    let typedAt = 0;
    function jumpTo(letter: string, now: number): void {
      typed = now - typedAt > TYPING_PAUSE_MS ? letter : typed + letter;
      typedAt = now;
      // A single letter moves on to the next match.
      const from = typed.length === 1 ? active + 1 : active;
      for (let i = 0; i < items.length; i++) {
        const index = (from + i) % items.length;
        if (items[index]?.label.toLowerCase().startsWith(typed)) {
          highlight(index);
          return;
        }
      }
    }

    function onKeyDown(event: KeyboardEvent): void {
      if (!overlay.isConnected) {
        close();
        return;
      }
      if (!isTopOverlay(overlay) || !ownsKey(overlay, event)) return;
      event.stopImmediatePropagation();
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      list.dataset.keys = '';
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowDown') highlight(Math.min(active + 1, rows.length - 1));
      else if (event.key === 'ArrowUp') highlight(Math.max(active - 1, 0));
      else if (event.key === 'Home') highlight(0);
      else if (event.key === 'End') highlight(rows.length - 1);
      else if (event.key === 'Enter' || (event.key === ' ' && typed === '')) choose(active);
      else if (event.key.length === 1) jumpTo(event.key.toLowerCase(), event.timeStamp);
    }

    function close(): void {
      menu = undefined;
      removeOverlay(overlay);
      document.removeEventListener('keydown', onKeyDown, true);
      stopResizeWatch();
      overlay.remove();
      button.setAttribute('aria-expanded', 'false');
      button.removeAttribute('aria-controls');
      button.removeAttribute('aria-activedescendant');
    }

    // Keep focus on the button, and any text being written open.
    overlay.addEventListener('mousedown', (event) => event.preventDefault());
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener('keydown', onKeyDown, true);
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-controls', list.id);
    menu = { close };
    const stopResizeWatch = onResize(() => placeList(list, button, host), host);
    highlight(items.findIndex((item) => item.value === value));
  }

  return {
    button,
    set,
    disable: (choice, reason) => {
      disabled.set(choice, reason);
    },
    close: () => menu?.close(),
  };
}

/** Under the button, or above it when there is more room, and always inside the editor. */
function placeList(list: HTMLElement, button: HTMLElement, host: HTMLElement): void {
  const anchor = settledRect(button, host);
  const bounds = host.getBoundingClientRect();
  const below = bounds.bottom - anchor.bottom - POP_GAP - EDGE;
  const above = anchor.top - bounds.top - POP_GAP - EDGE;
  list.style.minWidth = `${anchor.width}px`;
  const isAbove = list.scrollHeight > below && above > below;
  list.dataset.side = isAbove ? 'above' : 'below';
  list.style.maxHeight = `${isAbove ? above : below}px`;
  if (isAbove) list.style.bottom = `${bounds.bottom - anchor.top + POP_GAP}px`;
  else list.style.top = `${anchor.bottom - bounds.top + POP_GAP}px`;
  list.style[isAbove ? 'top' : 'bottom'] = 'auto';
  const middle = anchor.left + (anchor.width - list.offsetWidth) / 2 - bounds.left;
  const left = Math.min(middle, bounds.width - list.offsetWidth - EDGE);
  list.style.left = `${Math.max(EDGE, left)}px`;
  placeArrow(list, anchor.left + anchor.width / 2 - bounds.left);
}
