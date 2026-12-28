/**
 * Render helpers for the annotation plugin's three canvas layers.
 *
 *  - `paintImageLayer`: paints the source onto the
 *    bottom canvas. Called once on mount and on stage resize.
 *  - `paintShapesLayer`: paints every committed shape onto the middle
 *    canvas. Called when the shape list, selection, or viewport
 *    changes.
 *  - `paintLiveLayer`: paints whatever the in-progress gesture wants
 *    on top — a draft shape during a drag, a marquee, etc. Called
 *    per frame during a gesture.
 *
 * Shapes are rendered through `paintShape` from the core `bake.ts`
 * module so the live preview is byte-equal to the bake output (per
 * shape).
 */

import {
  type LaterEdits,
  paintShape,
  type Rect,
  type Shape,
  type SourceImage,
} from 'iris-editor-core';
import { paintSpread, type StageView } from '../../canvas/picture-spread.js';
import { paintLater } from '../../canvas/preview-canvas.js';

export function paintImageLayer(
  canvas: HTMLCanvasElement,
  source: SourceImage,
  view: StageView,
): void {
  const { x, y, width, height } = view.viewport.displayRect;
  paintSpread(canvas, view, (ctx) => ctx.drawImage(source.bitmap, x, y, width, height));
}

/** Paint a list of shapes, which are in image space, and what later tools put over them. */
export function paintShapesLayer(
  canvas: HTMLCanvasElement,
  source: SourceImage,
  shapes: ReadonlyArray<Shape>,
  view: StageView,
  later?: LaterEdits,
): void {
  paintSpread(canvas, view, (ctx) => {
    if (shapes.length > 0) {
      ctx.save();
      toImageSpace(ctx, view);
      if (shapes.some(({ kind }) => kind === 'highlight')) {
        // Highlights blend with what is under them on the same canvas.
        ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
      }
      for (const shape of shapes) paintShape(ctx, shape);
      ctx.restore();
    }
    paintLater(ctx, later, view.viewport);
  });
}

/** Paint a single in-progress shape on the live canvas; `null` clears it when a gesture ends. */
export function paintLiveLayer(
  canvas: HTMLCanvasElement,
  shape: Shape | null,
  view: StageView,
): void {
  paintSpread(canvas, view, (ctx) => {
    canvas.style.mixBlendMode = shape?.kind === 'highlight' ? 'multiply' : '';
    if (shape === null) return;
    toImageSpace(ctx, view);
    paintShape(ctx, shape);
  });
}

function toImageSpace(ctx: CanvasRenderingContext2D, { viewport }: StageView): void {
  ctx.translate(viewport.displayRect.x, viewport.displayRect.y);
  ctx.scale(viewport.scale, viewport.scale);
}

/**
 * Paint a selection-marquee rectangle (image-space) on the live
 * canvas. Distinct from `paintLiveLayer` because the marquee uses
 * dashed strokes + a faint fill — visual conventions for "I am
 * marquee-selecting" — that don't belong to any committed shape.
 */
export function paintMarqueeLayer(
  canvas: HTMLCanvasElement,
  marquee: Rect | null,
  view: StageView,
): void {
  paintSpread(canvas, view, (ctx) => {
    if (!marquee) return;
    // In display pixels, so the dashes look the same on any photo.
    const { displayRect, scale } = view.viewport;
    const width = Math.abs(marquee.width) * scale;
    const height = Math.abs(marquee.height) * scale;
    // A drag to the left or up has a negative size.
    const x = displayRect.x + (marquee.x + Math.min(0, marquee.width)) * scale;
    const y = displayRect.y + (marquee.y + Math.min(0, marquee.height)) * scale;
    // The blue of the handles.
    ctx.fillStyle = 'rgba(15, 147, 232, 0.16)';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = 'rgb(15, 147, 232)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  });
}
