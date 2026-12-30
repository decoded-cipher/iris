/** The Annotate screen: the picture with its drawings, and the panel of tools under it. */

import {
  type AnnotateState,
  addShape,
  createCenteredShape,
  type FontChoice,
  isKeyboardPlaceableKind,
  type LaterEdits,
  mintShapeId,
  onStickerImageReady,
  type Point,
  pointDisplayToImage,
  type Rect,
  replaceShape,
  replaceShapes,
  type Shape,
  type SourceImage,
  type Store,
  type StylePalette,
  selectedShapeOf,
  selectedShapesOf,
  setActiveTool,
  setStyle,
  type UtilityHandle,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { type StageView, spreadPicture } from '../../canvas/picture-spread.js';
import { matchColors, stagePadding } from '../../canvas/preview-canvas.js';
import { clientToElement, shownScale } from '../../dom/layout-box.js';
import { attachPointerDrag } from '../../dom/pointer-drag.js';
import { buildPositionPopover } from '../../dom/position-popover.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import { buildCoordInputs } from './coord-inputs.js';
import { requestAnnotateFonts, watchFonts } from './fonts-loader.js';
import { startMarqueeGesture } from './marquee.js';
import { buildAnnotatePanel } from './panel.js';
import { buildPathTool, draftPathOf } from './path-tool.js';
import { buildPress } from './press.js';
import { paintImageLayer, paintLiveLayer, paintMarqueeLayer, paintShapesLayer } from './render.js';
import { buildSelectionLayer } from './selection.js';
import { attachShapeKeyboard } from './shape-keyboard.js';
import { buildShapeToolbar } from './shape-toolbar.js';
import { buildSnapping } from './snapping.js';
import { buildAnnotateStage } from './stage.js';
import { fieldsFor, restyleShape, styleOfShape } from './style-fields.js';
import { buildPictureTaker } from './take-picture.js';
import { ANNOTATE_TEXT } from './text.js';
import { buildTextSession } from './text-session.js';
import type { ToolGestureContext } from './tools.js';

export interface MountAnnotateOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<AnnotateState>;
  readonly fonts?: readonly FontChoice[] | undefined;
  /** Editor-level zoom + pan controller. Optional in jsdom tests. */
  readonly viewport?: ViewportController;
  readonly later?: LaterEdits | undefined;
  /** Called after each change. `merge` joins this step to the last one with the same name. */
  readonly onCommit?: (merge?: string) => void;
  /** Say something to screen readers when focus doesn't move, such as a cleared selection. */
  readonly onAnnounce?: (message: string) => void;
}

export type MountAnnotateHandle = UtilityHandle;

