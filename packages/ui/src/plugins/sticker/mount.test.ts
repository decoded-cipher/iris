/**
 * Sticker tab behaviour a user relies on: picking a tile places that sticker
 * centred and selected (one undo step), the colourway select swaps which EU
 * label variant gets placed, the Emoji set places a picked emoji, and Delete
 * removes the selection.
 */

import {
  type AnnotateState,
  createStore,
  type EmojiShape,
  initialAnnotateState,
  type SourceImage,
  type StickerShape,
} from 'iris-editor-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKit } from '../../kit.js';
import { euLabelStickers } from './assets.js';
import { createStickerLibrary } from './library.js';
import { saveCustomStickers } from './library-storage.js';
import { mountStickerUtility } from './mount.js';
import { STICKER_TEXT } from './text.js';

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

// Only the dimensions matter to placement; nothing paints in jsdom.
const SOURCE = {
  width: 1600,
  height: 900,
  bitmap: undefined as unknown as CanvasImageSource,
  mimeType: 'image/png',
} as unknown as SourceImage;

describe('sticker mount', () => {
  let stageHost: HTMLElement;
  let utilHost: HTMLElement;
  let destroy: () => void;

  beforeEach(() => {
    localStorage.clear();
    // jsdom lacks ResizeObserver.
    vi.stubGlobal('ResizeObserver', StubResizeObserver);
    stageHost = document.createElement('div');
    utilHost = document.createElement('div');
    document.body.append(stageHost, utilHost);
  });

  afterEach(() => {
    destroy();
    vi.unstubAllGlobals();
    stageHost.remove();
    utilHost.remove();
  });

  function mount() {
    const store = createStore<AnnotateState>(
      initialAnnotateState({ imageSize: { width: SOURCE.width, height: SOURCE.height } }),
    );
    const onCommit = vi.fn();
    const onAnnounce = vi.fn();
    const handle = mountStickerUtility({
      kit: createKit(),
      stageHost,
      utilHost,
      source: SOURCE,
      store,
      library: createStickerLibrary(createKit(), 'test-site'),
      onCommit,
      onAnnounce,
    });
    destroy = () => handle.destroy();
    return { store, onCommit, onAnnounce };
  }

  function showSet(id: string): void {
    utilHost.querySelector<HTMLButtonElement>(`.iris-sticker-set[data-set="${id}"]`)?.click();
  }

  /** Its code only loads now. */
  function openPicker(): Promise<HTMLElement> {
    utilHost.querySelector<HTMLButtonElement>('.iris-sticker-choose-emoji')?.click();
    return vi.waitFor(() => {
      const picker = stageHost.querySelector<HTMLElement>('[aria-label="Emoji picker"]');
      if (!picker) throw new Error('no emoji picker');
      return picker;
    });
  }

  function tile(label: string): HTMLButtonElement {
    const el = utilHost.querySelector<HTMLButtonElement>(
      `button[aria-label="Add ${label} sticker"]`,
    );
    if (!el) throw new Error(`no tile for ${label}`);
    return el;
  }

  it('places the picked EU label centred and selected, as one commit', () => {
    const { store, onCommit, onAnnounce } = mount();
    showSet('eu');
    tile('AI generated').click();

    const state = store.get();
    expect(state.shapes).toHaveLength(1);
    const shape = state.shapes[0] as StickerShape;
    expect(shape.kind).toBe('sticker');
    expect(state.selectedIds).toEqual([shape.id]);
    expect(shape.src).toBe(euLabelStickers('black', STICKER_TEXT.english)[1]?.src);
    expect(shape.x + shape.width / 2).toBeCloseTo(800, 0);
    expect(shape.y + shape.height / 2).toBeCloseTo(450, 0);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onAnnounce).toHaveBeenCalledWith(expect.stringContaining('AI generated sticker placed'));
  });

  it('places the colourway chosen in the Style menu', () => {
    const { store } = mount();
    showSet('eu');
    utilHost.querySelector<HTMLButtonElement>('.iris-sticker-variant-select')?.click();
    document.querySelector<HTMLElement>('.iris-dropdown-item[data-value="white-50"]')?.click();
    tile('AI').click();
    expect((store.get().shapes[0] as StickerShape).src).toBe(
      euLabelStickers('white-50', STICKER_TEXT.english)[0]?.src,
    );
  });

  it('removes the selected sticker with the Delete key', () => {
    const { store, onCommit } = mount();
    showSet('eu');
    tile('AI modified').click();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(store.get().shapes).toEqual([]);
    expect(onCommit).toHaveBeenCalledTimes(2);
  });

  it('opens the picker from the last emoji tile and places the pick centred, then closes it', async () => {
    const { store, onCommit } = mount();
    const picker = await openPicker();
    expect(picker.hidden).toBe(false);

    const cell = stageHost.querySelector<HTMLButtonElement>('.iris-sticker-emoji-cell');
    if (!cell) throw new Error('no emoji cell');
    cell.click();

    const state = store.get();
    expect(state.shapes).toHaveLength(1);
    const shape = state.shapes[0] as EmojiShape;
    expect(shape.kind).toBe('emoji');
    expect(shape.emoji).toBe(cell.dataset.char);
    expect(state.selectedIds).toEqual([shape.id]);
    expect(shape.x + shape.size / 2).toBeCloseTo(800, 0);
    expect(shape.y + shape.size / 2).toBeCloseTo(450, 0);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(picker.hidden).toBe(true);
    // Focus comes back to the strip instead of vanishing with the picker.
    expect(document.activeElement?.classList.contains('iris-sticker-choose-emoji')).toBe(true);

    // The strip's tile reopens it for the next emoji.
    utilHost.querySelector<HTMLButtonElement>('.iris-sticker-choose-emoji')?.click();
    expect(picker.hidden).toBe(false);
  });

  it('keeps the picker closed when another set is chosen while it loads', async () => {
    const { store } = mount();
    const more = utilHost.querySelector<HTMLButtonElement>('.iris-sticker-choose-emoji');
    more?.click();
    expect(more?.getAttribute('aria-busy')).toBe('true');
    showSet('markers');
    await vi.waitFor(() => expect(more?.getAttribute('aria-busy')).toBe('false'));
    expect(stageHost.querySelector<HTMLElement>('[aria-label="Emoji picker"]')?.hidden).toBe(true);
    expect(store.get().shapes).toEqual([]);
  });

  it('forgets the picker when the tool is closed while it loads', async () => {
    const { onAnnounce } = mount();
    const more = utilHost.querySelector<HTMLButtonElement>('.iris-sticker-choose-emoji');
    more?.click();
    destroy();
    await vi.waitFor(() => expect(more?.getAttribute('aria-busy')).toBe('false'));
    expect(stageHost.childElementCount).toBe(0);
    expect(onAnnounce).not.toHaveBeenCalled();
  });

  it('places a quick emoji and a marker with one click each', () => {
    const { store } = mount();
    utilHost.querySelector<HTMLButtonElement>('[data-char="👍"]')?.click();
    showSet('markers');
    tile('Marker 2').click();
    expect(store.get().shapes).toMatchObject([
      { kind: 'emoji', emoji: '👍' },
      { kind: 'sticker', width: expect.any(Number) },
    ]);
  });

  it('places a selected image and then offers "Yours"', async () => {
    const { store } = mount();
    const yours = utilHost.querySelector<HTMLElement>('.iris-sticker-set[data-set="custom"]');
    expect(yours?.hidden).toBe(true);
    const input = utilHost.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('no file input');
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>';
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File([svg], 'logo.svg', { type: 'image/svg+xml' })],
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(store.get().shapes).toHaveLength(1));
    expect(yours?.hidden).toBe(false);
  });

  it('leaves the selected sticker alone while arrow keys move through the emoji grid', async () => {
    const { store } = mount();
    showSet('eu');
    tile('AI').click();
    const before = store.get().shapes[0];
    showSet('emoji');
    await openPicker();
    const cell = stageHost.querySelector<HTMLButtonElement>('.iris-sticker-emoji-cell');
    cell?.focus();
    cell?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    cell?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(store.get().shapes[0]).toBe(before);
  });

  it('shows a failed upload in the panel, not only to screen readers', async () => {
    mount();
    showSet('custom');
    const input = utilHost.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('no file input');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['nope'], 'broken.svg', { type: 'image/svg+xml' })],
    });
    input.dispatchEvent(new Event('change'));
    const notice = utilHost.querySelector<HTMLElement>('.iris-sticker-notice');
    await vi.waitFor(() => expect(notice?.hidden).toBe(false));
    expect(notice?.textContent).toBe('That SVG file could not be read.');

    // Switching sets clears it.
    showSet('eu');
    expect(notice?.hidden).toBe(true);
  });

  it('moves focus to the neighbouring tile after removing an upload', () => {
    saveCustomStickers('test-site', [
      { id: 'a', label: 'Alpha', src: 'data:image/png;base64,AAAA', width: 1, height: 1 },
      { id: 'b', label: 'Beta', src: 'data:image/png;base64,AAAA', width: 1, height: 1 },
    ]);
    mount();
    showSet('custom');
    const removeAlpha = utilHost.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove Alpha from your stickers"]',
    );
    removeAlpha?.click();
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Remove Beta from your stickers',
    );
    const removeBeta = document.activeElement;
    if (removeBeta instanceof HTMLButtonElement) removeBeta.click();
    expect(document.activeElement?.classList.contains('iris-sticker-upload')).toBe(true);
  });

  it('moves focus to the sticker sets once the selection is deleted', () => {
    mount();
    showSet('eu');
    tile('AI').click();
    const deleteButton = stageHost.querySelector<HTMLButtonElement>('[data-action="delete"]');
    deleteButton?.focus();
    deleteButton?.click();
    expect(document.activeElement?.classList.contains('iris-sticker-set')).toBe(true);
  });
});
