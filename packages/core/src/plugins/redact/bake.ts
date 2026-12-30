import {
  colorsOf,
  contextColors,
  createBakeCanvas,
  getBakeContext2D,
} from '../../canvas/bake-canvas.js';
import type { Point, Rect, Size } from '../../geometry/rect.js';
import { centerOf, rotatedCorners } from '../annotate/rotate.js';
import type { SourceImage } from '../utility.js';
import { normaliseRegionExtent, type RedactMode, type RedactRegion } from './state.js';

export interface RedactBakeInput {
  readonly regions: ReadonlyArray<RedactRegion>;
}

/** Paint every redaction region onto a copy of `source` in creation order. */
export async function bakeRedact(
  state: RedactBakeInput,
  source: SourceImage,
): Promise<SourceImage> {
  if (state.regions.length === 0) return source;

  const bake = createBakeCanvas(source.width, source.height, source);
  const ctx = getBakeContext2D(bake);

  ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);

  // Pixelate/blur read from the post-source canvas, so overlapping
  // earlier regions are redacted again — "redact wins".
  for (const region of state.regions) paintRegion(ctx, bake.canvas, region, source);

  return { ...source, bitmap: bake.canvas };
}

/**
 * Paint a single redaction region. `canvas` is the one behind `ctx`, holding the
 * image at `scale`. The grid comes from image pixels, so a scaled-down preview
 * hides exactly as much as the saved picture.
 */
export function paintRegion(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  region: RedactRegion,
  image: Size,
  scale = 1,
): void {
  const area = redactedArea(region, image);
  if (!area) return;
  const x = area.x * scale;
  const y = area.y * scale;
  const w = area.width * scale;
  const h = area.height * scale;
  const grid = redactionGrid(region.mode, area);
  // What is hidden keeps the colours of the picture around it.
  const colors = colorsOf(contextColors(ctx));
  const small = grid && averaged(canvas, { x, y, width: w, height: h }, grid, colors);
  const turned =
    small && region.rotation ? averagedTurned(canvas, small, region, scale, colors) : null;

  const corners = redactedCorners(region, area).map((at) => ({ x: at.x * scale, y: at.y * scale }));
  replaceInside(ctx, corners, () => {
    if (turned) {
      ctx.imageSmoothingEnabled = region.mode === 'blur';
      ctx.imageSmoothingQuality = 'high';
      const { width, height } = turned.box;
      ctx.translate(turned.center.x, turned.center.y);
      ctx.rotate(turned.angle);
      ctx.drawImage(turned.small, -width / 2, -height / 2, width, height);
    } else if (small && grid) {
      ctx.imageSmoothingEnabled = region.mode === 'blur';
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(small, 0, 0, grid.width, grid.height, x, y, w, h);
    } else {
      ctx.fillStyle = region.color;
      ctx.fillRect(x, y, w, h);
    }
  });
}

type RegionBox = Rect & { readonly rotation?: number };

/**
 * The upright box around the part of a region inside the image, grown to whole pixels
 * so no edge is left half covered.
 */
