import {
  type CropState,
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

/** Share of the crop left free around it when it can grow, so there is somewhere to drag to. */
const ROOM_SHARE = 0.18;

/** The part of the image to fit to the stage for a crop. */
export function focusFor({ rect, room }: CropState): Rect {
  if (!room) return rect;
  const margin = Math.max(rect.width, rect.height) * ROOM_SHARE;
  return {
    x: rect.x - margin,
    y: rect.y - margin,
    width: rect.width + 2 * margin,
    height: rect.height + 2 * margin,
  };
}

/** Whether two views look the same on the stage. */
export function isSameView(a: Rect, b: Rect, scale: number): boolean {
  const off = Math.max(
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.width - b.width),
    Math.abs(a.height - b.height),
  );
  return off * scale < 2;
}

export function mixRects(a: Rect, b: Rect, t: number): Rect {
  const mix = (from: number, to: number): number => from + (to - from) * t;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    width: mix(a.width, b.width),
    height: mix(a.height, b.height),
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
  { rect, round }: CropState,
  viewport: Viewport,
  flip: FlipState,
  rotate: RotateState,
  fill: string | null,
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
    const kept = rectImageToDisplay(rect, viewport);
    if (fill) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = fill;
      ctx.fillRect(kept.x, kept.y, kept.width, kept.height);
      ctx.globalCompositeOperation = 'source-over';
      if (round) {
        ctx.beginPath();
        ctx.rect(kept.x, kept.y, kept.width, kept.height);
        addEllipse(ctx, kept);
        ctx.fill('evenodd');
      }
    }
    paintLater(ctx, later, viewport);
    // Only over what is drawn: a tilted picture reaches past its own bounds.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle =
      getComputedStyle(canvas).getPropertyValue('--iris-crop-shade').trim() || DEFAULT_SHADE;
    ctx.beginPath();
    ctx.rect(0, 0, stage.width, stage.height);
    // A fill colour already hides the corners of a round crop.
    if (round && !fill) addEllipse(ctx, kept);
    else ctx.rect(kept.x, kept.y, kept.width, kept.height);
    ctx.fill('evenodd');
    ctx.globalCompositeOperation = 'source-over';
  });
}

function addEllipse(ctx: CanvasRenderingContext2D, { x, y, width, height }: Rect): void {
  ctx.moveTo(x + width, y + height / 2);
  ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
}