export function mountAnnotateUtility(options: MountAnnotateOptions): MountAnnotateHandle {
  const { kit, stageHost, utilHost, source, store, viewport: controller } = options;
  const words = kit.text(ANNOTATE_TEXT);
  const choices = kit.choices.annotate;
  const commit = options.onCommit ?? (() => {});
  const announce = options.onAnnounce ?? (() => {});
  const unit = store.get().unit ?? 1;

  const stage = buildAnnotateStage(kit);
  stageHost.appendChild(stage.container);
  const { imageCanvas, shapesCanvas, liveCanvas } = stage;
  const canvases = [imageCanvas, shapesCanvas, liveCanvas];
  matchColors(imageCanvas, source);
  const spread = spreadPicture(stageHost, stage.container, canvases, controller);

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };
  let view: StageView | undefined;

  function recomputeViewport(): void {
    view = spread.measure(source);
    if (view) viewport = view.viewport;
  }

  function paintShapes(): void {
    if (view) paintShapesLayer(shapesCanvas, source, store.get().shapes, view, options.later);
  }
  function setLiveShape(shape: Shape | null): void {
    if (view) paintLiveLayer(liveCanvas, shape, view);
  }
  function setMarquee(marquee: Rect | null): void {
    if (view) paintMarqueeLayer(liveCanvas, marquee, view);
  }

  function paintAll(): void {
    if (view) paintImageLayer(imageCanvas, source, view);
    paintShapes();
    updateSelection(store.get());
    // Opening a text can resize the stage, and the field has to move with the picture.
    text.sync();
  }

  function updateSelection(state: AnnotateState): void {
    // Handles would sit in the way of writing, and of the next point of an open path.
    const busy = text.editingId !== null || draftPathOf(state) !== null;
    const shapes = busy ? [] : selectedShapesOf(state);
    shapeToolbar.update(shapes, selectionLayer.update(shapes, viewport));
  }

  function toImageSpace(point: { clientX: number; clientY: number }): Point {
    const stagePoint = clientToElement(stage.container, point.clientX, point.clientY);
    return pointDisplayToImage(stagePoint, viewport);
  }

  const toolContext: ToolGestureContext = {
    store,
    toImageSpace,
    setLiveShape,
    commit,
    getScale: () => viewport.scale,
    snap: choices.snap
      ? buildSnapping({ stage: stage.container, store, getViewport: () => viewport })
      : undefined,
  };

  /** By this much on the page. Not where all of it is in view: it would jump there once zoomed. */
  function panBy(dx: number, dy: number): void {
    if (!view) return;
    const { stage: size, whole } = view;
    const free = stagePadding(size);
    const scale = shownScale(stage.container);
    controller?.panBy(
      whole.width > size.width - free.x * 2 ? dx / scale.x : 0,
      whole.height > size.height - free.y * 2 ? dy / scale.y : 0,
    );
  }

  const selectionLayer = buildSelectionLayer(kit, stage.handlesLayer, toolContext, () =>
    updateSelection(store.get()),
  );
  const pathTool = buildPathTool({
    ctx: toolContext,
    hitArea: stage.hitArea,
    getScale: () => viewport.scale,
    onFinish() {
      updateSelection(store.get());
      announce(words.pathFinished);
    },
  });
  const text = buildTextSession({
    kit,
    stage: stage.container,
    overlay: stage.textOverlay,
    store,
    getViewport: () => viewport,
    onStyle: (change) => applyStyle(change, true),
    commit,
    onChange: () => updateSelection(store.get()),
  });
  const shapeToolbar = buildShapeToolbar({
    kit,
    stage: stage.container,
    store,
    commit,
    announce,
    onPosition: (anchor) => positionPopover.open(anchor, true),
    onEditText: (shape) => text.open(shape),
    moveFocusOut: () =>
      panel.toolButtons.get(store.get().activeTool)?.focus({ preventScroll: true }),
  });

  const removeHitDrag = attachPointerDrag(
    stage.hitArea,
    buildPress({
      ctx: toolContext,
      newText: words.newText,
      pathTool,
      text,
      clickToAddText: choices.clickToAddText,
      panBy,
      startMarquee: (event) => startMarqueeGesture(toolContext, event, setMarquee),
    }),
  );

  /** The keyboard's way to place a shape: a default one at the centre, selected. */
  function insertDefaultAtCenter(viaKeyboard: boolean): void {
    const state = store.get();
    const tool = state.activeTool;
    if (!isKeyboardPlaceableKind(tool)) return;
    const { id, nextShapeNumber } = mintShapeId(state);
    const shape = createCenteredShape(tool, {
      imageSize: { width: source.width, height: source.height },
      style: state.currentStyle,
      id,
    });
    store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
    if (shape.kind === 'text') {
      text.open(shape);
      announce(words.textPlaced);
      return;
    }
    commit();
    announce(fillIn(kit.text(SELECTION_TEXT).placed, { name: words[tool] }));
    if (viaKeyboard) positionPopover.open(shapeToolbar.positionButton, true);
  }

  /** Change the selected drawings, and what the next one starts with. */
  function applyStyle(change: Partial<StylePalette>, done: boolean): void {
    store.update((current) => {
      const selected = selectedShapesOf(current);
      const { arrowStart, arrowEnd, ...rest } = change;
      // Ends given to one line are not meant for the next arrow.
      const isForNext = selected.length === 0 || current.activeTool === 'arrow';
      return replaceShapes(
        setStyle(current, isForNext ? change : rest),
        selected.map((shape) => restyleShape(shape, change)),
      );
    });
    text.sync();
    if (done) commit();
  }

  function syncPanel(state: AnnotateState): void {
    const selected = selectedShapesOf(state);
    // Of several, the topmost one's.
    const top = selected.at(-1);
    const style = top ? styleOfShape(top, state.currentStyle) : state.currentStyle;
    panel.show(fieldsFor(state.activeTool, selected), style);
    syncCursor(state);
  }

  /** Show how thick the next stroke will be. */
  function syncCursor({ activeTool, currentStyle }: AnnotateState): void {
    const size = Math.round(currentStyle.strokeWidth * viewport.scale);
    // Browsers ignore a cursor larger than 128 pixels.
    const isBrush = activeTool === 'freehand' && size >= 10 && size <= 124;
    stage.hitArea.style.cursor = isBrush ? ringCursor(size) : '';
  }

  const coordInputs = buildCoordInputs({
    kit,
    unit,
    onShapeChanged: (shape) => {
      store.update((current) => replaceShape(current, shape));
      commit();
    },
  });
  const positionPopover = buildPositionPopover(kit, coordInputs.container);

  const initialState = store.get();
  const panel = buildAnnotatePanel({
    kit,
    initialTool: initialState.activeTool,
    unit,
    fontPercent: (source.width + source.height) / 100,
    fonts: options.fonts,
    onSelectTool: (tool) => {
      pathTool.finish();
      store.update((current) => setActiveTool(current, tool));
      if (choices.addOnSelect) insertDefaultAtCenter(false);
    },
    onStyle: applyStyle,
    onInsertAtCenter: insertDefaultAtCenter,
  });
  utilHost.appendChild(panel.container);
  panel.revealActiveTool();

  // Not before text is used: until then nothing is fetched from the font service. A web
  // font arrives late with other measurements, so everything around the text is redrawn.
  let stopFontWatch: (() => void) | undefined;
  function loadFontsFor(state: AnnotateState): void {
    if (stopFontWatch) return;
    if (state.activeTool !== 'text' && !state.shapes.some(({ kind }) => kind === 'text')) return;
    if (!options.fonts) void requestAnnotateFonts();
    stopFontWatch = watchFonts(() => {
      paintShapes();
      updateSelection(store.get());
      text.sync();
    });
  }
  loadFontsFor(initialState);
  coordInputs.updateForShape(selectedShapeOf(initialState));
  // Drives the cursor for each tool (see annotate.css).
  stage.container.dataset.tool = initialState.activeTool;

  function refresh(): void {
    recomputeViewport();
    paintAll();
    syncCursor(store.get());
  }
  refresh();
  syncPanel(initialState);
  const resizeObserver = new ResizeObserver(refresh);
  resizeObserver.observe(stage.container);

  // One repaint a frame, however many zoom and pan events arrive.
  let refreshScheduled = false;
  const unsubscribeViewport = controller?.subscribe(() => {
    if (refreshScheduled) return;
    refreshScheduled = true;
    requestAnimationFrame(() => {
      refreshScheduled = false;
      refresh();
    });
  });

  const unsubscribe = store.subscribe((next, previous) => {
    const shapesChanged = next.shapes !== previous.shapes;
    const selectionChanged = next.selectedIds !== previous.selectedIds;
    if (shapesChanged) paintShapes();
    if (selectionChanged && !selectedShapeOf(next)) positionPopover.close();
    if (next.activeTool !== previous.activeTool) {
      loadFontsFor(next);
      panel.setActiveTool(next.activeTool);
      stage.container.dataset.tool = next.activeTool;
    }
    syncPanel(next);
    updateSelection(next);
    if (selectionChanged || shapesChanged) coordInputs.updateForShape(selectedShapeOf(next));
  });

  // After the path tool's own handler, so Esc and Enter finish an open path first.
  const detachKeyboard = attachShapeKeyboard({
    kit,
    stage: stage.container,
    store,
    commit,
    announce,
  });
  const stopStickerWatch = onStickerImageReady(paintShapes);

  return {
    takePicture: buildPictureTaker({
      kit,
      store,
      toImageSpace,
      onAdd() {
        text.finish();
        pathTool.finish();
      },
      commit,
      announce,
    }),
    destroy() {
      detachKeyboard();
      stopStickerWatch();
      stopFontWatch?.();
      removeHitDrag();
      unsubscribe();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      positionPopover.close();
      panel.closePopovers();
      coordInputs.destroy();
      text.destroy();
      pathTool.destroy();
      shapeToolbar.destroy();
      selectionLayer.destroy();
      spread.remove();
      stage.container.remove();
      panel.container.remove();
    },
  };
}

function ringCursor(size: number): string {
  const box = size + 4;
  const middle = box / 2;
  const ring = (stroke: string, width: number): string =>
    `<circle cx='${middle}' cy='${middle}' r='${size / 2}' stroke='${stroke}' stroke-width='${width}'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${box}' height='${box}' fill='none'>${ring('#000', 2.5)}${ring('#fff', 1)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${middle} ${middle}, crosshair`;
}
