/**
 * Emoji picker popover for the annotate emoji sticker tool.
 *
 * A self-contained overlay (owned by the mount layer, like the inline text
 * editor) with a search box, category tabs, and a scrollable grid. To keep the
 * DOM small the grid renders only the active category — or, while searching,
 * the capped set of name matches — never all ~1,900 cells at once.
 *
 * The picker is purely presentational: clicking a cell reports the chosen
 * character via `onSelect`; the caller arms it as the current emoji and places
 * it on the canvas. The popover is positioned by CSS (absolute, anchored above
 * the panel) so showing it never reflows the stage.
 */

import { listenForKeys } from '../../dom/key-owner.js';
import type { Kit } from '../../kit.js';
import type { EmojiEntry, EmojiGroup } from './emoji-list.js';
import { EMOJI_TEXT } from './emoji-text.js';

// So that one download has both.
export { readEmojiGroups } from './emoji-list.js';

export interface EmojiPickerOptions {
  readonly kit: Kit;
  readonly groups: ReadonlyArray<EmojiGroup>;
  readonly host: HTMLElement;
  /** A cell was chosen; the value is the emoji character. */
  onSelect(char: string): void;
  /** The close (×) button was pressed. */
  onClose(): void;
}

export interface EmojiPickerHandle {
  readonly element: HTMLDivElement;
  show(): void;
  hide(): void;
  readonly isOpen: boolean;
  destroy(): void;
}

/** Fixed column count so the grid lays out predictably and arrow-key navigation can move by row. */
const GRID_COLUMNS = 8;
/** Cap on rendered search matches — a guard against rendering a huge result DOM. */
const MAX_SEARCH_RESULTS = 180;

/**
 * Give an emoji button its visual: the OS colour-emoji glyph as text. Emoji use
 * the operating system's font — no bundled artwork, no network — exactly like
 * the canvas, so the picker preview matches the placed result on every platform.
 */
function fillEmojiVisual(button: HTMLElement, char: string): void {
  const glyph = document.createElement('span');
  glyph.className = 'iris-sticker-emoji-glyph';
  glyph.textContent = char;
  // The button carries the accessible name; the glyph is decorative.
  glyph.setAttribute('aria-hidden', 'true');
  button.append(glyph);
}

