import {
  applyPresetByIndex,
  type CropGeometry,
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  clampRectInside,
  createStore,
  cropScale,
  type FlipState,
  initialFlipState,
  initialRotateState,
  isFlipNoOp,
  mirrorCrop,
  type Rect,
  type RotateState,
  rectImageToDisplay,
  rectsEqual,
  type SourceImage,
  type Store,
  scaleRect,
  setCropScale,
  straightenCrop,
  turnCropLeft,
  type UtilityContext,
  type Viewport,
  type ViewportController,
} from 'inovus-iris-core';
import { turnPicture } from '../../canvas/motion.js';
import { positionHandles } from '../../canvas/position-handles.js';
import { renderOverlayCanvas } from '../../canvas/render-overlay.js';
import { buildStageElements } from '../../dom/build-stage.js';
import type { NestedModalHandle } from '../../dom/nested-modal.js';
import { reducedMotion } from '../../dom/reveal.js';
import { icon } from '../../icons.js';
import { buildCropDialPanel } from './dial-panel.js';
import { bindCropInteractions } from './interaction.js';
import { openShapePopover } from './shape-popover.js';
import { buildCropToolbar } from './toolbar.js';
import { focusedViewport, paintTransformed } from './view.js';

export interface MountCropOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  /** Row above the image. Falls back to `utilHost`. */
  readonly toolbarHost?: HTMLElement;
  readonly source: SourceImage;
  readonly presets: readonly CropPreset[];
  readonly presetFilter: CropPresetFilter | undefined;
  readonly store: Store<CropState>;
  /** Flip and rotate stores. Without them the screen keeps its own. */
  readonly geometry?: UtilityContext['geometry'];
  /** The image a flip really produces when text or stickers must stay readable. */
  readonly previewCommit?: UtilityContext['previewCommit'];
  /** Editor-level zoom + pan. Optional — falls back to fit-only viewports when absent. */
  readonly viewport?: ViewportController;
  readonly onCommit?: () => void;
}

export interface MountCropHandle {
  destroy(): void;
}

const MOVE_MS = 260;
const NO_FLIP: FlipState = { horizontal: false, vertical: false };