export function redactedArea(region: RegionBox, image: Size): Rect | null {
  const corners = turnedCorners(region);
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  const left = Math.max(0, Math.floor(Math.min(...xs)));
  const top = Math.max(0, Math.floor(Math.min(...ys)));
  const right = Math.min(image.width, Math.ceil(Math.max(...xs)));
  const bottom = Math.min(image.height, Math.ceil(Math.max(...ys)));
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The corners of what is hidden: `area`, or the turned box inside it. */
export function redactedCorners(region: RegionBox, area: Rect): readonly Point[] {
  return region.rotation ? turnedCorners(region) : rotatedCorners(area, 0);
}

/** A turned box is a pixel larger all round, because its slanted edges are drawn half covered. */
function turnedCorners(region: RegionBox): readonly Point[] {
  const { x, y, width, height } = normaliseRegionExtent(region);
  if (!region.rotation) return rotatedCorners({ x, y, width, height }, 0);
  const grown = { x: x - 1, y: y - 1, width: width + 2, height: height + 2 };
  return rotatedCorners(grown, region.rotation);
}

/** Remove what is inside `corners`, then paint there: nothing shows through see-through paint. */
export function replaceInside(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  corners: readonly Point[],
  paint: () => void,
): void {
  ctx.save();
  ctx.beginPath();
  for (const { x, y } of corners) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = '#000';
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill();
  ctx.clip();
  // Adds up to exactly one picture along the edge, where both are half there.
  ctx.globalCompositeOperation = 'lighter';
  paint();
  ctx.restore();
}

/** The smallest side of one colour, in image pixels. Without it a tiny area is saved as it was. */
const MIN_CELL = 16;

/**
 * How few colours an area is averaged down to. Relative to the area, not only a
 * fixed pixel size: a fixed blur leaves text readable on a large photo.
 */
export function redactionGrid(mode: RedactMode, area: Size): Size | null {
  if (mode === 'solid') return null;
  const longer = Math.max(area.width, area.height);
  const shorter = Math.min(area.width, area.height);
  const relative =
    mode === 'blur'
      ? Math.max(longer / 16, shorter / 4)
      : longer / Math.max(4, Math.round(8 * Math.min(1, longer / 240)));
  const cell = Math.max(MIN_CELL, relative);
  return {
    width: Math.max(1, Math.round(area.width / cell)),
    height: Math.max(1, Math.round(area.height / cell)),
  };
}

/** The same for a turned region, with blocks that lie along its sides. */
function averagedTurned(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  upright: HTMLCanvasElement | OffscreenCanvas,
  region: RedactRegion,
  scale: number,
  colors: CanvasRenderingContext2DSettings,
): {
  small: HTMLCanvasElement | OffscreenCanvas;
  box: Size;
  center: Point;
  angle: number;
} | null {
  const extent = normaliseRegionExtent(region);
  const middle = centerOf(extent);
  const center = { x: middle.x * scale, y: middle.y * scale };
  const angle = ((region.rotation ?? 0) * Math.PI) / 180;
  // The outline is a pixel larger than the region all round.
  const box = { width: (extent.width + 4) * scale, height: (extent.height + 4) * scale };
  const width = Math.max(1, Math.ceil(box.width));
  const height = Math.max(1, Math.ceil(box.height));
  const grid = redactionGrid(region.mode, { width: extent.width, height: extent.height });
  const level = createSmallCanvas(width, height, colors);
  if (!grid || !level) return null;
  const { ctx } = level;
  // Under the picture, for the corners that hang over its edge.
  ctx.drawImage(upright, 0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-angle);
  ctx.translate(-center.x, -center.y);
  ctx.drawImage(canvas, 0, 0);
  const small = averaged(level.canvas, { x: 0, y: 0, width, height }, grid, colors);
  return small && { small, box, center, angle };
}

/** Halve until the grid is reached: browsers pick single pixels when shrinking a lot at once. */
function averaged(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  from: Rect,
  grid: Size,
  colors: CanvasRenderingContext2DSettings,
): HTMLCanvasElement | OffscreenCanvas | null {
  let step = 1;
  while (grid.width * step * 2 < from.width || grid.height * step * 2 < from.height) step *= 2;
  let source = canvas;
  let rect = from;
  for (; step >= 1; step /= 2) {
    const width = grid.width * step;
    const height = grid.height * step;
    const next = createSmallCanvas(width, height, colors);
    if (!next) return null;
    next.ctx.imageSmoothingEnabled = true;
    next.ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
    source = next.canvas;
    rect = { x: 0, y: 0, width, height };
  }
  return source;
}

interface SmallCanvas {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}

/** Small intermediate canvas; prefers OffscreenCanvas, falls back to detached `<canvas>`. */
function createSmallCanvas(
  width: number,
  height: number,
  colors: CanvasRenderingContext2DSettings,
): SmallCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const offscreen = new OffscreenCanvas(width, height);
      const ctx = offscreen.getContext('2d', colors) as OffscreenCanvasRenderingContext2D | null;
      if (ctx) return { canvas: offscreen, ctx };
    } catch {
      // Some engines throw on zero-size construction.
    }
  }
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', colors);
  if (!ctx) return null;
  return { canvas, ctx };
}
