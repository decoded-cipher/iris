/** The wheel and pinches on Crop: the frame stays still and the picture changes size inside it. */

import {
  type CropState,
  cropBounds,
  openCrop,
  type PictureMover,
  pointDisplayToImage,
  rectsEqual,
  type Store,
  translateClampedRect,
  type Viewport,
  zoomCrop,
} from 'iris-editor-core';

/** A pause this long ends one undo step, and one push of the wheel or the fingers. */
const PAUSE_MS = 250;
/** How far out a new push has to go before a crop at its largest opens to the whole picture. */
const OPEN_AT = 0.9;

export interface CropMoverOptions {
  readonly store: Store<CropState>;
  /** Two fingers move the crop instead of the picture under it. */
  readonly movesFrame?: boolean;
  getViewport(): Viewport | undefined;
  /** Put a changed crop in the store and on the stage. */
  change(crop: CropState): void;
  commit(): void;
}

export interface CropMover extends PictureMover {
  destroy(): void;
}

export function createCropMover({
  store,
  movesFrame,
  getViewport,
  change,
  commit,
}: CropMoverOptions): CropMover {
  let pause: ReturnType<typeof setTimeout> | undefined;
  /** Zoomed out at the limit by this push. `null` for a push that began inside it: it stops there. */
  let pushed: number | null = null;
  let lastZoom = Number.NEGATIVE_INFINITY;

  function moveTo(crop: CropState): void {
    if (rectsEqual(crop.rect, store.get().rect)) return;
    change(crop);
    clearTimeout(pause);
    pause = setTimeout(commit, PAUSE_MS);
  }

  return {
    zoomAt(factor, anchor) {
      const viewport = getViewport();
      if (!viewport) return;
      const now = performance.now();
      if (now - lastZoom > PAUSE_MS) pushed = 1;
      lastZoom = now;
      const crop = store.get();
      const next = zoomCrop(crop, factor, pointDisplayToImage(anchor, viewport));
      if (next !== crop) {
        pushed = null;
        moveTo(next);
      } else if (pushed !== null) {
        pushed *= factor;
        if (pushed < OPEN_AT) moveTo(openCrop(crop));
      }
    },
    panBy(dx, dy) {
      const viewport = getViewport();
      if (!viewport) return;
      const crop = store.get();
      // When the picture follows the fingers, the crop moves the other way.
      const way = (movesFrame ? 1 : -1) / viewport.scale;
      const [x, y] = [dx * way, dy * way];
      moveTo({ ...crop, rect: translateClampedRect(crop.rect, x, y, cropBounds(crop)) });
    },
    // The editor itself records what changed when a tool closes.
    destroy: () => clearTimeout(pause),
  };
}
