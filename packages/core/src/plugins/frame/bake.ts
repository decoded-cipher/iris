import { createBakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import type { SourceImage } from '../utility.js';
import { type FramePresetId, type FrameState, frameSettingsOf, isFrameNoOp } from './state.js';

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** 100% of a frame's size or offset, as a share of the picture's width and height together. */
const FULL = 0.05;
/** Where the lines of `plus` sit, in percent. Its offset only moves their ends. */
const PLUS_LINES = 25;
/** Space around a Polaroid, and below it, as a share of width and height together. */
const POLAROID = { side: 0.048, bottom: 0.096 };

/** Everything scales with the picture. Only Polaroid makes it larger. */
export async function bakeFrame(state: FrameState, source: SourceImage): Promise<SourceImage> {
  if (isFrameNoOp(state)) return source;
  const { left, top } = frameInsets(state.presetId, source.width, source.height);
  const { width, height } = frameOutputSize(state.presetId, source.width, source.height);
  const bake = createBakeCanvas(width, height);
  const ctx = getBakeContext2D(bake);
  ctx.translate(left, top);
  ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
  paintFrame(ctx, state, source.width, source.height);
  return { bitmap: bake.canvas, width, height, mimeType: source.mimeType };
}

/** Paint any frame over or around a picture already drawn at (0, 0). */
export function paintFrame(ctx: Context, state: FrameState, width: number, height: number): void {
  if (isFrameNoOp(state)) return;
  const settings = frameSettingsOf(state);
  const pixels = (percent: number): number => (percent / 100) * FULL * (width + height);
  const size = Math.max(1, pixels(settings.size));
  const offset = pixels(settings.offset);

  ctx.save();
  ctx.fillStyle = state.color;
  ctx.strokeStyle = state.color;
  ctx.lineWidth = size;
  ctx.beginPath();
  switch (state.presetId) {
    case 'solidSharp':
    case 'solidRound': {
      const corner = state.presetId === 'solidRound' ? size * 0.75 : 0;
      ctx.rect(0, 0, width, height);
      addBox(ctx, size, width, height, corner);
      ctx.fill('evenodd');
      break;
    }
    case 'lineSingle':
      addLines(ctx, width, height, offset, settings.radius);
      ctx.stroke();
      break;
    case 'zebra':
      for (let line = 0; line < settings.amount; line++) {
        const inset = offset + line * pixels(settings.spacing);
        addLines(ctx, width, height, inset, settings.radius);
      }
      ctx.stroke();
      break;
    case 'lumber':
      addSides(ctx, width, height, offset, 0);
      ctx.stroke();
      break;
    case 'inset':
      addSides(ctx, width, height, offset, pixels(settings.spacing));
      ctx.stroke();
      break;
    case 'plus':
      addSides(ctx, width, height, pixels(PLUS_LINES), offset);
      ctx.stroke();
      break;
    case 'hook':
      addHooks(ctx, width, height, offset, pixels(50));
      ctx.stroke();
      break;
    case 'polaroid': {
      const { top, right, bottom, left } = frameInsets('polaroid', width, height);
      ctx.rect(-left, -top, left + width + right, top + height + bottom);
      ctx.rect(0, 0, width, height);
      ctx.fill('evenodd');
      break;
    }
  }
  ctx.restore();
}

/** A rectangle `inset` from every side. One with no room left is skipped. */
function addBox(ctx: Context, inset: number, width: number, height: number, corner: number): void {
  const w = width - inset * 2;
  const h = height - inset * 2;
  if (w <= 0 || h <= 0) return;
  if (corner > 0) ctx.roundRect(inset, inset, w, h, Math.min(corner, w / 2, h / 2));
  else ctx.rect(inset, inset, w, h);
}

function addLines(
  ctx: Context,
  width: number,
  height: number,
  inset: number,
  radius: number,
): void {
  const corner = ((radius / 100) * (Math.min(width, height) - inset * 2)) / 2;
  addBox(ctx, inset, width, height, corner);
}

/** Four separate lines `inset` from the sides, each from `start` to as far from the other end. */
function addSides(ctx: Context, width: number, height: number, inset: number, start: number): void {
  for (const y of [inset, height - inset]) {
    ctx.moveTo(start, y);
    ctx.lineTo(width - start, y);
  }
  for (const x of [inset, width - inset]) {
    ctx.moveTo(x, start);
    ctx.lineTo(x, height - start);
  }
}

function addHooks(ctx: Context, width: number, height: number, inset: number, arm: number): void {
  for (const [x, along] of [[inset, arm] as const, [width - inset, -arm] as const]) {
    for (const [y, down] of [[inset, arm] as const, [height - inset, -arm] as const]) {
      ctx.moveTo(x + along, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + down);
    }
  }
}

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** Space a frame adds around the picture. Only Polaroid adds any. */
export function frameInsets(presetId: FramePresetId, width: number, height: number): Insets {
  if (presetId !== 'polaroid') return NO_INSETS;
  const side = Math.round((width + height) * POLAROID.side);
  const bottom = Math.round((width + height) * POLAROID.bottom);
  return { top: side, right: side, bottom, left: side };
}

/** Size of a picture with its frame. */
export function frameOutputSize(
  presetId: FramePresetId,
  inputWidth: number,
  inputHeight: number,
): { width: number; height: number } {
  const { top, right, bottom, left } = frameInsets(presetId, inputWidth, inputHeight);
  return { width: inputWidth + left + right, height: inputHeight + top + bottom };
}
