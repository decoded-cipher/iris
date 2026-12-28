import {
  type CropState,
  cropBounds,
  type HandleDirection,
  type Point,
  pointDisplayToImage,
  type Rect,
  resizeRectFromHandle,
  type Store,
  translateClampedRect,
  type Viewport,
} from 'iris-editor-core';
import { attachPointerDrag, type DragHandlers } from '../../dom/pointer-drag.js';
import { createSpeedMeter } from './glide.js';

export interface CropInteractionElements {
  readonly stageElement: HTMLElement;
  readonly handles: Readonly<Record<HandleDirection, HTMLElement>>;
  readonly bodyHitArea: HTMLElement;
}

export interface CropInteractionContext {
  getViewport(): Viewport;
  /** A drag moves the crop instead of the picture under it. */
  readonly movesFrame?: boolean;
  /** True while a handle or the picture is held. */
  onDragChange?: (active: boolean) => void;
  /** The crop moved by this much, in image pixels, because the picture was dragged. */
  onTranslate?: (dx: number, dy: number) => void;
  /**
   * Called once on pointerup so editor history can snapshot. Optional for tests.
   * `speed`: how fast the picture was moving, in display pixels per millisecond.
   */
  onCommit?: (speed?: Point) => void;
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
    const bounds = cropBounds(initial);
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
    const bounds = cropBounds(initial);
    const originStage = clientToStage(element, event.clientX, event.clientY);
    const meter = createSpeedMeter(event.clientX, event.clientY);
    const moveTo = (rect: Rect): void => {
      const from = store.get().rect;
      ctx.onTranslate?.(rect.x - from.x, rect.y - from.y);
      store.set({ rect });
    };

    return {
      onMove(point) {
        meter.add(point.clientX, point.clientY);
        const here = clientToStage(element, point.clientX, point.clientY);
        // When the picture follows the pointer, the crop moves the other way.
        const way = (ctx.movesFrame ? 1 : -1) / viewport.scale;
        const [dx, dy] = [(here.x - originStage.x) * way, (here.y - originStage.y) * way];
        moveTo(translateClampedRect(initial.rect, dx, dy, bounds));
      },
      onCommit() {
        ctx.onCommit?.(ctx.movesFrame ? undefined : meter.read());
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
    // First, as it can stop a movement that the drag then starts from.
    ctx.onDragChange?.(true);
    const handlers = factory(event);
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
