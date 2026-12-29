/**
 * Loads the text-annotation web fonts from fonts.bunny.net, a
 * GDPR-friendly service. A slow or missing font falls back to the generic
 * family, after a limited wait.
 */

import { fontDefFor, loadShapeFonts, type SavedShape, TEXT_FONTS } from 'iris-editor-core';

const LINK_ID = 'iris-annotate-fonts';

/** Build the combined Bunny CSS URL requesting regular+bold, roman+italic per family. */
function buildBunnyUrl(): string {
  const families = TEXT_FONTS.flatMap((f) => (f.bunnyName ? [f.bunnyName] : []));
  // Request 400/700 with italics so bold + italic render as real faces, not
  // synthesized obliques.
  const familyParam = families.map((name) => `${name}:400,400i,700,700i`).join('|');
  return `https://fonts.bunny.net/css?family=${familyParam}&display=swap`;
}

/** A font that never comes must not keep a picture from opening or being saved. */
const LONGEST_WAIT_MS = 3000;

let listing: Promise<void> | undefined;

/**
 * Ask for the fonts, once for the whole page. Resolves when the browser knows them, though
 * their files only load once a text uses them, or when that failed.
 */
export function requestAnnotateFonts(): Promise<void> {
  if (listing && document.getElementById(LINK_ID)) return listing;
  const link = document.createElement('link');
  link.id = LINK_ID;
  link.rel = 'stylesheet';
  link.href = buildBunnyUrl();
  listing = new Promise((resolve) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => {
      // So that the next one to ask tries again.
      link.remove();
      resolve();
    });
  });
  document.head.appendChild(link);
  return listing;
}

/**
 * Have the fonts of these texts ready. A picture baked without them is kept, so it would
 * be saved with the wrong ones. A page with fonts of its own loads those itself.
 */
export async function prepareTextFonts(
  shapes: readonly SavedShape[],
  hasOwnFonts: boolean,
): Promise<void> {
  if (!('fonts' in document)) return;
  const isFromService = (shape: SavedShape): boolean =>
    shape.kind === 'text' && fontDefFor(shape.fontFamily).bunnyName !== null;
  if (!hasOwnFonts && shapes.some(isFromService)) {
    // Counted from now: the list may have been on its way since the tool was opened.
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS));
    await Promise.race([requestAnnotateFonts(), timeout]);
  }
  await loadShapeFonts(
    shapes.map((shape) => ({ ...shape, id: '' })),
    LONGEST_WAIT_MS,
  );
}

/**
 * Call back whenever fonts finish loading, the page's own included, until the returned
 * function is called. The canvas first paints with a fallback font, and the real one has
 * other measurements, so without a repaint a text jumps at the next change.
 */
export function watchFonts(onFontsChanged: () => void): () => void {
  if (typeof document === 'undefined' || !('fonts' in document)) return () => {};
  let isStopped = false;
  const onLoadingDone = (): void => {
    if (!isStopped) onFontsChanged();
  };
  document.fonts.addEventListener('loadingdone', onLoadingDone);
  // Also catch fonts already pending when we mount.
  void document.fonts.ready.then(onLoadingDone);
  return () => {
    isStopped = true;
    document.fonts.removeEventListener('loadingdone', onLoadingDone);
  };
}
