/**
 * Session-scoped sticker library: which set and colourway the panel shows,
 * plus the user's uploads. Lives in the plugin closure so switching tabs
 * keeps the panel where the user left it.
 *
 * Storage is the source of truth for "Yours": another editor in another
 * browser tab may have changed it since this one opened, so every read and
 * every write starts from what storage holds now. Only changes storage
 * refused live here, for the rest of the session.
 */

import { fillIn, type Kit } from '../../kit.js';
import type { KeyValueStorage } from '../../preferences/key-value.js';
import {
  type EuLabelVariant,
  euLabelStickers,
  type LibrarySticker,
  markerStickers,
} from './assets.js';
import {
  LIBRARY_CHAR_BUDGET,
  libraryCharCount,
  loadCustomStickers,
  saveCustomStickers,
} from './library-storage.js';
import type { ImageStickerSet, StickerSet } from './panel.js';
import { STICKER_TEXT } from './text.js';
import { StickerUploadError, stickerFromFile } from './upload.js';

/**
 * Outcome of an upload or removal: `saved` to the site library, applied for
 * this `session` only (storage refused the write), or `refused` (nothing
 * changed).
 */
export interface StickerLibraryResult {
  readonly status: 'saved' | 'session' | 'refused';
  readonly message: string;
  /** The uploaded sticker, also when there was no room to keep it. */
  readonly sticker?: LibrarySticker;
}

export interface StickerLibrary {
  set: StickerSet;
  variant: EuLabelVariant;
  stickersFor(set: ImageStickerSet, variant: EuLabelVariant): ReadonlyArray<LibrarySticker>;
  /** Add an upload to "Yours"; resolves with the outcome and a message for the user. */
  upload(file: File): Promise<StickerLibraryResult>;
  /** Remove an upload; returns the outcome and a message for the user. */
  remove(sticker: LibrarySticker): StickerLibraryResult;
  /**
   * Called after every change to "Yours", so the panel on screen can
   * re-render even if an upload started under an earlier mount.
   */
  subscribe(listener: () => void): () => void;
}

export function createStickerLibrary(
  kit: Kit,
  storageScope: string,
  storage?: KeyValueStorage | null,
): StickerLibrary {
  const text = kit.text(STICKER_TEXT);
  // Uploads storage refused to save, and saved stickers whose removal it
  // refused to save: both apply on top of storage for this session.
  let sessionOnly: LibrarySticker[] = [];
  const hiddenIds = new Set<string>();
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function custom(): LibrarySticker[] {
    const saved = loadCustomStickers(storageScope, storage).filter((s) => !hiddenIds.has(s.id));
    const savedIds = new Set(saved.map((s) => s.id));
    return [...saved, ...sessionOnly.filter((s) => !savedIds.has(s.id))];
  }

  return {
    set: 'emoji',
    variant: 'black',
    stickersFor(set, variant) {
      if (set === 'markers') return markerStickers(text);
      return set === 'eu' ? euLabelStickers(variant, text) : custom();
    },
    async upload(file) {
      let sticker: LibrarySticker;
      try {
        sticker = await stickerFromFile(file, text.unnamed);
      } catch (error) {
        const reason = error instanceof StickerUploadError ? error.reason : 'notAdded';
        return { status: 'refused', message: text[reason] };
      }
      if (libraryCharCount(custom()) + sticker.src.length > LIBRARY_CHAR_BUDGET) {
        return {
          status: 'refused',
          message: text.full,
          sticker,
        };
      }
      const saved = saveCustomStickers(
        storageScope,
        [...loadCustomStickers(storageScope, storage), sticker],
        storage,
      );
      if (!saved) sessionOnly = [...sessionOnly, sticker];
      notify();
      return saved
        ? { status: 'saved', message: fillIn(text.added, { name: sticker.label }), sticker }
        : {
            status: 'session',
            message: fillIn(text.addedForNow, { name: sticker.label }),
            sticker,
          };
    },
    remove(sticker) {
      const removed: StickerLibraryResult = {
        status: 'saved',
        message: fillIn(text.removed, { name: sticker.label }),
      };
      if (sessionOnly.some((s) => s.id === sticker.id)) {
        sessionOnly = sessionOnly.filter((s) => s.id !== sticker.id);
        notify();
        return removed;
      }
      const stored = loadCustomStickers(storageScope, storage);
      const remaining = stored.filter((s) => s.id !== sticker.id);
      // Already gone (another editor removed it) counts as removed.
      if (
        remaining.length === stored.length ||
        saveCustomStickers(storageScope, remaining, storage)
      ) {
        notify();
        return removed;
      }
      hiddenIds.add(sticker.id);
      notify();
      return {
        status: 'session',
        message: fillIn(text.removedForNow, { name: sticker.label }),
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
