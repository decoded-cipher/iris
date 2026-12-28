/**
 * Loads the text-annotation web fonts from fonts.bunny.net, a
 * GDPR-friendly service. Injection is idempotent: if the link is already
 * present (we ran before), it's a no-op.
 *
 * The bake awaits `document.fonts.load` (with a timeout) before painting, so a
 * slow load never produces a wrong baked image — it just falls back to the
 * generic family if the face isn't ready in time.
 */

import { TEXT_FONTS } from 'iris-editor-core';

const LINK_ID = 'iris-annotate-fonts';

/** Build the combined Bunny CSS URL requesting regular+bold, roman+italic per family. */
function buildBunnyUrl(): string {
  const families = TEXT_FONTS.flatMap((f) => (f.bunnyName ? [f.bunnyName] : []));
  // Request 400/700 with italics so bold + italic render as real faces, not
  // synthesized obliques.
  const familyParam = families.map((name) => `${name}:400,400i,700,700i`).join('|');
  return `https://fonts.bunny.net/css?family=${familyParam}&display=swap`;
}

/** Ask for the fonts, once for the whole page. */
export function requestAnnotateFonts(): void {
  if (typeof document === 'undefined' || document.getElementById(LINK_ID)) return;
  const link = document.createElement('link');
  link.id = LINK_ID;
  link.rel = 'stylesheet';
  link.href = buildBunnyUrl();
  document.head.appendChild(link);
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
