/** The Fill screen: a colour behind the see-through parts of the picture. */

import {
  type FillState,
  hasSeeThroughParts,
  type LaterEdits,
  onStickerImageReady,
  type SourceImage,
  type Store,
  type ViewportController,
} from 'iris-editor-core';
import {
  buildPreviewCanvas,
  paintLater,
  paintPreview,
  previewViewportFor,
} from '../../canvas/preview-canvas.js';
import { buildFillPanel } from './panel.js';

export interface MountFillOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<FillState>;
  readonly viewport?: ViewportController | undefined;
  readonly later?: LaterEdits | undefined;
  readonly onCommit?: (() => void) | undefined;
}

export function mountFillUtility(options: MountFillOptions): { destroy(): void } {
  const { stageHost, utilHost, source, store, viewport: controller, later, onCommit } = options;
  const preview = buildPreviewCanvas();
  stageHost.appendChild(preview.container);

  const panel = buildFillPanel({
    color: store.get().color,
    isUseful: hasSeeThroughParts(source),
    onChange(color) {
      store.set({ color });
      onCommit?.();
    },
  });
  utilHost.appendChild(panel.container);
  panel.revealActive();

  function repaint(): void {
    const v = previewViewportFor(preview.container, source, controller, later?.margins);
    if (!v) return;
    paintPreview(preview.canvas, v.stageWidth, v.stageHeight, (ctx) => {
      const { x, y, width, height } = v.viewport.displayRect;
      const { color } = store.get();
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, width, height);
      }
      ctx.drawImage(source.bitmap, x, y, width, height);
      paintLater(ctx, later, v.viewport);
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
  const unsubscribe = store.subscribe(({ color }) => {
    panel.setColor(color);
    schedule();
  });

  return {
    destroy() {
      destroyed = true;
      unsubscribe();
      unsubscribeViewport?.();
      stopStickerWatch?.();
      resizeObserver.disconnect();
      preview.container.remove();
      panel.container.remove();
    },
  };
}
