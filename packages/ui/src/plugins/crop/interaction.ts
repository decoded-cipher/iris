import {
  type CropState,
  type HandleDirection,
  pointDisplayToImage,
  type Rect,
  resizeRectFromHandle,
  type Store,
  translateClampedRect,
  type Viewport,
} from 'inovus-iris-core';
import { attachPointerDrag, type DragHandlers } from '../../dom/pointer-drag.js';

export interface CropInteractionElements {
  readonly stageElement: HTMLElement;
  readonly handles: Readonly<Record<HandleDirection, HTMLElement>>;
  readonly bodyHitArea: HTMLElement;
}

export interface CropInteractionContext {
  getViewport(): Viewport;
  /** True while a handle or the picture is held. */
  onDragChange?: (active: boolean) => void;
  /** The crop moved by this much, in image pixels, because the picture was dragged. */
  onTranslate?: (dx: number, dy: number) => void;
  /** Called once on pointerup so editor history can snapshot. Optional for tests. */
  onCommit?: () => void;
}

export interface CropInteractionHandle {
  destroy(): void;
}

/** Wire eight-handle resize + body translate onto the crop rect. Per-frame rAF-coalesced. */
export function bindCropInteractions(
  elements: CropInteractionElements,
  store: Store<CropState>,
  ctx: CropInteractionContext,
): CropInteractionHandle {
  const cleanups: Array<() => void> = [];

  for (const direction of Object.keys(elements.handles) as HandleDirection[]) {
    const handle = elements.handles[direction];
    cleanups.push(attachResizeGesture(handle, direction, store, ctx));
  }
  cleanups.push(attachTranslateGesture(elements.bodyHitArea, store, ctx));

  return {
    destroy() {
      for (const cleanup of cleanups) cleanup();
    },
  };
}

function attachResizeGesture(
  element: HTMLElement,
  direction: HandleDirection,
  store: Store<CropState>,
  ctx: CropInteractionContext,
): () => void {
  return attachCropDrag(element, ctx, () => {
    const viewport = ctx.getViewport();
    const initial = store.get();
    const bounds: Rect = {
      x: 0,
      y: 0,
      width: initial.imageSize.width,
      height: initial.imageSize.height,
    };
    const aspectRatio = initial.aspectRatio;

    return {
      onMove(point) {
        const stagePoint = clientToStage(element, point.clientX, point.clientY);
        const imagePoint = pointDisplayToImage(stagePoint, viewport);
        const next = resizeRectFromHandle(initial.rect, direction, imagePoint, {
          bounds,
          ...(aspectRatio !== undefined ? { aspectRatio } : {}),
        });
        store.set({ rect: next });
      },
      onCommit() {
        ctx.onCommit?.();
      },
      onCancel() {
        store.set({ rect: initial.rect });
      },
    };
  });
}

function attachTranslateGesture(
  element: HTMLElement,
  store: Store<CropState>,
  ctx: CropInteractionContext,
): () => void {
  return attachCropDrag(element, ctx, (event) => {
    const viewport = ctx.getViewport();
    const initial = store.get();
    const bounds: Rect = {
      x: 0,
      y: 0,
      width: initial.imageSize.width,
      height: initial.imageSize.height,
    };
    const originStage = clientToStage(element, event.clientX, event.clientY);
    const moveTo = (rect: Rect): void => {
      const from = store.get().rect;
      ctx.onTranslate?.(rect.x - from.x, rect.y - from.y);
      store.set({ rect });
    };

    return {
      onMove(point) {
        const here = clientToStage(element, point.clientX, point.clientY);
        // The picture follows the pointer, so the crop moves the other way.
        const dx = (originStage.x - here.x) / viewport.scale;
        const dy = (originStage.y - here.y) / viewport.scale;
        moveTo(translateClampedRect(initial.rect, dx, dy, bounds));
      },
      onCommit() {
        ctx.onCommit?.();
      },
      onCancel() {
        moveTo(initial.rect);
      },
    };
  });
}

/** The shared drag, reporting when the crop is held. */
function attachCropDrag(
  element: HTMLElement,
  ctx: CropInteractionContext,
  factory: (start: PointerEvent) => DragHandlers,
): () => void {
  return attachPointerDrag(element, (event) => {
    const handlers = factory(event);
    ctx.onDragChange?.(true);
    return {
      onMove: handlers.onMove,
      onCommit() {
        ctx.onDragChange?.(false);
        handlers.onCommit();
      },
      onCancel() {
        ctx.onDragChange?.(false);
        handlers.onCancel();
      },
    };
  });
}

function clientToStage(
  element: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  // Walk up to the stage container so coords are stage-relative regardless of handle nesting.
  const stage = element.closest<HTMLElement>('.iris-stage-container') ?? element;
  const rect = stage.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}
