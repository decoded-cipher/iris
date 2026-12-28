import { createBakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import type { SourceImage } from '../utility.js';
import type { FillState } from './state.js';

export async function bakeFill(state: FillState, source: SourceImage): Promise<SourceImage> {
  if (state.color === null) return source;
  const { width, height } = source;
  const bake = createBakeCanvas(width, height);
  const ctx = getBakeContext2D(bake);
  ctx.drawImage(source.bitmap, 0, 0, width, height);
  paintFill(ctx, state, width, height);
  return { ...source, bitmap: bake.canvas };
}

/** Paint the colour behind a picture that is already on the canvas. */
export function paintFill(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  { color }: FillState,
  width: number,
  height: number,
): void {
  if (color === null) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Long enough that a small hole still shows in the shrunken copy. */
const PROBE_SIDE = 512;

/** Whether a fill colour would show anywhere. */
export function hasSeeThroughParts(source: SourceImage): boolean {
  if (source.mimeType === 'image/jpeg') return false;
  const scale = Math.min(1, PROBE_SIDE / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const ctx = getBakeContext2D(createBakeCanvas(width, height));
  ctx.drawImage(source.bitmap, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) {
    if ((data[i] ?? 255) < 255) return true;
  }
  return false;
}
