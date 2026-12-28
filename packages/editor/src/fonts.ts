import { type FontChoice, isFontFamily } from 'iris-editor-core';

/** Shown when a page wants no fonts, or gave none a canvas can use. */
const SYSTEM_ONLY: readonly FontChoice[] = [{ label: 'System', family: 'system' }];

/** The page's fonts, or undefined for the built-in ones. */
export function readFonts(
  given: readonly FontChoice[] | undefined,
): readonly FontChoice[] | undefined {
  if (!Array.isArray(given)) return undefined;
  const usable = given.filter((font) => isFontFamily(font?.family));
  return usable.length === 0 ? SYSTEM_ONLY : usable;
}
