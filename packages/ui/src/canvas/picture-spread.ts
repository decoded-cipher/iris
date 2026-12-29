/** Lets a zoomed picture run on under the controls, fainter there than on the stage. */

import {
  type Insets,
  NO_INSETS,
  type Rect,
  type Size,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { layoutSize } from '../dom/layout-box.js';
import { type CanvasArea, paintPreview, spaceAround, stageViewport } from './preview-canvas.js';

/** Pixels past the stage at which the rest of the picture is at its faintest. */
const FAINTEST_AT = 50;

/** The canvases to paint, and where the picture is on them. */
export interface StageView extends CanvasArea {
  readonly viewport: Viewport;
  /** The picture with the margins around it. */
  readonly whole: Rect;
}

export interface PictureSpread {
  /** For a picture as it is zoomed now. Undefined until the stage has a size. */
  measure(image: Size, margins?: Insets): StageView | undefined;
  remove(): void;
}

/** Puts the canvases, the lowest one first, behind the whole editor. */
export function spreadPicture(
  stageHost: HTMLElement,
  container: HTMLElement,
  canvases: readonly HTMLCanvasElement[],
  controller: ViewportController | undefined,
): PictureSpread {
  const shade = document.createElement('div');
  shade.className = 'iris-stage-shade';
  for (const canvas of canvases) canvas.classList.add('iris-stage-wide');
  const layers = [...canvases, shade];
  stageHost.prepend(...layers);

  return {
    measure(image, margins = NO_INSETS) {
      const { width, height } = layoutSize(container);
      if (width <= 0 || height <= 0) return undefined;
      const stage = { width, height };
      const viewport = stageViewport(stage, image, controller, margins);
      const whole = withMargins(viewport, margins);
      const past = pastEdge(stage, whole);
      shade.style.opacity = String(Math.min(1, past / FAINTEST_AT));
      // Most of the time the picture fits, and the canvases can be small.
      return { stage, around: past > 0 ? spaceAround(stageHost) : NO_INSETS, viewport, whole };
    },
    remove() {
      for (const layer of layers) layer.remove();
    },
  };
}

/** Paint a layer of a spread picture. Past the stage, only what is on the picture shows. */
export function paintSpread(
  canvas: HTMLCanvasElement,
  view: StageView,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  const { stage, around, whole } = view;
  paintPreview(canvas, view, (ctx) => {
    if (around === NO_INSETS) {
      draw(ctx);
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, stage.width, stage.height);
    ctx.rect(whole.x, whole.y, whole.width, whole.height);
    ctx.clip();
    draw(ctx);
    ctx.restore();
  });
}

function withMargins({ displayRect, scale }: Viewport, margins: Insets): Rect {
  return {
    x: displayRect.x - margins.left * scale,
    y: displayRect.y - margins.top * scale,
    width: displayRect.width + (margins.left + margins.right) * scale,
    height: displayRect.height + (margins.top + margins.bottom) * scale,
  };
}

/** How far the picture reaches past the side it passes the most. */
function pastEdge(stage: Size, { x, y, width, height }: Rect): number {
  return Math.max(0, -x, -y, x + width - stage.width, y + height - stage.height);
}
