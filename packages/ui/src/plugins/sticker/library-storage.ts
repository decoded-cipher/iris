/**
 * The per-site "Your stickers" library, kept in the browser under its
 * own key (separate from preferences: stickers are image data and can run to
 * hundreds of KB, preferences stay tiny). Kept under the same storage scope
 * as the preferences.
 */

import { type KeyValueStorage, openStorage } from '../../preferences/key-value.js';
import type { LibrarySticker } from './assets.js';

const STORAGE_KEY_PREFIX = 'iris:stickers:v1';

/**
 * Character budget for the whole library. `localStorage` stores UTF-16, so
 * 1.5M characters is ~3 MB of the origin's ~5 MB quota, which the page
 * shares. Uploads that would push past this are refused up front.
 */
export const LIBRARY_CHAR_BUDGET = 1_500_000;

function storageKey(storageScope: string): string {
  return `${STORAGE_KEY_PREFIX}:${storageScope}`;
}

/** Read the library; malformed entries are dropped, unreadable storage yields `[]`. */
export function loadCustomStickers(
  storageScope: string,
  storage?: KeyValueStorage | null,
): LibrarySticker[] {
  try {
    const raw = openStorage(storage)?.getItem(storageKey(storageScope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLibrarySticker);
  } catch {
    return [];
  }
}

/**
 * Write the library. Returns `false` when storage refuses the write (quota,
 * private mode, disabled storage) so the caller can tell the user the sticker
 * lasts only for this session.
 */
export function saveCustomStickers(
  storageScope: string,
  stickers: ReadonlyArray<LibrarySticker>,
  storage?: KeyValueStorage | null,
): boolean {
  try {
    const place = openStorage(storage);
    if (!place) return false;
    if (stickers.length === 0) place.removeItem(storageKey(storageScope));
    else place.setItem(storageKey(storageScope), JSON.stringify(stickers));
    return true;
  } catch {
    return false;
  }
}

/** Characters the library would occupy in storage. */
export function libraryCharCount(stickers: ReadonlyArray<LibrarySticker>): number {
  return stickers.reduce((sum, sticker) => sum + sticker.src.length + sticker.label.length, 0);
}

function isLibrarySticker(value: unknown): value is LibrarySticker {
  if (typeof value !== 'object' || value === null) return false;
  const v: Record<string, unknown> = { ...value };
  return (
    typeof v.id === 'string' &&
    typeof v.label === 'string' &&
    typeof v.src === 'string' &&
    // Only data: URLs: a stored remote URL would taint the bake canvas.
    v.src.startsWith('data:image/') &&
    typeof v.width === 'number' &&
    v.width > 0 &&
    typeof v.height === 'number' &&
    v.height > 0
  );
}
