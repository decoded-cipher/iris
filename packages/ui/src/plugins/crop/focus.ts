/** The part of the picture that Crop fits to the stage, and how it slides to another one. */

import type { CropState, Rect, Store } from 'iris-editor-core';
import type { Choices } from '../../choices.js';
import { reducedMotion } from '../../dom/reveal.js';
import { focusFor, isSameView, mixRects, wholeView } from './view.js';

const MOVE_MS = 260;
/** Leaves time to go on with another handle. */
const SETTLE_MS = 400;

export interface CropFocus {
  readonly now: Rect;
  readonly isSliding: boolean;
  /** Whether to offer the way back to the crop. */
  readonly isAway: boolean;
  /** The part to show for a crop. */
  placeFor(crop: CropState): Rect;
  /** Show this part at once. The caller paints. */
  set(rect: Rect): void;
  slideTo(rect: Rect): void;
  /** Go back to the crop in a moment, if the page wants that after each drag. */
  settle(): void;
  /** Hold still, as a drag goes by the view it started with. */
  hold(): void;
}

export function createCropFocus(options: {
  readonly element: HTMLElement;
  readonly store: Store<CropState>;
  readonly choices: Choices['crop'];
  /** Display pixels per image pixel. */
  getScale(): number;
  paint(): void;
}): CropFocus {
  const { element, store, choices, getScale, paint } = options;
  const movesFrame = choices.drag === 'frame';
  const placeFor = movesFrame ? wholeView : focusFor;
  let now = placeFor(store.get());
  let slide = 0;
  let isSliding = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const isAway = (): boolean => !isSameView(now, placeFor(store.get()), getScale());

  function stop(): void {
    slide++;
    isSliding = false;
  }

  function slideTo(to: Rect): void {
    stop();
    if (reducedMotion(element)) {
      now = to;
      paint();
      return;
    }
    const from = now;
    const mine = slide;
    const startedAt = performance.now();
    isSliding = true;
    const step = (time: number): void => {
      if (mine !== slide) return;
      const t = Math.min(1, Math.max(0, (time - startedAt) / MOVE_MS));
      now = t === 1 ? to : mixRects(from, to, 1 - (1 - t) ** 3);
      isSliding = t < 1;
      paint();
      if (isSliding) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  return {
    get now() {
      return now;
    },
    get isSliding() {
      return isSliding;
    },
    get isAway() {
      return !movesFrame && !choices.autoCenter && !isSliding && isAway();
    },
    placeFor,
    set(rect) {
      if (rect === now) return;
      stop();
      now = rect;
    },
    slideTo,
    settle() {
      if (!movesFrame && !choices.autoCenter) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (isAway()) slideTo(placeFor(store.get()));
      }, SETTLE_MS);
    },
    hold() {
      clearTimeout(timer);
      stop();
    },
  };
}
