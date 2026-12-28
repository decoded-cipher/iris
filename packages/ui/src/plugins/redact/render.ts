/** Paints the picture of the Redact screen, with its areas hidden. */

import {
  type LaterEdits,
  type Point,
  paintRedactRegion,
  type RedactRegion,
  redactedArea,
  redactedCorners,
  replaceInside,
  type SourceImage,
  type Viewport,
} from 'iris-editor-core';
import { paintLater } from '../../canvas/preview-canvas.js';

/**
 * Resize the canvas's backing store to stage CSS pixels × DPR and
 * return its 2D context already scaled into CSS-pixel space. Returns
 * `null` if the context is unavailable (jsdom path).
 */
function prepareCanvas(
  canvas: HTMLCanvasElement,
  stageWidth: number,
  stageHeight: number,
): CanvasRenderingContext2D | null {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const targetW = Math.max(1, Math.round(stageWidth * dpr));
  const targetH = Math.max(1, Math.round(stageHeight * dpr));
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  canvas.style.width = `${stageWidth}px`;
  canvas.style.height = `${stageHeight}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, stageWidth, stageHeight);
  return ctx;
}

/** The picture as it will be saved: redacted, then with whatever later tools add. */
export function paintRedactImageLayer(
  canvas: HTMLCanvasElement,
  source: SourceImage,
  regions: ReadonlyArray<RedactRegion>,
  stageWidth: number,
  stageHeight: number,
  viewport: Viewport,
  later?: LaterEdits,
): void {
  const ctx = prepareCanvas(canvas, stageWidth, stageHeight);
  if (!ctx) return;
  const { x, y, width, height } = viewport.displayRect;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source.bitmap, x, y, width, height);
  paintRegions(ctx, source, regions, viewport);
  paintLater(ctx, later, viewport);
}

/** Longest side of the working copy; zooming in must not grow it. */
const PREVIEW_MAX_SIDE = 2048;

/**
 * The regions are applied in order to a scaled copy of the image, as in the saved
 * picture, and only the redacted parts of that copy are shown.
 */
function paintRegions(
  ctx: CanvasRenderingContext2D,
  source: SourceImage,
  regions: ReadonlyArray<RedactRegion>,
  viewport: Viewport,
): void {
  if (regions.length === 0) return;
  const scale = Math.min(
    1,
    viewport.scale * Math.max(1, window.devicePixelRatio || 1),
    PREVIEW_MAX_SIDE / Math.max(source.width, source.height),
  );
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, Math.round(source.width * scale));
  copy.height = Math.max(1, Math.round(source.height * scale));
  const copyCtx = copy.getContext('2d');
  if (!copyCtx) return;
  copyCtx.imageSmoothingEnabled = true;
  copyCtx.imageSmoothingQuality = 'high';
  copyCtx.drawImage(source.bitmap, 0, 0, copy.width, copy.height);
  for (const region of regions) paintRedactRegion(copyCtx, copy, region, source, scale);

  for (const region of regions) {
    const area = redactedArea(region, source);
    if (!area) continue;
    const { x, y } = viewport.displayRect;
    const toStage = (at: Point): Point => ({
      x: x + at.x * viewport.scale,
      y: y + at.y * viewport.scale,
    });
    const at = toStage(area);
    replaceInside(ctx, redactedCorners(region, area).map(toStage), () =>
      ctx.drawImage(
        copy,
        area.x * scale,
        area.y * scale,
        area.width * scale,
        area.height * scale,
        at.x,
        at.y,
        area.width * viewport.scale,
        area.height * viewport.scale,
      ),
    );
  }
}
