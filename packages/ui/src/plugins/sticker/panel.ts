/**
 * The Sticker screen's controls: a strip of tiles, and the sets under it. Clicking a
 * tile places it. Every action is a plain button, so the keyboard reaches all of it.
 */

import { buildDropdown } from '../../dom/dropdown.js';
import { setIconText } from '../../dom/icon-text.js';
import { stackControls } from '../../dom/stack-controls.js';
import { fillIn, type Kit } from '../../kit.js';
import { EU_LABEL_VARIANTS, type EuLabelVariant, type LibrarySticker } from './assets.js';
import { STICKER_TEXT } from './text.js';
import { ACCEPTED_STICKER_TYPES } from './upload.js';

/** Sets whose tiles are image stickers from the library. */
export type ImageStickerSet = 'markers' | 'eu' | 'custom';
export type StickerSet = ImageStickerSet | 'emoji';

const SETS: ReadonlyArray<StickerSet> = ['emoji', 'markers', 'eu', 'custom'];

/** One click away; the last tile opens all the others. */
const QUICK_EMOJI = [
  ['⭐', 'star'],
  ['😊', 'smile'],
  ['👍', 'thumbsUp'],
  ['👎', 'thumbsDown'],
  ['🎨', 'palette'],
  ['🖌️', 'paintbrush'],
  ['🌤️', 'smallCloud'],
  ['🌥️', 'largeCloud'],
] as const;

export interface StickerPanelOptions {
  readonly kit: Kit;
  readonly initialSet: StickerSet;
  readonly initialVariant: EuLabelVariant;
  /** Stickers shown for a set (the EU set depends on the colourway). */
  readonly stickersFor: (
    set: ImageStickerSet,
    variant: EuLabelVariant,
  ) => ReadonlyArray<LibrarySticker>;
  readonly onPick: (sticker: LibrarySticker) => void;
  readonly onPickEmoji: (char: string) => void;
  /** "More emoji" was pressed. */
  readonly onChooseEmoji: () => void;
  readonly onUpload: (file: File) => void;
  readonly onRemoveCustom: (sticker: LibrarySticker) => void;
  readonly onSetChange: (set: StickerSet) => void;
  readonly onVariantChange: (variant: EuLabelVariant) => void;
}

export interface StickerPanel {
  readonly container: HTMLDivElement;
  /** Re-render the tiles (after an upload or removal). */
  refresh(): void;
  setBusy(busy: boolean): void;
  /** While the emoji list is on its way. */
  setEmojiBusy(busy: boolean): void;
  /** Show an upload problem under the tiles; `null` clears it. */
  setNotice(message: string | null): void;
  closePopovers(): void;
  /** Return focus to "More emoji" (after the picker closes). */
  focusEmojiTile(): void;
  /** Focus the chosen set's button, which is always on screen. */
  focusActiveSet(): void;
}

