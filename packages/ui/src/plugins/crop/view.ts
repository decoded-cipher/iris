import {
  computeViewport,
  effectiveAngleDeg,
  type FlipState,
  type Rect,
  type RotateState,
  type Size,
  type SourceImage,
  type Viewport,
  type ViewportController,
} from '@magicpages/kalotyp-core';
import { paintPreview, STAGE_PADDING_PX } from '../../canvas/preview-canvas.js';

/** Viewport that fits `focus`, a part of the image, to the stage; the rest runs past the edges. */
export function focusedViewport(
  stage: Size,
  focus: Rect,
  imageSize: Size,
  controller?: ViewportController,
): Viewport {
  const dims = { width: stage.width, height: stage.height, padding: STAGE_PADDING_PX };
  const fitted = controller
    ? controller.computeViewport(dims, focus)
    : computeViewport(dims, focus);
  const { scale, displayRect } = fitted;
  return {
    scale,
    displayRect: {
      x: displayRect.x - focus.x * scale,
      y: displayRect.y - focus.y * scale,
      width: imageSize.width * scale,
      height: imageSize.height * scale,
    },
  };
}

/** Draw the flipped, rotated image under the crop. Nothing is baked, so dragging stays cheap. */
export function paintTransformed(
  canvas: HTMLCanvasElement,
  stage: Size,
  source: SourceImage,
  viewport: Viewport,
  flip: FlipState,
  rotate: RotateState,
): void {
  const { displayRect, scale } = viewport;
  paintPreview(canvas, stage.width, stage.height, (ctx) => {
    ctx.translate(displayRect.x + displayRect.width / 2, displayRect.y + displayRect.height / 2);
    ctx.rotate((effectiveAngleDeg(rotate) * Math.PI) / 180);
    ctx.scale(flip.horizontal ? -scale : scale, flip.vertical ? -scale : scale);
    ctx.drawImage(source.bitmap, -source.width / 2, -source.height / 2);
  });
}
