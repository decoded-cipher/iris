/** The picture on the stage, painted again whenever it has to be. */

import {
  type LaterEdits,
  onStickerImageReady,
  type SourceImage,
  type ViewportController,
} from 'iris-editor-core';
import { paintSpread, spreadPicture } from './picture-spread.js';
import { buildPreviewCanvas, paintLater } from './preview-canvas.js';

export interface LivePictureOptions {
  readonly stageHost: HTMLElement;
  readonly source: SourceImage;
  readonly viewport?: ViewportController | undefined;
  readonly later?: LaterEdits | undefined;
  /** Paint this tool's part, on a canvas that holds the picture. 1 unit is 1 pixel of it. */
  paint(ctx: CanvasRenderingContext2D): void;
}

export interface LivePicture {
  /** Paint it again, once, before the next frame. */
  refresh(): void;
  destroy(): void;
}

export function showLivePicture(options: LivePictureOptions): LivePicture {
  const { stageHost, source, viewport, later } = options;
  const preview = buildPreviewCanvas(source);
  stageHost.appendChild(preview.container);
  const spread = spreadPicture(stageHost, preview.container, [preview.canvas], viewport);

  function repaint(): void {
    const view = spread.measure(source, later?.margins);
    if (!view) return;
    paintSpread(preview.canvas, view, (ctx) => {
      const { displayRect, scale } = view.viewport;
      ctx.save();
      ctx.translate(displayRect.x, displayRect.y);
      ctx.scale(scale, scale);
      ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);
      options.paint(ctx);
      ctx.restore();
      paintLater(ctx, later, view.viewport);
    });
  }

  let scheduled = false;
  let destroyed = false;
  function refresh(): void {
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
  const unsubscribeViewport = viewport?.subscribe(refresh);
  const stopStickerWatch = later ? onStickerImageReady(refresh) : undefined;

  return {
    refresh,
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