export function buildStickerPanel(options: StickerPanelOptions): StickerPanel {
  const { kit } = options;
  const text = kit.text(STICKER_TEXT);
  let activeSet = options.initialSet;
  let variant = options.initialVariant;

  const container = document.createElement('div');
  container.className = 'iris-sticker-panel';

  const header = document.createElement('div');
  header.className = 'iris-sticker-header';

  const setGroup = document.createElement('div');
  setGroup.className = 'iris-segments';
  setGroup.setAttribute('role', 'group');
  setGroup.setAttribute('aria-label', text.sets);
  const setButtons = new Map<StickerSet, HTMLButtonElement>();
  for (const set of SETS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-sticker-set';
    button.dataset.set = set;
    button.textContent = text[set];
    button.addEventListener('click', () => {
      if (activeSet === set) return;
      activeSet = set;
      setNotice(null);
      options.onSetChange(set);
      render();
    });
    setButtons.set(set, button);
    setGroup.appendChild(button);
  }

  const variantField = document.createElement('div');
  variantField.className = 'iris-sticker-variant';
  const variantText = document.createElement('span');
  variantText.setAttribute('aria-hidden', 'true');
  variantText.textContent = text.style;
  const variantPicker = buildDropdown({
    kit,
    label: text.style,
    // Same size as annotate's font picker.
    className: 'iris-annotate-font iris-sticker-variant-select',
    items: EU_LABEL_VARIANTS.map(({ id, name }) => ({ value: id, label: text[name] })),
    value: variant,
    onChange: (next) => {
      variant = next;
      options.onVariantChange(variant);
      render();
    },
  });
  variantField.append(variantText, variantPicker.button);

  const strip = document.createElement('div');
  strip.className = 'iris-sticker-strip iris-strip';
  strip.setAttribute('role', 'group');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = ACCEPTED_STICKER_TYPES;
  fileInput.hidden = true;
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    // Reset so picking the same file again still fires `change`.
    fileInput.value = '';
    if (file) options.onUpload(file);
  });

  const uploadButton = document.createElement('button');
  uploadButton.type = 'button';
  uploadButton.className = 'iris-action iris-sticker-upload';
  setIconText(uploadButton, kit.icon('picture'), text.upload);
  uploadButton.addEventListener('click', () => fileInput.click());
  if (!kit.hides('upload')) header.append(uploadButton);
  header.append(setGroup, variantField);

  const emojiTiles = QUICK_EMOJI.map(([char, name]) => {
    const button = tile(fillIn(text.addEmoji, { name: text[name] }), () =>
      options.onPickEmoji(char),
    );
    button.dataset.char = char;
    button.textContent = char;
    return button;
  });
  const emojiButton = tile(text.moreEmoji, () => options.onChooseEmoji());
  emojiButton.classList.add('iris-sticker-choose-emoji');
  emojiButton.innerHTML = kit.icon('more');

  const notice = document.createElement('p');
  notice.className = 'iris-sticker-notice';
  notice.hidden = true;

  stackControls(kit, container, [strip, notice], header);
  container.append(fileInput);

  function setNotice(message: string | null): void {
    notice.textContent = message ?? '';
    notice.hidden = message === null;
  }

  function render(): void {
    const own = options.stickersFor('custom', variant).length;
    for (const [id, button] of setButtons) {
      button.setAttribute('aria-pressed', String(id === activeSet));
      button.hidden = id === 'custom' && own === 0 && activeSet !== 'custom';
    }
    variantField.hidden = activeSet !== 'eu';
    strip.setAttribute('aria-label', text[activeSet]);
    strip.dataset.set = activeSet;

    if (activeSet === 'emoji') {
      strip.replaceChildren(...emojiTiles, emojiButton);
      return;
    }
    const tiles: HTMLElement[] = [];
    for (const sticker of options.stickersFor(activeSet, variant)) {
      tiles.push(activeSet === 'custom' ? customTile(sticker) : stickerTile(sticker));
    }
    strip.replaceChildren(...tiles);
    if (activeSet === 'custom' && tiles.length === 0) {
      const hint = document.createElement('p');
      hint.className = 'iris-sticker-hint';
      hint.textContent = text.noneYet;
      strip.appendChild(hint);
    }
  }

  function tile(label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-sticker-tile';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  function stickerTile(sticker: LibrarySticker): HTMLButtonElement {
    const button = tile(fillIn(text.addSticker, { name: sticker.label }), () =>
      options.onPick(sticker),
    );
    button.dataset.stickerId = sticker.id;
    button.title = sticker.label;
    const img = document.createElement('img');
    img.src = sticker.src;
    img.alt = '';
    img.draggable = false;
    button.append(img);
    return button;
  }

  function customTile(sticker: LibrarySticker): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'iris-sticker-custom';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'iris-sticker-remove';
    remove.innerHTML = kit.icon('close', { width: 12, height: 12 });
    remove.setAttribute('aria-label', fillIn(text.remove, { name: sticker.label }));
    remove.addEventListener('click', () => {
      const index = removeButtons().indexOf(remove);
      options.onRemoveCustom(sticker);
      // The strip re-rendered without this tile: focus the tile that took its
      // place (or the new last one), or the upload button once the library is empty.
      const remaining = removeButtons();
      (remaining[Math.min(index, remaining.length - 1)] ?? uploadButton).focus({
        preventScroll: true,
      });
    });
    wrapper.append(stickerTile(sticker), remove);
    return wrapper;
  }

  function removeButtons(): HTMLButtonElement[] {
    return Array.from(strip.querySelectorAll<HTMLButtonElement>('.iris-sticker-remove'));
  }

  render();

  return {
    container,
    refresh: render,
    setBusy(busy) {
      uploadButton.disabled = busy;
      uploadButton.setAttribute('aria-busy', String(busy));
    },
    setEmojiBusy: (busy) => emojiButton.setAttribute('aria-busy', String(busy)),
    setNotice,
    closePopovers: () => variantPicker.close(),
    focusActiveSet: () => setButtons.get(activeSet)?.focus({ preventScroll: true }),
    focusEmojiTile() {
      if (emojiButton.isConnected) emojiButton.focus({ preventScroll: true });
    },
  };
}
