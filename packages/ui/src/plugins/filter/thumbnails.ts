import {
  applyFinetuneToImageData,
  colorsOf,
  type FilterPreset,
  type FilterPresetId,
  type RasterImage,
  type SourceImage,
} from 'iris-editor-core';

/**
 * Filter-strip thumbnails. Uses the same `applyFinetuneToImageData` as bake+preview, so
 * the thumbnail honestly previews the saved result (modulo source→thumbnail resampling).
 */

export interface ThumbnailDims {
  readonly width: number;
  readonly height: number;
}

export const THUMBNAIL: ThumbnailDims = { width: 60, height: 72 };

/** The middle part of the picture that fills a thumbnail edge to edge. */
export function coverCrop(
  source: ThumbnailDims,
  dims: ThumbnailDims,
): { x: number; y: number; width: number; height: number } {
  const scale = Math.max(dims.width / source.width, dims.height / source.height);
  const width = dims.width / scale;
  const height = dims.height / scale;
  return { x: (source.width - width) / 2, y: (source.height - height) / 2, width, height };
}

export interface ThumbnailCache {
  get(preset: FilterPreset): HTMLCanvasElement;
  dispose(): void;
}

export interface BuildThumbnailCacheOptions {
  readonly source: SourceImage;
  readonly dims: ThumbnailDims;
  readonly dpr: number;
  readonly presets?: readonly FilterPreset[];
}

/** Lazy-rendered preset cache. Baseline ImageData is captured once so per-preset cost is math + putImageData. */
export function buildThumbnailCache(options: BuildThumbnailCacheOptions): ThumbnailCache {
  const { source, dims, dpr } = options;
  const pxW = Math.max(1, Math.round(dims.width * dpr));
  const pxH = Math.max(1, Math.round(dims.height * dpr));

  // Render source at thumbnail pixel-grid once; this baseline ImageData feeds every preset's math.
  const baselineCanvas = document.createElement('canvas');
  baselineCanvas.width = pxW;
  baselineCanvas.height = pxH;
  const baselineCtx = baselineCanvas.getContext('2d', {
    ...colorsOf(source),
    willReadFrequently: true,
  });
  if (!baselineCtx) {
    return {
      get: () => makeBlankCanvas(dims, dpr),
      dispose: () => {},
    };
  }
  baselineCtx.imageSmoothingEnabled = true;
  baselineCtx.imageSmoothingQuality = 'high';
  const { x, y, width, height } = coverCrop(source, dims);
  baselineCtx.drawImage(source.bitmap, x, y, width, height, 0, 0, pxW, pxH);
  const baselineImageData = baselineCtx.getImageData(0, 0, pxW, pxH);
  const baseline: RasterImage = {
    data: new Uint8ClampedArray(baselineImageData.data),
    width: pxW,
    height: pxH,
  };

  const cache = new Map<FilterPresetId, HTMLCanvasElement>();

  function renderPreset(preset: FilterPreset): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    canvas.style.width = `${dims.width}px`;
    canvas.style.height = `${dims.height}px`;
    const ctx = canvas.getContext('2d', colorsOf(source));
    if (!ctx) return canvas;

    const dst: RasterImage = {
      data: new Uint8ClampedArray(baseline.data.length),
      width: pxW,
      height: pxH,
    };
    applyFinetuneToImageData(preset.state, baseline, dst);
    ctx.putImageData(new ImageData(dst.data, pxW, pxH, colorsOf(source)), 0, 0);
    return canvas;
  }

  return {
    get(preset: FilterPreset): HTMLCanvasElement {
      const existing = cache.get(preset.id);
      if (existing) return existing;
      const canvas = renderPreset(preset);
      cache.set(preset.id, canvas);
      return canvas;
    },
    dispose(): void {
      cache.clear();
    },
  };
}

function makeBlankCanvas(dims: ThumbnailDims, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(dims.width * dpr));
  canvas.height = Math.max(1, Math.round(dims.height * dpr));
  canvas.style.width = `${dims.width}px`;
  canvas.style.height = `${dims.height}px`;
  return canvas;
}
