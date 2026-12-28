/** Where settings and stickers are kept: `localStorage`, `sessionStorage`, or a page's own. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * The page's own storage, or the browser's. `null` keeps nothing. Call it inside a
 * `try`: where storage is blocked, even looking at `localStorage` throws.
 */
export function openStorage(given: KeyValueStorage | null | undefined): KeyValueStorage | null {
  if (given !== undefined) return given;
  return typeof localStorage === 'undefined' ? null : localStorage;
}
