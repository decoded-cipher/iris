import {
  applyFinetuneToImageData,
  boxBlur,
  clarityRadius,
  colorsOf,
  type FinetuneState,
  isFinetuneNoOp,
  type SourceImage,
} from 'iris-editor-core';

export interface TonedPicture {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
}

/** Applies adjustments to a screen-sized copy of the picture. */
export interface FinetunePreviewPipeline {
  rebuild(width: number, height: number): void;
  /** Null until `rebuild` has run, or without canvas support (jsdom). */
  render(states: readonly FinetuneState[]): TonedPicture | null;
}

export function buildFinetunePreviewPipeline(source: SourceImage): FinetunePreviewPipeline {
  const canvas = document.createElement('canvas');
  // Every frame writes pixels back, so keep them on the CPU side.
  const ctx = canvas.getContext('2d', { ...colorsOf(source), willReadFrequently: true });
  let baseline: ImageData | undefined;
  let blurred: Uint8ClampedArray | undefined;
  let buffers: ImageData[] = [];

  return {
    rebuild(width, height) {
      if (!ctx) return;
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source.bitmap, 0, 0, width, height);
      baseline = ctx.getImageData(0, 0, width, height);
      blurred = undefined;
      buffers = [];
    },
    render(states) {
      if (!ctx || !baseline) return null;
      const { data, width, height } = baseline;
      let current = baseline;
      for (const state of states) {
        if (isFinetuneNoOp(state)) continue;
        const index = current === buffers[0] ? 1 : 0;
        buffers[index] ??= new ImageData(width, height, colorsOf(source));
        const next = buffers[index];
        const first = current === baseline;
        if (first && state.clarity !== 0) {
          blurred ??= boxBlur(data, width, height, clarityRadius(width, height));
        }
        applyFinetuneToImageData(state, current, next, first ? blurred : undefined);
        current = next;
      }
      ctx.putImageData(current, 0, 0);
      return { canvas, ctx };
    },
  };
}
