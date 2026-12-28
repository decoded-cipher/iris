/** Gets the picture and makes sure it can be edited. */

import { MAX_PICTURE_PIXELS, MAX_PICTURE_SIDE, type SourceImage } from 'iris-editor-core';
import type { EditorDependencies } from './dependencies.js';
import type { EditorOptions, PictureSource } from './types.js';

export interface OpenedPicture {
  readonly source: SourceImage;
  /** The original file, for its name and its EXIF data. */
  readonly file: File;
}

export function openPicture(
  src: PictureSource,
  dependencies: Pick<EditorDependencies, 'sourceToFile' | 'loadImage'>,
  options: { readonly fetch: EditorOptions['fetch']; readonly signal: AbortSignal },
): Promise<OpenedPicture> {
  // A page's own `fetch` may take no notice of the signal.
  return Promise.race([read(), whenAborted(options.signal)]);

  async function read(): Promise<OpenedPicture> {
    const file = await dependencies.sourceToFile(src, options);
    const { element, width, height } = await dependencies.loadImage(file);
    if (Math.max(width, height) > MAX_PICTURE_SIDE || width * height > MAX_PICTURE_PIXELS) {
      throw new Error(`It is too large to edit here (${width} × ${height} pixels).`);
    }
    return { file, source: { bitmap: element, width, height, mimeType: file.type || 'image/png' } };
  }
}

function whenAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}
