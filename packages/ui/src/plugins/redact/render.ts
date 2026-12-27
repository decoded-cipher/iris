/** Drawing for the redact screen: the redacted picture, the region outlines and the live drag. */

import {
  type LaterEdits,
  paintRedactRegion,
  type Rect,
  type RedactRegion,
  redactedArea,
  type SourceImage,
  type Viewport,
} from 'inovus-iris-core';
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

function displayRectOf(region: RedactRegion, source: SourceImage, viewport: Viewport): Rect | null {
  const area = redactedArea(region, source);
  if (!area) return null;
  return {
    x: viewport.displayRect.x + area.x * viewport.scale,
    y: viewport.displayRect.y + area.y * viewport.scale,
    width: area.width * viewport.scale,
    height: area.height * viewport.scale,
  };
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
    const rect = displayRectOf(region, source, viewport);
    if (!area || !rect) continue;
    // Clear first: a see-through redaction must not show the picture under it.
    ctx.clearRect(rect.x, rect.y, rect.width, rect.height);
    ctx.drawImage(
      copy,
      area.x * scale,
      area.y * scale,
      area.width * scale,
      area.height * scale,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
    );
  }
}

/** A thin outline around every region, stronger on the selected one. */
export function paintRedactOutlinesLayer(
  canvas: HTMLCanvasElement,
  regions: ReadonlyArray<RedactRegion>,
  selectedId: string | null,
  stageWidth: number,
  stageHeight: number,
  viewport: Viewport,
): void {
  const ctx = prepareCanvas(canvas, stageWidth, stageHeight);
  if (!ctx) return;
  ctx.setLineDash([4, 3]);
  for (const region of regions) {
    const x = viewport.displayRect.x + region.x * viewport.scale;
    const y = viewport.displayRect.y + region.y * viewport.scale;
    const w = region.width * viewport.scale;
    const h = region.height * viewport.scale;
    const selected = region.id === selectedId;
    ctx.strokeStyle = selected ? 'rgba(99, 102, 241, 0.9)' : 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = selected ? 1.5 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
  }
}

/**
 * Draw a marquee for the in-progress drag. We don't bake pixelate /
 * blur here — pixelate at the live drag's pixel grid is jittery and
 * doesn't help the user understand the result. Instead we paint a
 * translucent fill in the mode's signature colour:
 *
 *  - `solid` → user-chosen colour at 70% alpha
 *  - `pixelate` → neutral grey at 60% alpha + a "pixelate" texture
 *    (a small grid of squares) so the user knows what they're getting
 *  - `blur` → low-alpha blue-grey, signalling "softening" without
 *    actually blurring (we'd have to repeatedly re-read the canvas;
 *    the export bake handles the real blur).
 */
export function paintRedactLiveLayer(
  canvas: HTMLCanvasElement,
  marquee: {
    x: number;
    y: number;
    width: number;
    height: number;
    mode: RedactRegion['mode'];
    color: string;
  } | null,
  stageWidth: number,
  stageHeight: number,
  viewport: Viewport,
): void {
  const ctx = prepareCanvas(canvas, stageWidth, stageHeight);
  if (!ctx) return;
  if (!marquee) return;

  const dx = viewport.displayRect.x + marquee.x * viewport.scale;
  const dy = viewport.displayRect.y + marquee.y * viewport.scale;
  let dw = marquee.width * viewport.scale;
  let dh = marquee.height * viewport.scale;
  let drawX = dx;
  let drawY = dy;
  if (dw < 0) {
    drawX = dx + dw;
    dw = -dw;
  }
  if (dh < 0) {
    drawY = dy + dh;
    dh = -dh;
  }
  ctx.save();
  ctx.fillStyle = marqueeFillFor(marquee.mode, marquee.color);
  ctx.fillRect(drawX, drawY, dw, dh);
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.95)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(drawX + 0.75, drawY + 0.75, Math.max(0, dw - 1.5), Math.max(0, dh - 1.5));
  ctx.restore();
}

function marqueeFillFor(mode: RedactRegion['mode'], color: string): string {
  switch (mode) {
    case 'solid':
      return hexWithAlpha(color, 0.7);
    case 'pixelate':
      return 'rgba(120, 120, 120, 0.6)';
    case 'blur':
      return 'rgba(180, 200, 220, 0.45)';
  }
}

/**
 * Build an `rgba(...)` string from a `#rrggbb` hex and an alpha. Falls
 * back to the input string if the hex doesn't parse (e.g. a CSS
 * keyword) so the live preview still draws something.
 */
function hexWithAlpha(hex: string, alpha: number): string {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!match) return hex;
  const value = match[1];
  if (!value) return hex;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
