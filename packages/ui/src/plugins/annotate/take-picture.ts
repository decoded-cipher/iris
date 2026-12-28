/** Puts a picture file that was dropped or pasted on the picture, as a sticker. */

import {
  type AnnotateState,
  addShape,
  createCenteredSticker,
  mintShapeId,
  type Point,
  type Store,
  type UtilityHandle,
} from 'iris-editor-core';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import { STICKER_TEXT } from '../sticker/text.js';
import { stickerFromFile, uploadProblem } from '../sticker/upload.js';

export function buildPictureTaker(options: {
  readonly kit: Kit;
  readonly store: Store<AnnotateState>;
  toImageSpace(point: { clientX: number; clientY: number }): Point;
  /** Before it is added. */
  onAdd?(): void;
  commit(): void;
  announce(message: string): void;
}): NonNullable<UtilityHandle['takePicture']> {
  const { kit, store } = options;
  const words = kit.text(STICKER_TEXT);
  return async (file, at) => {
    // Now, as the picture can be moved while the file is read.
    const middle = at && options.toImageSpace(at);
    const asset = await stickerFromFile(file, words.unnamed).catch((error: unknown) => {
      throw new Error(words[uploadProblem(error)]);
    });
    options.onAdd?.();
    store.update((current) => {
      const { imageSize } = current;
      const { id, nextShapeNumber } = mintShapeId(current);
      const sticker = createCenteredSticker(asset, { imageSize, id });
      const placed = middle && {
        x: Math.round(within(middle.x, imageSize.width) - sticker.width / 2),
        y: Math.round(within(middle.y, imageSize.height) - sticker.height / 2),
      };
      return { ...addShape(current, { ...sticker, ...placed }), nextShapeNumber };
    });
    options.commit();
    const name = fillIn(words.placedSticker, { name: asset.label });
    options.announce(fillIn(at ? words.dropped : kit.text(SELECTION_TEXT).placed, { name }));
  };
}

const within = (value: number, size: number): number => Math.min(Math.max(value, 0), size);
