import {
  computeViewport,
  type Insets,
  type LaterEdits,
  NO_INSETS,
  type Size,
  type SourceImage,
  type Viewport,
  type ViewportController,
} from 'inovus-iris-core';

/** Space around the picture: 32px, less on small screens. */
export function stagePadding(stage: Size): number {
  return Math.min(32, Math.max(12, Math.round(Math.min(stage.width, stage.height) * 0.06)));
}

/**
 * Fit an image and the space around it to the stage; the result is where the image
 * itself goes. The whole area is noted in `ViewportController.shown`.
 */
export function stageViewport(
  stage: Size,
  image: Size,
  controller?: ViewportController,
  margins: Insets = NO_INSETS,
): Viewport {
  const dims = { width: stage.width, height: stage.height, padding: stagePadding(stage) };
  const outer = {
    width: image.width + margins.left + margins.right,
    height: image.height + margins.top + margins.bottom,
  };
  const { scale, displayRect } = computeViewport(dims, outer, controller?.getTransform());
  if (controller) controller.shown = displayRect;
  return {
    scale,
    displayRect: {
      x: displayRect.x + margins.left * scale,
      y: displayRect.y + margins.top * scale,
      width: image.width * scale,
      height: image.height * scale,
    },
  };
}

/** Let the later tools paint over a picture drawn at `viewport`. */
export function paintLater(
  ctx: CanvasRenderingContext2D,
  later: LaterEdits | undefined,
  { displayRect, scale }: Viewport,
): void {
  if (!later || scale <= 0) return;
  ctx.save();
  ctx.translate(displayRect.x, displayRect.y);
  ctx.scale(scale, scale);
  later.paint(ctx);
  ctx.restore();
}

export interface PreviewCanvas {
  readonly container: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
}

export function buildPreviewCanvas(): PreviewCanvas {
  const container = document.createElement('div');
  container.className = 'iris-stage-container iris-preview-container';

  const canvas = document.createElement('canvas');
  canvas.className = 'iris-stage-image iris-preview-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  container.appendChild(canvas);
  return { container, canvas };
}

/** Compute the letterboxed viewport for a preview. Returns `undefined` if the container has no laid-out size yet. */
export function previewViewportFor(
  container: HTMLElement,
  intrinsic: { width: number; height: number },
  controller?: ViewportController,
  margins?: Insets,
): { viewport: Viewport; stageWidth: number; stageHeight: number } | undefined {
  const rect = container.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return undefined;
  const viewport = stageViewport(rect, intrinsic, controller, margins);
  return { viewport, stageWidth: rect.width, stageHeight: rect.height };
}

/** Paint into a preview canvas. The callback receives a DPR-scaled context positioned at (0,0) in stage CSS pixels. */
export function paintPreview(
  canvas: HTMLCanvasElement,
  stageWidth: number,
  stageHeight: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const targetW = Math.max(1, Math.round(stageWidth * dpr));
  const targetH = Math.max(1, Math.round(stageHeight * dpr));
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  canvas.style.width = `${stageWidth}px`;
  canvas.style.height = `${stageHeight}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, stageWidth, stageHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  draw(ctx);
}

export type { SourceImage };
