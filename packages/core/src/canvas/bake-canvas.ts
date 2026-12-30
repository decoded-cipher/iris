import { EditorError } from '../editor-error.js';

/**
 * Allocate a canvas suitable for an off-screen bake operation.
 *
 * The two return shapes are a discriminated union because the `toBlob`
 * vs `convertToBlob` signatures differ — callers pass through whichever
 * they got.
 */
export type BakeCanvas = Colors &
  (
    | { readonly kind: 'offscreen'; readonly canvas: OffscreenCanvas }
    | { readonly kind: 'html'; readonly canvas: HTMLCanvasElement }
  );

/** Which colours it can hold: those of the picture it is for. */
interface Colors {
  readonly colorSpace?: PredefinedColorSpace | undefined;
}

/** What to ask of a canvas, or of pixels, for a picture to keep its colours. */
export function colorsOf({ colorSpace }: Colors): CanvasRenderingContext2DSettings {
  return colorSpace ? { colorSpace } : {};
}

export function createBakeCanvas(
  width: number,
  height: number,
  { colorSpace }: Colors = {},
): BakeCanvas {
  if (canUseOffscreenForBlobs()) {
    const canvas = new OffscreenCanvas(width, height);
    return { kind: 'offscreen', canvas, colorSpace };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { kind: 'html', canvas, colorSpace };
}

/**
 * Get a 2D rendering context from either canvas shape with a single
 * narrowed type. Branching on `bake.kind` first lets TS narrow each
 * canvas's `getContext('2d')` correctly; calling it on the un-discriminated
 * union collapses the return to the broader `RenderingContext`.
 */
export function getBakeContext2D(
  bake: BakeCanvas,
  options?: CanvasRenderingContext2DSettings,
): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
  const settings = { ...colorsOf(bake), ...options };
  if (bake.kind === 'offscreen') {
    const ctx = bake.canvas.getContext('2d', settings);
    if (!ctx) throw new EditorError('canvas', '2D canvas context is not available');
    return ctx;
  }
  const ctx = bake.canvas.getContext('2d', settings);
  if (!ctx) throw new EditorError('canvas', '2D canvas context is not available');
  return ctx;
}

/** The colours a canvas really has. A browser without them takes no notice of what is asked. */
export function contextColors(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
): Colors {
  // Safari doesn't have it for an offscreen canvas (the types neither), but its pixels tell.
  return (ctx as Partial<CanvasSettings>).getContextAttributes?.() ?? ctx.getImageData(0, 0, 1, 1);
}

/** Give the memory of a canvas back now. Browsers can take long to, and phones allow little. */
export function freeCanvas(canvas: HTMLCanvasElement | OffscreenCanvas): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Finish what has been drawn on a canvas. Safari can put that off, and shrinks a picture with
 * another method if the canvas it comes from has been freed by then.
 */
export function finishDrawing(canvas: HTMLCanvasElement | OffscreenCanvas): void {
  // Both kinds have it, but not one type for it.
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null;
  ctx?.getImageData(0, 0, 1, 1);
}

export async function bakeCanvasToBlob(
  bake: BakeCanvas,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  if (bake.kind === 'offscreen') {
    return bake.canvas.convertToBlob({ type: mimeType, quality }).catch((cause: unknown) => {
      throw new EditorError('canvas', 'convertToBlob failed', {}, { cause });
    });
  }
  return new Promise<Blob>((resolve, reject) => {
    bake.canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new EditorError('canvas', 'toBlob produced null'));
      },
      mimeType,
      quality,
    );
  });
}

function canUseOffscreenForBlobs(): boolean {
  if (typeof OffscreenCanvas === 'undefined') return false;
  // WebKit historically shipped OffscreenCanvas without convertToBlob,
  // so test the actual capability rather than the constructor.
  return typeof OffscreenCanvas.prototype.convertToBlob === 'function';
}

/**
 * Probe whether the canvas itself can encode `mimeType` to a non-empty blob.
 * Cached per-mime. Use `canEncodeMime` from the encode pipeline to ask
 * whether Iris can produce a format at all.
 */
const mimeSupportCache = new Map<string, Promise<boolean>>();

export function canvasCanEncodeMime(mimeType: string): Promise<boolean> {
  const cached = mimeSupportCache.get(mimeType);
  if (cached) return cached;
  const probe = (async () => {
    try {
      const bake = createBakeCanvas(1, 1);
      // `OffscreenCanvas.convertToBlob` throws `InvalidStateError` when the
      // canvas has no rendering context (Chromium; whatwg/html#12253), so the
      // context must be acquired before encoding or every probe reports false.
      getBakeContext2D(bake);
      const blob = await bakeCanvasToBlob(bake, mimeType, 0.5);
      // `toBlob` will silently fall back to PNG on unsupported types,
      // so verify the result advertises the requested mime.
      return blob.type === mimeType && blob.size > 0;
    } catch {
      return false;
    }
  })();
  mimeSupportCache.set(mimeType, probe);
  return probe;
}
