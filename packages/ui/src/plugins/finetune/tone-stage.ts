/** The picture on the Filter and Finetune screens, repainted live as the adjustments change. */

import {
  type FinetuneState,
  type LaterEdits,
  onStickerImageReady,
  type SourceImage,
  type ViewportController,
} from 'iris-editor-core';
import { paintSpread, spreadPicture } from '../../canvas/picture-spread.js';
import { buildPreviewCanvas, paintLater } from '../../canvas/preview-canvas.js';
import { buildFinetunePreviewPipeline } from './preview.js';

/** Longest side, in device pixels, that is adjusted live; zooming in must not grow it. */
const MAX_SIDE = 2560;

export interface ToneStageOptions {
  readonly stageHost: HTMLElement;
  readonly source: SourceImage;
  readonly viewport: ViewportController | undefined;
  readonly later: LaterEdits | undefined;
  /** Every adjustment, in the order it is applied. */
  readonly states: () => readonly FinetuneState[];
}

export interface ToneStage {
  /** Repaint in the next frame. */
  schedule(): void;
  destroy(): void;
}

export function mountToneStage(options: ToneStageOptions): ToneStage {
  const { stageHost, source, viewport: controller, later, states } = options;
  const preview = buildPreviewCanvas();
  stageHost.appendChild(preview.container);
  const spread = spreadPicture(stageHost, preview.container, [preview.canvas], controller);

  const pipeline = buildFinetunePreviewPipeline(source.bitmap);
  let size = { width: 0, height: 0 };

  function repaint(): void {
    const view = spread.measure(source, later?.margins);
    if (!view) return;
    const { displayRect } = view.viewport;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const cap = Math.min(1, MAX_SIDE / (Math.max(displayRect.width, displayRect.height) * dpr));
    const width = Math.max(1, Math.round(displayRect.width * dpr * cap));
    const height = Math.max(1, Math.round(displayRect.height * dpr * cap));
    // While pinching, the last size is stretched; it is redone once the fingers lift.
    const pinching = controller?.getPinching() ?? false;
    if (size.width === 0 || (!pinching && (size.width !== width || size.height !== height))) {
      size = { width, height };
      pipeline.rebuild(width, height);
    }
    const picture = pipeline.render(states());
    if (!picture) return;
    later?.redact?.(picture.ctx, picture.canvas, size.width / source.width);
    paintSpread(preview.canvas, view, (ctx) => {
      const { x, y } = displayRect;
      ctx.drawImage(picture.canvas, x, y, displayRect.width, displayRect.height);
      paintLater(ctx, later, view.viewport);
    });
  }

  let scheduled = false;
  let destroyed = false;
  function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (!destroyed) repaint();
    });
  }

  repaint();
  const resizeObserver = new ResizeObserver(repaint);
  resizeObserver.observe(preview.container);
  const unsubscribeViewport = controller?.subscribe(schedule);
  const stopStickerWatch = later ? onStickerImageReady(schedule) : undefined;

  return {
    schedule,
    destroy() {
      destroyed = true;
      unsubscribeViewport?.();
      stopStickerWatch?.();
      resizeObserver.disconnect();
      spread.remove();
      preview.container.remove();
    },
  };
}
