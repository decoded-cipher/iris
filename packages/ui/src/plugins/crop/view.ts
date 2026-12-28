import {
  type CropState,
  computeViewport,
  effectiveAngleDeg,
  type FlipState,
  type Insets,
  type LaterEdits,
  type Rect,
  type RotateState,
  rectImageToDisplay,
  type Size,
  type SourceImage,
  type Viewport,
} from 'iris-editor-core';
import {
  fadeOutside,
  paintLater,
  paintPreview,
  stagePadding,
} from '../../canvas/preview-canvas.js';

/** Viewport that fits `focus`, a part of the image, to the stage; the rest runs past the edges. */
export function focusedViewport(
  stage: Size,
  focus: Rect,
  imageSize: Size,
  maxFit = Number.POSITIVE_INFINITY,
): Viewport {
  const dims = { ...stage, padding: stagePadding(stage), maxFit };
  const { scale, displayRect } = computeViewport(dims, focus);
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
  return room ? withMargin(rect) : rect;
}

/** All of the image and of the crop. */
export function wholeView({ rect, room, imageSize }: CropState): Rect {
  const x = Math.min(0, rect.x);
  const y = Math.min(0, rect.y);
  const whole = {
    x,
    y,
    width: Math.max(imageSize.width, rect.x + rect.width) - x,
    height: Math.max(imageSize.height, rect.y + rect.height) - y,
  };
  return room ? withMargin(whole) : whole;
}

function withMargin({ x, y, width, height }: Rect): Rect {
  const margin = Math.max(width, height) * ROOM_SHARE;
  return {
    x: x - margin,
    y: y - margin,
    width: width + 2 * margin,
    height: height + 2 * margin,
  };
}

/** The view that has the crop `to` where `focus` has `from`, a crop of the same shape. */
export function followCrop(focus: Rect, from: Rect, to: Rect): Rect {
  const share = to.width / from.width;
  return {
    x: to.x + (focus.x - from.x) * share,
    y: to.y + (focus.y - from.y) * share,
    width: focus.width * share,
    height: focus.height * share,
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

/**
 * Draw the flipped, rotated image under the crop, faint outside it, there and in the space
 * `around` the stage. Nothing is baked, so dragging stays cheap.
 */
export function paintTransformed(
  canvas: HTMLCanvasElement,
  stage: Size,
  around: Insets,
  source: SourceImage,
  { rect, round }: CropState,
  viewport: Viewport,
  flip: FlipState,
  rotate: RotateState,
  fill: string | null,
  later?: LaterEdits,
): void {
  const { displayRect, scale } = viewport;
  const draw = (ctx: CanvasRenderingContext2D): void => {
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
    fadeOutside(ctx, stage, around, () => {
      // A fill colour already hides the corners of a round crop.
      if (round && !fill) addEllipse(ctx, kept);
      else ctx.rect(kept.x, kept.y, kept.width, kept.height);
    });
  };
  paintPreview(canvas, { stage, around }, draw);
}

function addEllipse(ctx: CanvasRenderingContext2D, { x, y, width, height }: Rect): void {
  ctx.moveTo(x + width, y + height / 2);
  ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
}