/** Mount the crop UI. Expects the store pre-initialised via `initialCropState`. */
export function mountCropUtility(options: MountCropOptions): MountCropHandle {
  const { stageHost, utilHost, source, store, viewport: controller, previewCommit } = options;
  const commit = options.onCommit ?? (() => {});
  const flip = options.geometry?.flip ?? createStore<FlipState>(initialFlipState());
  const rotate = options.geometry?.rotate ?? createStore<RotateState>(initialRotateState());

  const stage = buildStageElements();
  const recenter = document.createElement('button');
  recenter.type = 'button';
  recenter.className = 'iris-recenter';
  recenter.setAttribute('aria-label', 'Centre the crop');
  recenter.title = 'Centre the crop';
  recenter.innerHTML = icon('recenter', { width: 22, height: 22 });
  recenter.hidden = true;
  stage.container.appendChild(recenter);
  stageHost.appendChild(stage.container);

  // The part of the image fitted to the stage. Dragging a handle leaves it, so the
  // picture holds still; the recentre button moves it back onto the crop.
  let focus: Rect = store.get().rect;
  let dragging = false;
  let moving = false;
  let moveCount = 0;
  let destroyed = false;

  const read = (): CropGeometry => ({
    flip: flip.get(),
    rotate: rotate.get(),
    crop: store.get(),
  });
  function write(next: CropGeometry, nextFocus: Rect): void {
    focus = nextFocus;
    flip.update(() => next.flip);
    rotate.update(() => next.rotate);
    store.update(() => next.crop);
  }

  const toolbar = buildCropToolbar({
    onRotateLeft: () => {
      const before = viewport.scale;
      const next = turnCropLeft(read());
      write(next, next.crop.rect);
      paint();
      turnPicture(
        stage.container,
        controller,
        `rotate(90deg) scale(${before / viewport.scale || 1})`,
      );
      commit();
    },
    onFlip: (axis) => {
      const next = mirrorCrop(read(), axis);
      write(next, next.crop.rect);
      paint();
      turnPicture(stage.container, controller, axis === 'horizontal' ? 'scaleX(-1)' : 'scaleY(-1)');
      commit();
    },
    onShape: () => toggleShapePopover(),
  });
  (options.toolbarHost ?? utilHost).appendChild(toolbar.container);

  // Every dial step starts from where the drag began, so rounding never builds up.
  let dialBase: { geometry: CropGeometry; focus: Rect } | undefined;
  const dialStart = (): { geometry: CropGeometry; focus: Rect } => {
    dialBase ??= { geometry: read(), focus };
    return dialBase;
  };
  const panel = buildCropDialPanel({
    angle: rotate.get().freeAngle,
    scale: cropScale(store.get()),
    onAngle: (degrees) => {
      const base = dialStart();
      const next = straightenCrop(base.geometry, source, degrees);
      write(next, scaleRect(base.focus, base.geometry.crop.imageSize, next.crop.imageSize));
    },
    onScale: (percent) => {
      const base = dialStart();
      const crop = setCropScale(base.geometry.crop, percent);
      write({ ...base.geometry, crop }, crop.rect);
    },
    onCommit: () => {
      dialBase = undefined;
      commit();
    },
  });
  utilHost.appendChild(panel.container);

  let shapePopover: NestedModalHandle | undefined;
  function toggleShapePopover(): void {
    if (shapePopover) {
      shapePopover.close();
      return;
    }
    shapePopover = openShapePopover({
      host: utilHost.closest<HTMLElement>('.pintura-editor') ?? utilHost,
      anchor: toolbar.shapeButton,
      store,
      presets: options.presets,
      presetFilter: options.presetFilter,
      onPreset: (index) => {
        const crop = applyPresetByIndex(store.get(), index);
        write({ ...read(), crop }, focus);
        moveFocus(crop.rect);
        commit();
      },
      onRect: (rect) => {
        const { imageSize } = store.get();
        const next = clampRectInside(rect, { x: 0, y: 0, ...imageSize });
        store.set({ rect: next });
        moveFocus(next);
        commit();
      },
      onClose: () => {
        shapePopover = undefined;
      },
    });
  }

  // Exact previews by flip state, for images whose text or stickers a plain mirror would reverse.
  const flipPreviews = new Map<string, SourceImage | null>();
  function flippedSource(): { image: SourceImage; flip: FlipState } {
    const state = flip.get();
    if (!previewCommit || isFlipNoOp(state)) return { image: source, flip: state };
    const key = `${state.horizontal}|${state.vertical}`;
    const exact = flipPreviews.get(key);
    if (exact) return { image: exact, flip: NO_FLIP };
    if (exact === undefined) {
      flipPreviews.set(key, null);
      previewCommit(state).then(
        (image) => {
          flipPreviews.set(key, image);
          if (image) schedulePaint();
        },
        () => {}, // The plain mirror stays on screen; the save reports any real failure.
      );
    }
    return { image: source, flip: state };
  }

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };

  function paint(): void {
    const { width, height } = stage.container.getBoundingClientRect();
    if (width <= 0 || height <= 0) return;
    const size = { width, height };
    const { rect, imageSize } = store.get();
    viewport = focusedViewport(size, focus, imageSize, controller);
    const shown = flippedSource();
    paintTransformed(stage.imageCanvas, size, shown.image, viewport, shown.flip, rotate.get());
    if (controller) controller.shown = rectImageToDisplay(rect, viewport);
    renderOverlayCanvas(stage.overlayCanvas, rect, width, height, viewport);
    positionHandles({
      cropRectImage: rect,
      viewport,
      cornerAnchors: stage.cornerAnchors,
      edgeHandles: stage.handles,
      bodyHitArea: stage.bodyHitArea,
    });
    recenter.hidden = dragging || moving || isCentred(focus, rect, viewport.scale);
    recenter.style.left = `${viewport.displayRect.x + (rect.x + rect.width / 2) * viewport.scale}px`;
    recenter.style.top = `${viewport.displayRect.y + (rect.y + rect.height / 2) * viewport.scale}px`;
  }

  let paintScheduled = false;
  function schedulePaint(): void {
    if (paintScheduled) return;
    paintScheduled = true;
    requestAnimationFrame(() => {
      paintScheduled = false;
      if (!destroyed) paint();
    });
  }

  /** Slide the view until `to` fills the stage. */
  function moveFocus(to: Rect): void {
    const from = focus;
    controller?.resetPan();
    if (reducedMotion()) {
      focus = to;
      schedulePaint();
      return;
    }
    const move = ++moveCount;
    const startedAt = performance.now();
    let last = from;
    moving = true;
    const step = (now: number): void => {
      if (move !== moveCount) return;
      // Any other change to the view wins over the animation.
      if (destroyed || focus !== last) {
        moving = false;
        return;
      }
      const t = Math.min(1, Math.max(0, (now - startedAt) / MOVE_MS));
      last = t === 1 ? to : mixRects(from, to, 1 - (1 - t) ** 3);
      focus = last;
      moving = t < 1;
      paint();
      if (moving) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  recenter.addEventListener('click', () => moveFocus(store.get().rect));

  paint();

  const resizeObserver = new ResizeObserver(paint);
  resizeObserver.observe(stage.container);
  const unsubscribeViewport = controller?.subscribe(schedulePaint);
  const unsubscribeFlip = flip.subscribe(schedulePaint);
  const syncPanel = (): void =>
    panel.sync({ angle: rotate.get().freeAngle, scale: cropScale(store.get()) });
  const unsubscribeRotate = rotate.subscribe(() => {
    syncPanel();
    schedulePaint();
  });
  const unsubscribe = store.subscribe((next, previous) => {
    if (rectsEqual(next.rect, previous.rect)) return;
    syncPanel();
    schedulePaint();
  });

  const interactions = bindCropInteractions(
    {
      stageElement: stage.container,
      handles: stage.handles,
      bodyHitArea: stage.bodyHitArea,
    },
    store,
    {
      getViewport: () => viewport,
      onDragChange: (active) => {
        dragging = active;
        schedulePaint();
      },
      // Dragging the picture slides it under a still frame, so the view follows the crop.
      onTranslate: (dx, dy) => {
        focus = { ...focus, x: focus.x + dx, y: focus.y + dy };
      },
      onCommit: commit,
    },
  );

  return {
    destroy() {
      destroyed = true;
      shapePopover?.close();
      interactions.destroy();
      unsubscribe();
      unsubscribeFlip();
      unsubscribeRotate();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      stage.container.remove();
      toolbar.container.remove();
      panel.container.remove();
    },
  };
}

function isCentred(focus: Rect, rect: Rect, scale: number): boolean {
  const off = Math.max(
    Math.abs(focus.x - rect.x),
    Math.abs(focus.y - rect.y),
    Math.abs(focus.width - rect.width),
    Math.abs(focus.height - rect.height),
  );
  return off * scale < 2;
}

function mixRects(a: Rect, b: Rect, t: number): Rect {
  const mix = (from: number, to: number): number => from + (to - from) * t;
  return {
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    width: mix(a.width, b.width),
    height: mix(a.height, b.height),
  };
}
