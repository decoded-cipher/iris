/** Gets the picture and makes sure it can be edited. */

import {
  EditorError,
  MAX_PICTURE_PIXELS,
  MAX_PICTURE_SIDE,
  readSavedEdits,
  type SavedEdits,
  type Size,
  type SourceImage,
} from 'iris-editor-core';
import { type CustomPlugin, prepareTextFonts } from 'iris-editor-ui';
import { openCustomEdits } from './custom-tools.js';
import type { EditorDependencies } from './dependencies.js';
import type { EditorOptions, PictureSource } from './types.js';

export interface OpenedPicture {
  readonly source: SourceImage;
  /** The original file, for its name and its EXIF data. */
  readonly file: File;
  /** Made on this picture before. */
  readonly edits: SavedEdits | undefined;
}

export function openPicture(
  src: PictureSource,
  dependencies: Pick<EditorDependencies, 'sourceToFile' | 'loadImage'>,
  options: {
    readonly fetch: EditorOptions['fetch'];
    readonly signal: AbortSignal;
    /** From the page, so not checked yet. */
    readonly edits: unknown;
    readonly hasOwnFonts: boolean;
    readonly customTools: readonly CustomPlugin[];
    /** Gets what else is needed to show it, at the same time. */
    prepare(): unknown;
  },
): Promise<OpenedPicture> {
  // A page's own `fetch` may take no notice of the signal.
  return Promise.race([readAndPrepare(), whenAborted(options.signal)]);

  async function readAndPrepare(): Promise<OpenedPicture> {
    const [picture] = await Promise.all([read(), options.prepare()]);
    return picture;
  }

  async function read(): Promise<OpenedPicture> {
    const saved = options.edits == null ? undefined : readSavedEdits(options.edits);
    const edits = saved && (await openCustomEdits(saved, options.customTools));
    const file = await dependencies.sourceToFile(src, options);
    const { element, width, height, colorSpace } = await dependencies.loadImage(file);
    if (Math.max(width, height) > MAX_PICTURE_SIDE || width * height > MAX_PICTURE_PIXELS) {
      throw new EditorError('tooLarge', `${width} × ${height} pixels is too large to edit.`, {
        width,
        height,
      });
    }
    if (edits) {
      checkSize(edits, { width, height });
      await prepareTextFonts(edits.annotate ?? [], options.hasOwnFonts);
    }
    const mimeType = file.type || 'image/png';
    return { file, edits, source: { bitmap: element, width, height, mimeType, colorSpace } };
  }
}

function checkSize({ picture }: SavedEdits, { width, height }: Size): void {
  if (picture.width === width && picture.height === height) return;
  const saved = { savedWidth: picture.width, savedHeight: picture.height };
  throw new EditorError(
    'editsOtherSize',
    `The edits are for ${saved.savedWidth} × ${saved.savedHeight} pixels, not ${width} × ${height}.`,
    { ...saved, width, height },
  );
}

function whenAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}
