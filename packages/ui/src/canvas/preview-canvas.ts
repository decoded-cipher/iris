import {
  computeViewport,
  type Insets,
  type LaterEdits,
  NO_INSETS,
  type Size,
  type SourceImage,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';

const DEFAULT_SHADE = 'rgba(33, 34, 36, 0.85)';

/** Space around the picture; room for the crop's corner dots. */
export function stagePadding(_stage: Size): number {
  return 12;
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

/** Let the picture run on under the controls: `canvas` goes behind the whole editor. */
export function spreadCanvas(canvas: HTMLCanvasElement, stageHost: HTMLElement): void {
  canvas.classList.add('iris-stage-wide');
  stageHost.prepend(canvas);
}

/** How far the editor reaches past the stage on each side. */
export function spaceAround(stageHost: HTMLElement): Insets {
  const editor = stageHost.closest('.iris-modal')?.getBoundingClientRect();
  if (!editor) return NO_INSETS;
  const stage = stageHost.getBoundingClientRect();
  return {
    left: Math.max(0, stage.left - editor.left),
    top: Math.max(0, stage.top - editor.top),
    right: Math.max(0, editor.right - stage.right),
    bottom: Math.max(0, editor.bottom - stage.bottom),
  };
}

/** Fade what is drawn into the editor's background, except inside the shape `addKept` adds. */
export function fadeOutside(
  ctx: CanvasRenderingContext2D,
  stage: Size,
  around: Insets,
  addKept: () => void,
): void {
  ctx.save();
  // Only over what is drawn: a tilted picture reaches past its own bounds.
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle =
    getComputedStyle(ctx.canvas).getPropertyValue('--iris-crop-shade').trim() || DEFAULT_SHADE;
  ctx.beginPath();
  ctx.rect(
    -around.left,
    -around.top,
    stage.width + around.left + around.right,
    stage.height + around.top + around.bottom,
  );
  addKept();
  ctx.fill('evenodd');
  ctx.restore();
}

/**
 * Paint into a preview canvas. The callback receives a DPR-scaled context positioned at
 * (0,0) in stage CSS pixels; `around` is what the canvas covers besides the stage.
 */
export function paintPreview(
  canvas: HTMLCanvasElement,
  stageWidth: number,
  stageHeight: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  around: Insets = NO_INSETS,
): void {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const width = stageWidth + around.left + around.right;
  const height = stageHeight + around.top + around.bottom;
  const targetW = Math.max(1, Math.round(width * dpr));
  const targetH = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== targetW) canvas.width = targetW;
  if (canvas.height !== targetH) canvas.height = targetH;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.left = `${-around.left}px`;
  canvas.style.top = `${-around.top}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, around.left * dpr, around.top * dpr);
  ctx.clearRect(-around.left, -around.top, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  draw(ctx);
}

export type { SourceImage };
