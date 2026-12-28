import {
  effectiveAngleDeg,
  type FlipState,
  type LaterEdits,
  type Rect,
  type RotateState,
  rectImageToDisplay,
  type Size,
  type SourceImage,
  type Viewport,
  type ViewportController,
} from 'inovus-iris-core';
import { paintLater, paintPreview, stageViewport } from '../../canvas/preview-canvas.js';

/** Viewport that fits `focus`, a part of the image, to the stage; the rest runs past the edges. */
export function focusedViewport(
  stage: Size,
  focus: Rect,
  imageSize: Size,
  controller?: ViewportController,
): Viewport {
  const { scale, displayRect } = stageViewport(stage, focus, controller);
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

const DEFAULT_SHADE = 'rgba(0, 0, 0, 0.72)';

/**
 * Draw the flipped, rotated image under the crop, dimmed outside it. Nothing is baked, so
 * dragging stays cheap.
 */
export function paintTransformed(
  canvas: HTMLCanvasElement,
  stage: Size,
  source: SourceImage,
  crop: Rect,
  viewport: Viewport,
  flip: FlipState,
  rotate: RotateState,
  later?: LaterEdits,
): void {
  const { displayRect, scale } = viewport;
  paintPreview(canvas, stage.width, stage.height, (ctx) => {
    ctx.save();
    ctx.translate(displayRect.x + displayRect.width / 2, displayRect.y + displayRect.height / 2);
    ctx.rotate((effectiveAngleDeg(rotate) * Math.PI) / 180);
    ctx.scale(flip.horizontal ? -scale : scale, flip.vertical ? -scale : scale);
    const { width, height } = source;
    ctx.drawImage(source.bitmap, -width / 2, -height / 2, width, height);
    ctx.restore();
    const kept = rectImageToDisplay(crop, viewport);
    paintLater(ctx, later, viewport);
    // Only over what is drawn: a tilted picture reaches past its own bounds.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle =
      getComputedStyle(canvas).getPropertyValue('--iris-crop-shade').trim() || DEFAULT_SHADE;
    ctx.beginPath();
    ctx.rect(0, 0, stage.width, stage.height);
    ctx.rect(kept.x, kept.y, kept.width, kept.height);
    ctx.fill('evenodd');
    ctx.globalCompositeOperation = 'source-over';
  });
}