export function buildEmojiPicker(options: EmojiPickerOptions): EmojiPickerHandle {
  const { kit, groups } = options;
  const text = kit.text(EMOJI_TEXT);
  let open = false;
  let activeGroupIndex = 0;

  const root = document.createElement('div');
  root.className = 'iris-sticker-emoji-picker';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', text.picker);
  root.hidden = true;
  // Keys pressed inside the picker are the picker's: the canvas shortcuts
  // (nudge, delete, Esc-to-deselect) skip events from this subtree.
  root.dataset.irisOwnKeys = '';

  // ----- Header: title + close -----
  const header = document.createElement('div');
  header.className = 'iris-sticker-emoji-header';
  const title = document.createElement('span');
  title.className = 'iris-sticker-emoji-title';
  title.textContent = text.title;
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'iris-sticker-emoji-close';
  closeButton.innerHTML = kit.icon('close');
  closeButton.setAttribute('aria-label', text.closePicker);
  closeButton.title = text.close;
  closeButton.addEventListener('click', () => options.onClose());
  header.appendChild(title);
  header.appendChild(closeButton);

  // ----- Search -----
  const searchWrap = document.createElement('div');
  searchWrap.className = 'iris-sticker-emoji-search';
  searchWrap.innerHTML = kit.icon('search', { 'aria-hidden': 'true' });
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'iris-sticker-emoji-search-input';
  searchInput.setAttribute('aria-label', text.search);
  searchInput.placeholder = text.search;
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;
  searchWrap.appendChild(searchInput);

  // ----- Category tabs -----
  const tabs = document.createElement('div');
  tabs.className = 'iris-sticker-emoji-tabs iris-strip';
  // Plain category-filter buttons (aria-pressed), not an ARIA tablist — there
  // are no tab panels and search can leave none active, so tab semantics would
  // mislead assistive tech.
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', text.categories);
  const tabButtons: HTMLButtonElement[] = [];
  groups.forEach((group, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'iris-sticker-emoji-tab';
    tab.setAttribute('aria-label', text[group.id]);
    tab.title = text[group.id];
    // The group's first emoji as the tab icon (OS-font glyph).
    const firstEmoji = group.emojis[0];
    if (firstEmoji) {
      fillEmojiVisual(tab, firstEmoji.char);
    }
    tab.addEventListener('click', () => {
      searchInput.value = '';
      setActiveGroup(index);
    });
    tabs.appendChild(tab);
    tabButtons.push(tab);
  });

  // ----- Grid + empty state -----
  const grid = document.createElement('div');
  grid.className = 'iris-sticker-emoji-grid';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', text.title);
  grid.style.setProperty('--iris-emoji-cols', String(GRID_COLUMNS));

  const empty = document.createElement('p');
  empty.className = 'iris-sticker-emoji-empty';
  empty.textContent = text.noneFound;
  empty.hidden = true;

  root.appendChild(header);
  root.appendChild(searchWrap);
  root.appendChild(tabs);
  root.appendChild(grid);
  root.appendChild(empty);
  options.host.appendChild(root);

  function setActiveGroup(index: number): void {
    activeGroupIndex = index;
    tabButtons.forEach((tab, i) => {
      tab.setAttribute('aria-pressed', i === index ? 'true' : 'false');
    });
    const group = groups[index];
    renderCells(group ? group.emojis : []);
  }

  function runSearch(query: string): void {
    const q = query.trim().toLowerCase();
    if (q === '') {
      setActiveGroup(activeGroupIndex);
      return;
    }
    // Searching spans all groups; clear the active category so the highlight
    // doesn't imply the results are scoped to one.
    for (const tab of tabButtons) tab.setAttribute('aria-pressed', 'false');
    const matches: EmojiEntry[] = [];
    for (const group of groups) {
      for (const entry of group.emojis) {
        if (entry.name.includes(q)) {
          matches.push(entry);
          if (matches.length >= MAX_SEARCH_RESULTS) break;
        }
      }
      if (matches.length >= MAX_SEARCH_RESULTS) break;
    }
    renderCells(matches);
  }

  function renderCells(entries: ReadonlyArray<EmojiEntry>): void {
    grid.replaceChildren();
    empty.hidden = entries.length > 0;
    grid.hidden = entries.length === 0;
    entries.forEach((entry, i) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'iris-sticker-emoji-cell';
      // Roving tabindex: only the first cell is in the Tab order; arrow keys
      // move focus among cells. Keeps a several-hundred-cell grid from adding
      // that many Tab stops.
      cell.tabIndex = i === 0 ? 0 : -1;
      cell.dataset.char = entry.char;
      cell.setAttribute('aria-label', entry.name);
      cell.title = entry.name;
      // OS colour-emoji glyph — same font the canvas bakes, so the preview
      // matches the placed result.
      fillEmojiVisual(cell, entry.char);
      cell.addEventListener('click', () => options.onSelect(entry.char));
      grid.appendChild(cell);
    });
    grid.scrollTop = 0;
  }

  function focusCell(index: number): void {
    const cells = grid.querySelectorAll<HTMLButtonElement>('.iris-sticker-emoji-cell');
    const target = cells[index];
    if (!target) return;
    for (const cell of cells) cell.tabIndex = -1;
    target.tabIndex = 0;
    target.focus();
  }

  function onGridKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.classList.contains('iris-sticker-emoji-cell')) {
      return;
    }
    const cells = Array.from(grid.querySelectorAll<HTMLButtonElement>('.iris-sticker-emoji-cell'));
    const current = cells.indexOf(target as HTMLButtonElement);
    if (current === -1) return;
    let next = current;
    switch (event.key) {
      case 'ArrowRight':
        next = Math.min(current + 1, cells.length - 1);
        break;
      case 'ArrowLeft':
        next = Math.max(current - 1, 0);
        break;
      case 'ArrowDown':
        next = Math.min(current + GRID_COLUMNS, cells.length - 1);
        break;
      case 'ArrowUp':
        next = Math.max(current - GRID_COLUMNS, 0);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = cells.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    focusCell(next);
  }

  const onSearchInput = (): void => runSearch(searchInput.value);
  // Esc closes the picker only. Stopping propagation keeps it from reaching
  // the editor's document-level Esc-to-close handler.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !event.composedPath().includes(root)) return;
    event.preventDefault();
    event.stopPropagation();
    options.onClose();
  };
  // Keep the wheel inside the picker: the grid scrolls natively, but the event
  // must not reach the editor's stage zoom handler (which would zoom the image
  // instead). The stage listener is in the bubble phase, so stopping
  // propagation here is enough; we don't preventDefault so native scroll stays.
  const onWheel = (event: WheelEvent): void => event.stopPropagation();
  searchInput.addEventListener('input', onSearchInput);
  grid.addEventListener('keydown', onGridKeyDown);
  const stopKeys = listenForKeys(onKeyDown);
  root.addEventListener('wheel', onWheel);

  setActiveGroup(0);

  return {
    element: root,
    get isOpen(): boolean {
      return open;
    },
    show(): void {
      open = true;
      root.hidden = false;
      // Defer focus so the show-time layout settles first. On touch screens
      // focusing the search box would pop the on-screen keyboard over the
      // grid, so focus the active category instead.
      requestAnimationFrame(() => {
        const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
        if (coarse) (tabButtons[activeGroupIndex] ?? searchInput).focus({ preventScroll: true });
        else searchInput.focus({ preventScroll: true });
      });
    },
    hide(): void {
      open = false;
      root.hidden = true;
    },
    destroy(): void {
      searchInput.removeEventListener('input', onSearchInput);
      grid.removeEventListener('keydown', onGridKeyDown);
      stopKeys();
      root.removeEventListener('wheel', onWheel);
      root.remove();
    },
  };
}
