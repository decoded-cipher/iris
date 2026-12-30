import {
  applyFinetuneToImageData,
  colorsOf,
  createBakeCanvas,
  type FillState,
  type FinetuneState,
  followPlacement,
  getBakeContext2D,
  initialFlipState,
  initialRotateState,
  isFillNoOp,
  isFinetuneNoOp,
  moveRegion,
  paintFill,
  paintRedactRegion,
  placementOf,
  type RedactRegion,
  type SourceImage,
} from 'iris-editor-core';
import type { Session } from './session.js';

/** Longest side of the copy that shows colours and redactions. */
const MAX_SIDE = 2560;

/**
 * The picture for the Crop screen, which turns and crops it live: the original, or
 * with colour changes, redactions or a fill a smaller copy that shows them. The copy
 * reports the original's size, so the crop still counts in its pixels.
 */
export function createCropPicture(session: Session): () => SourceImage {
  const { source, tools } = session;
  let last: { key: string; picture: SourceImage } | undefined;
  return () => {
    // A vignette belongs to the cropped picture, so it waits for the other screens.
    const tones = [tools.filter.store.get(), { ...tools.finetune.store.get(), vignette: 0 }].filter(
      (state) => !isFinetuneNoOp(state),
    );
    const regions = regionsOnSource(session);
    const fill = tools.fill.store.get();
    if (tones.length === 0 && regions.length === 0 && isFillNoOp(fill)) return source;
    const key = JSON.stringify([tones, regions, fill]);
    if (last?.key !== key) last = { key, picture: paintCopy(source, tones, regions, fill) };
    return last.picture;
  };
}

function regionsOnSource({ source, tools, placements }: Session): readonly RedactRegion[] {
  const upright = placementOf({ source, flip: initialFlipState(), rotate: initialRotateState() });
  const { regions } = tools.redact.store.get();
  return followPlacement(regions, placements.redactions, upright, moveRegion).items;
}

function paintCopy(
  source: SourceImage,
  tones: readonly FinetuneState[],
  regions: readonly RedactRegion[],
  fill: FillState,
): SourceImage {
  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const copy = createBakeCanvas(width, height, source);
  const ctx = getBakeContext2D(copy);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source.bitmap, 0, 0, width, height);
  if (tones.length > 0) {
    let pixels = ctx.getImageData(0, 0, width, height);
    for (const state of tones) {
      const next = new ImageData(width, height, colorsOf(source));
      applyFinetuneToImageData(state, pixels, next);
      pixels = next;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  for (const region of regions) paintRedactRegion(ctx, copy.canvas, region, source, scale);
  paintFill(ctx, fill, width, height);
  return { ...source, bitmap: copy.canvas };
}
