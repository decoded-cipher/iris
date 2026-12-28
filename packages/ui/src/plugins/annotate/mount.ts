/**
 * Mount the annotation plugin's stage UI and wire up:
 *   - the three layered canvases (image / shapes / live);
 *   - the bottom panel (tool toolbar + style controls);
 *   - pointer dispatch (drawing tools vs select tool);
 *   - selection handles + per-handle resize gestures;
 *   - the inline text editor;
 *   - keyboard shortcuts (Delete/Backspace to remove the selected
 *     shape; Esc to deselect).
 *
 * The mount keeps two pieces of derived state at module scope:
 *
 *   - `viewport` — where the picture sits on the stage. Recomputed on every
 *     stage resize.
 *   - `liveShape` — the in-progress shape during a draw or move
 *     gesture. `null` when no gesture is active.
 */

import {
  type AnnotateState,
  type AnnotateTool,
  type ArrowEnd,
  addShape,
  boundingBoxOf,
  createCenteredShape,
  deleteShape,
  isKeyboardPlaceableKind,
  type KeyboardPlaceableKind,
  mintShapeId,
  onStickerImageReady,
  type Point,
  pickShape,
  pointDisplayToImage,
  replaceShape,
  type Shape,
  type SourceImage,
  type Store,
  type StylePalette,
  selectShape,
  setActiveTool,
  setStyle,
  type TextShape,
  translateShape,
  type Viewport,
  type ViewportController,
} from 'iris-editor-core';
import { stageViewport } from '../../canvas/preview-canvas.js';
import {
  attachPointerDrag,
  clientToElement,
  type DragHandlers,
  pickReach,
} from '../../dom/pointer-drag.js';
import { buildPositionPopover } from '../../dom/position-popover.js';
import { buildCoordInputs } from './coord-inputs.js';
import { startEraseGesture } from './eraser.js';
import { ensureAnnotateFontsLoaded } from './fonts-loader.js';
import { type AnnotatePanel, buildAnnotatePanel } from './panel.js';
import { buildPathTool, draftPathOf } from './path-tool.js';
import { paintImageLayer, paintLiveLayer, paintMarqueeLayer, paintShapesLayer } from './render.js';
import { buildSelectionLayer, selectedShapeOf } from './selection.js';
import { attachShapeKeyboard } from './shape-keyboard.js';
import { buildShapeToolbar } from './shape-toolbar.js';
import { buildAnnotateStage } from './stage.js';
import { buildTextEditor } from './text-editor.js';
import {
  CLICK_SLOP,
  onScreen,
  startArrowGesture,
  startBodyMoveGesture,
  startEllipseGesture,
  startFreehandGesture,
  startRectGesture,
  type ToolGestureContext,
} from './tools.js';

export interface MountAnnotateOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<AnnotateState>;
  /** Editor-level zoom + pan controller. Optional in jsdom tests. */
  readonly viewport?: ViewportController;
  /** Called after each user-meaningful annotation mutation. */
  /** `merge` joins this step to the last one with the same name. */
  readonly onCommit?: (merge?: string) => void;
  /**
   * Optional live-region announcer. The annotate plugin
   * uses it for state changes that don't move keyboard focus —
   * notably Esc-deselect, where the screen reader would otherwise
   * have no cue that the selection went away.
   */
  readonly onAnnounce?: (message: string) => void;
}

export interface MountAnnotateHandle {
  destroy(): void;
}

export function mountAnnotateUtility(options: MountAnnotateOptions): MountAnnotateHandle {
  const { stageHost, utilHost, source, store, viewport: controller } = options;
  const commit = options.onCommit ?? (() => {});
  const announce = options.onAnnounce ?? (() => {});
  const unit = store.get().unit ?? 1;

  const stage = buildAnnotateStage();
  stageHost.appendChild(stage.container);

  let viewport: Viewport = { scale: 0, displayRect: { x: 0, y: 0, width: 0, height: 0 } };
  let liveShape: Shape | null = null;
  let liveMarquee: { x: number; y: number; width: number; height: number } | null = null;

  function recomputeViewport(): void {
    const rect = stage.container.getBoundingClientRect();
    const imageSize = { width: source.width, height: source.height };
    viewport = stageViewport(rect, imageSize, controller);
  }

  function paintAll(): void {
    const rect = stage.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    paintImageLayer(stage.imageCanvas, source, rect.width, rect.height, viewport);
    paintShapesLayer(
      stage.shapesCanvas,
      source,
      store.get().shapes,
      rect.width,
      rect.height,
      viewport,
    );
    paintLiveLayer(stage.liveCanvas, liveShape, rect.width, rect.height, viewport);
    updateSelection(store.get());
    repositionOpenEditor();
  }

  /**
   * Keep the open text editor's overlay aligned with the SAME `viewport` the
   * canvas just painted with. Activating the text tool grows the panel (the
   * font/size/style row), which shrinks the stage and recomputes the viewport
   * scale; without this, the editor would keep the scale captured at open time
   * while the canvas repaints at the new scale — the caret and the painted
   * glyphs would drift apart.
   */
  function repositionOpenEditor(): void {
    if (editingTextId === null) return;
    const editing = store.get().shapes.find((s) => s.id === editingTextId);
    if (editing?.kind === 'text') textEditor.restyle(editing, viewport);
  }

  /**
   * The selected shape to draw handles for, or `null` while the text editor is
   * open — the editing text shows its own glyphs on the canvas (the editor
   * overlay is transparent), and we don't want a handle frame around it.
   */
  function shapeForHandles(state: AnnotateState): Shape | null {
    // Handles would sit in the way of the next point while a path is open.
    if (editingTextId !== null || draftPathOf(state)) return null;
    return selectedShapeOf(state);
  }

  function updateSelection(state: AnnotateState): void {
    const shape = shapeForHandles(state);
    selectionLayer.update(shape, viewport);
    shapeToolbar.update(shape, viewport);
  }

  function paintShapes(): void {
    const rect = stage.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    paintShapesLayer(
      stage.shapesCanvas,
      source,
      store.get().shapes,
      rect.width,
      rect.height,
      viewport,
    );
  }

  function paintLive(): void {
    const rect = stage.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (liveMarquee !== null) {
      paintMarqueeLayer(stage.liveCanvas, liveMarquee, rect.width, rect.height, viewport);
    } else {
      paintLiveLayer(stage.liveCanvas, liveShape, rect.width, rect.height, viewport);
    }
  }

  function setLiveShape(shape: Shape | null): void {
    liveShape = shape;
    liveMarquee = null;
    paintLive();
  }

  function setLiveMarquee(
    rect: { x: number; y: number; width: number; height: number } | null,
  ): void {
    liveMarquee = rect;
    liveShape = null;
    paintLive();
  }

  // Project a raw client-space pointer to the source's
  // image-space pixels. Used by every gesture factory.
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
  };

  // ----- Selection layer (handles + per-handle resize) -----
  const selectionLayer = buildSelectionLayer({
    host: stage.handlesLayer,
    stageElement: stage.container,
    toolContext,
    getViewport: () => viewport,
  });

  const shapeToolbar = buildShapeToolbar({
    stage: stage.container,
    store,
    commit,
    announce,
    onPosition: (anchor) => positionPopover.open(anchor, true),
    moveFocusOut: () => panel.toolButtons.get(store.get().activeTool)?.focus(),
  });

  const pathTool = buildPathTool({
    ctx: toolContext,
    hitArea: stage.hitArea,
    getScale: () => viewport.scale,
    onFinish: () => updateSelection(store.get()),
    announce,
  });

  // ----- Inline text editor -----
  // Id of the text shape currently open in the inline editor, or null. While
  // editing, that shape is NOT painted on the shapes canvas and its selection
  // handles are suppressed — so the only thing the user sees is the editor
  // itself (one box, WYSIWYG), not the editor stacked over the painted text.
  let editingTextId: string | null = null;
  const textEditor = buildTextEditor({
    host: stage.textOverlay,
    onInput: (text) => {
      const selected = selectedShapeOf(store.get());
      if (selected?.kind !== 'text') return;
      store.update((current) => replaceShape(current, { ...selected, text }));
    },
    onCommit: () => {
      const selected = selectedShapeOf(store.get());
      editingTextId = null;
      textEditor.close();
      // Drop the text shape entirely if the user committed an empty
      // string — a blank text shape has no representation.
      if (selected?.kind === 'text' && selected.text.trim().length === 0) {
        store.update((current) => deleteShape(current, selected.id));
      }
      commit();
      // Switch back to select so subsequent clicks pick existing
      // shapes rather than spawning a fresh empty text.
      store.update((current) => setActiveTool(current, 'select'));
    },
  });

  // ----- Pointer dispatch on the hit area -----
  const removeHitDrag = attachPointerDrag(stage.hitArea, (event) => {
    const state = store.get();
    switch (state.activeTool) {
      case 'select':
        return startSelectGesture(state, event);
      case 'rect':
        return startRectGesture(toolContext, event);
      case 'ellipse':
        return startEllipseGesture(toolContext, event);
      case 'arrow':
      case 'line':
        return startArrowGesture(toolContext, event, state.activeTool);
      case 'path':
        return pathTool.start(event);
      case 'eraser':
        return startEraseGesture(toolContext, event, viewport.scale);
      case 'freehand':
        return startFreehandGesture(toolContext, event, { kind: 'freehand' });
      case 'highlight':
        return startFreehandGesture(toolContext, event, { kind: 'highlight' });
      case 'text': {
        // Text doesn't use the drag pipeline — handle it inline.
        startTextGesture(event);
        return null;
      }
      default:
        return null;
    }
  });

  function startSelectGesture(state: AnnotateState, event: PointerEvent): DragHandlers | null {
    const image = toImageSpace(event);
    const picked = pickShape(state.shapes, image, onScreen(toolContext, pickReach(event)));
    if (!picked) {
      // Empty space → start a marquee. The marquee renders as a
      // dashed rectangle on the live canvas; on commit, it picks
      // the topmost shape whose bounding box intersects the
      // marquee. A no-move tap (start === end) deselects.
      return startMarqueeGesture(event);
    }
    // If the picked shape is already selected, drag it. Otherwise
    // select it first; the same drag continues through the move. The select
    // tool only selects/moves — it never enters text edit. Re-editing a text
    // shape is done with the Text tool (click it to reopen the editor).
    if (state.selectedId !== picked.id) {
      store.update((current) => selectShape(current, picked.id));
    }
    return startBodyMoveGesture(toolContext, event, picked.id, picked, translateShape, (next) =>
      store.update((current) => replaceShape(current, next)),
    );
  }

  function startMarqueeGesture(event: PointerEvent): DragHandlers {
    const startImage = toImageSpace(event);
    let lastImage = startImage;
    return {
      onMove(point) {
        lastImage = toImageSpace(point);
        setLiveMarquee({
          x: startImage.x,
          y: startImage.y,
          width: lastImage.x - startImage.x,
          height: lastImage.y - startImage.y,
        });
      },
      onCommit() {
        setLiveMarquee(null);
        // No-move click: just deselect.
        const dx = lastImage.x - startImage.x;
        const dy = lastImage.y - startImage.y;
        if (Math.hypot(dx, dy) < onScreen(toolContext, CLICK_SLOP)) {
          store.update((current) => selectShape(current, null));
          return;
        }
        const marquee = normaliseExtent({
          x: startImage.x,
          y: startImage.y,
          width: dx,
          height: dy,
        });
        const hit = topmostShapeIntersectingMarquee(store.get().shapes, marquee);
        store.update((current) => selectShape(current, hit?.id ?? null));
      },
      onCancel() {
        setLiveMarquee(null);
      },
    };
  }

  function startTextGesture(event: PointerEvent): void {
    const state = store.get();
    const image = toImageSpace(event);
    // Clicking an existing text box re-opens its editor instead of spawning a
    // new one — so the text tool both creates and edits, and a click never
    // stacks a second box on top of an existing one.
    const picked = pickShape(state.shapes, image, onScreen(toolContext, pickReach(event)));
    if (picked?.kind === 'text') {
      if (state.selectedId !== picked.id) {
        store.update((current) => selectShape(current, picked.id));
      }
      openTextEditor(picked);
      return;
    }
    const { id, nextShapeNumber } = mintShapeId(state);
    const shape: TextShape = {
      id,
      kind: 'text',
      x: image.x,
      y: image.y,
      text: '',
      fontSize: state.currentStyle.fontSize,
      color: state.currentStyle.color,
      textAlign: state.currentStyle.textAlign,
      fontFamily: state.currentStyle.fontFamily,
      fontWeight: state.currentStyle.fontWeight,
      fontStyle: state.currentStyle.fontStyle,
    };
    store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
    // The shape is selected by `addShape`; open the editor on it.
    openTextEditor(shape);
  }

  /**
   * Open the transparent input overlay on a text shape and suppress the
   * selection handles while editing. The shape keeps rendering on the canvas
   * (the overlay's own text is transparent), so the glyphs you edit are the
   * same ones that bake — no jump on commit.
   */
  function openTextEditor(shape: TextShape): void {
    editingTextId = shape.id;
    textEditor.open(shape, viewport, source);
    updateSelection(store.get());
  }

  /**
   * Place the active drawing tool's default-sized shape at image
   * centre and select it. The keyboard-only equivalent of dragging a
   * shape onto the canvas. For the text tool
   * the inline editor opens immediately so the keyboard user can
   * type without further navigation; the text-overlay div is
   * already in the focus trap, so the editor receives focus
   * naturally. For rect / ellipse / arrow the shape is selected and
   * the coordinate inputs become available below the style row.
   */
  function insertDefaultAtCenter(viaKeyboard: boolean): void {
    const state = store.get();
    const tool: AnnotateTool = state.activeTool;
    if (tool === 'select' || !isKeyboardPlaceableKind(tool)) return;
    const { id, nextShapeNumber } = mintShapeId(state);
    const shape = createCenteredShape(tool, {
      imageSize: { width: source.width, height: source.height },
      style: state.currentStyle,
      id,
    });
    store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
    if (tool === 'text' || shape.kind === 'text') {
      if (shape.kind !== 'text') return;
      // Open the inline editor immediately so the user can start
      // typing. Without this the user would have to find another
      // affordance to enter the text — defeats the point.
      openTextEditor(shape);
      announce('Text annotation placed at centre. Type to enter text.');
      return;
    }
    commit();
    announce(`${labelForTool(tool)} placed at centre. Move it with the arrow keys.`);
    if (viaKeyboard) positionPopover.open(shapeToolbar.positionButton, true);
  }

  /** The selected shape if it's a text shape, else `undefined`. */
  function selectedTextShape(): TextShape | undefined {
    const selected = selectedShapeOf(store.get());
    return selected?.kind === 'text' ? selected : undefined;
  }

  /**
   * Reflect the active tool / selection in the panel's per-mode controls. Text
   * mode reveals the font row; a selected emoji or sticker hides the colour +
   * stroke controls. When a text shape is selected, the controls mirror that
   * shape's attributes; otherwise they reflect the current style for new shapes.
   */
  function syncToolControls(state: AnnotateState): void {
    const selected = state.selectedId
      ? state.shapes.find((s) => s.id === state.selectedId)
      : undefined;
    const selectedText = selected?.kind === 'text' ? selected : undefined;
    const showText = state.activeTool === 'text' || selectedText !== undefined;
    // Emoji and stickers carry their own colours, so both hide the colour row.
    const showEmoji = selected?.kind === 'emoji' || selected?.kind === 'sticker';
    panel.setControlsMode({ text: showText, emoji: showEmoji });
    if (state.activeTool === 'eraser') panel.setHint('Drag over a drawing to erase it');
    else if (state.activeTool === 'select' && !selected)
      panel.setHint('Select a drawing to edit it');
    else panel.setHint(null);
    showStyle(state, selected ? styleOfShape(selected, state.currentStyle) : state.currentStyle);
  }

  const highlighting = (state: AnnotateState): boolean =>
    state.activeTool === 'highlight' || selectedShapeOf(state)?.kind === 'highlight';

  /** Fill in the panel: its sizes are in drawing units, and Highlight has a colour of its own. */
  function showStyle(state: AnnotateState, style: StylePalette): void {
    panel.setStyle({
      ...style,
      color: highlighting(state) ? style.highlightColor : style.color,
      strokeWidth: Math.round(style.strokeWidth / unit),
      fontSize: Math.round(style.fontSize / unit),
    });
  }

  /** Show the ends of the selected line or arrow, or of the next one to be drawn. */
  function syncArrowEnds(state: AnnotateState): void {
    const selected = selectedShapeOf(state);
    if (selected?.kind === 'arrow') {
      panel.setArrowEnds({ start: selected.startCap ?? 'none', end: selected.endCap ?? 'arrow' });
    } else if (state.activeTool === 'arrow' && !selected) {
      const { arrowStart, arrowEnd } = state.currentStyle;
      panel.setArrowEnds({ start: arrowStart, end: arrowEnd });
    } else {
      panel.setArrowEnds(null);
    }
  }

  function applyStrokeWidth(width: number): void {
    store.update((current) => {
      const next = setStyle(current, { strokeWidth: width });
      const selected = selectedShapeOf(current);
      return selected ? replaceShape(next, applyStrokeWidthToShape(selected, width)) : next;
    });
  }

  function applyArrowEnd(side: 'start' | 'end', value: ArrowEnd): void {
    store.update((current) => {
      // Editing an existing line shouldn't change what the Arrow tool draws next.
      const next =
        current.activeTool === 'arrow'
          ? setStyle(current, side === 'start' ? { arrowStart: value } : { arrowEnd: value })
          : current;
      const selected = selectedShapeOf(current);
      if (selected?.kind !== 'arrow') return next;
      return replaceShape(next, {
        ...selected,
        ...(side === 'start' ? { startCap: value } : { endCap: value }),
      });
    });
    commit();
  }

  /**
   * Apply a text-attribute change to the panel's `currentStyle` (so the next
   * new text inherits it) and, if a text shape is selected, to that shape.
   * Mirrors the color/stroke flow.
   */
  function applyTextStyle(
    partial: Partial<
      Pick<TextShape, 'fontFamily' | 'fontSize' | 'fontWeight' | 'fontStyle' | 'textAlign'>
    >,
  ): void {
    store.update((current) => {
      let next = setStyle(current, partial);
      const selected = selectedShapeOf(current);
      if (selected?.kind === 'text') {
        next = replaceShape(next, { ...selected, ...partial });
      }
      return next;
    });
    // If we're editing this text, re-render the live editor with the new
    // style so the change shows immediately (and the editor keeps focus —
    // the panel click didn't commit, per the editor's outside-click filter).
    const editing = selectedTextShape();
    if (editingTextId !== null && editing && editing.id === editingTextId) {
      textEditor.restyle(editing, viewport);
    }
    commit();
  }

  // ----- Exact position (keyboard and precise work) -----
  const coordInputs = buildCoordInputs({
    unit,
    onShapeChanged: (shape) => {
      store.update((current) => replaceShape(current, shape));
      commit();
    },
  });

  const positionPopover = buildPositionPopover(coordInputs.container);

  // ----- Panel -----
  const initialState = store.get();
  const panel: AnnotatePanel = buildAnnotatePanel({
    initialTool: initialState.activeTool,
    initialStyle: initialState.currentStyle,
    onSelectTool: (tool) => {
      pathTool.finish();
      store.update((current) => setActiveTool(current, tool));
    },
    onColorChange: (color) => {
      store.update((current) => {
        let next = setStyle(current, highlighting(current) ? { highlightColor: color } : { color });
        const selected = selectedShapeOf(current);
        if (selected) next = replaceShape(next, applyColorToShape(selected, color));
        return next;
      });
      commit();
    },
    onStrokeWidthPreview: (width) => applyStrokeWidth(width * unit),
    onStrokeWidthChange: (width) => {
      applyStrokeWidth(width * unit);
      commit();
    },
    onFontFamilyChange: (fontFamily) => applyTextStyle({ fontFamily }),
    onFontSizeChange: (fontSize) => applyTextStyle({ fontSize: fontSize * unit }),
    onToggleBold: () => {
      const current = selectedTextShape() ?? null;
      const base = current ? current.fontWeight : store.get().currentStyle.fontWeight;
      applyTextStyle({ fontWeight: base === 'bold' ? 'normal' : 'bold' });
    },
    onToggleItalic: () => {
      const current = selectedTextShape() ?? null;
      const base = current ? current.fontStyle : store.get().currentStyle.fontStyle;
      applyTextStyle({ fontStyle: base === 'italic' ? 'normal' : 'italic' });
    },
    onAlignChange: (textAlign) => applyTextStyle({ textAlign }),
    onArrowEndChange: applyArrowEnd,
    onInsertAtCenter: (viaKeyboard) => insertDefaultAtCenter(viaKeyboard),
  });
  utilHost.appendChild(panel.container);
  panel.revealActiveTool();
  // Load the annotation web fonts (idempotent; the page may have them already) and
  // repaint when faces arrive — a web font swaps in async with different
  // metrics, so without this the committed text renders with a fallback face
  // and only corrects (appears to "jump") on the next interaction.
  // Not before text is used: until then nothing is fetched from the font service.
  let stopFontWatch: (() => void) | undefined;
  function loadFontsFor(state: AnnotateState): void {
    if (stopFontWatch) return;
    if (state.activeTool !== 'text' && !state.shapes.some(({ kind }) => kind === 'text')) return;
    stopFontWatch = ensureAnnotateFontsLoaded(() => paintShapes());
  }
  loadFontsFor(initialState);
  coordInputs.updateForShape(selectedShapeOf(initialState));
  // Reflect the initial tool/selection in the per-mode control visibility.
  syncToolControls(initialState);
  syncArrowEnds(initialState);
  // Seed the per-tool hit-area cursor (see annotate.css).
  stage.container.dataset.tool = initialState.activeTool;

  // ----- Initial paint + observers -----
  recomputeViewport();
  paintAll();

  const resizeObserver = new ResizeObserver(() => {
    recomputeViewport();
    paintAll();
  });
  resizeObserver.observe(stage.container);

  // Repaint everything on viewport change. Selection handles +
  // text-editor position read from the same viewport so they pick up
  // zoom/pan automatically. RAF-coalesce a burst of emissions into one
  // paint per frame.
  let viewportRafScheduled = false;
  const unsubscribeViewport = controller?.subscribe(() => {
    if (viewportRafScheduled) return;
    viewportRafScheduled = true;
    requestAnimationFrame(() => {
      viewportRafScheduled = false;
      recomputeViewport();
      paintAll();
    });
  });

  // Repaint shapes + handles on store changes; keep panel in sync;
  // open/close the text editor when the selected text shape changes.
  let lastShapes = store.get().shapes;
  let lastSelected = store.get().selectedId;
  let lastTool = store.get().activeTool;
  let lastStyle = store.get().currentStyle;

  const unsubscribe = store.subscribe((next) => {
    const shapesChanged = next.shapes !== lastShapes;
    const selectionChanged = next.selectedId !== lastSelected;
    const toolChanged = next.activeTool !== lastTool;
    if (shapesChanged) {
      lastShapes = next.shapes;
      paintShapes();
    }
    if (selectionChanged) {
      lastSelected = next.selectedId;
      if (next.selectedId === null) positionPopover.close();
    }
    if (toolChanged) {
      lastTool = next.activeTool;
      loadFontsFor(next);
      panel.setActiveTool(next.activeTool);
      // Drives the per-tool hit-area cursor (see annotate.css): `select` →
      // default arrow, `text` → I-beam, others → crosshair.
      stage.container.dataset.tool = next.activeTool;
    }
    const styleChanged = next.currentStyle !== lastStyle;
    lastStyle = next.currentStyle;
    if (selectionChanged || toolChanged || styleChanged) {
      syncToolControls(next);
    }
    syncArrowEnds(next);
    updateSelection(next);
    // Keep the position fields in sync.
    // We update on either selection or geometry change so a pointer
    // drag updates the typed values too — the keyboard and pointer
    // paths see the same source of truth, in both directions.
    if (selectionChanged || shapesChanged) {
      coordInputs.updateForShape(selectedShapeOf(next));
    }
  });

  // After the path tool's own handler, so Esc and Enter finish an open path first.
  const detachKeyboard = attachShapeKeyboard({ store, commit, announce });
  // Stickers decode asynchronously; repaint once each image is ready.
  const stopStickerWatch = onStickerImageReady(paintShapes);

  return {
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
      textEditor.destroy();
      pathTool.destroy();
      shapeToolbar.destroy();
      selectionLayer.destroy();
      stage.container.remove();
      panel.container.remove();
    },
  };
}

/** The colours and sizes the panel shows for a selected drawing. */
function styleOfShape(shape: Shape, style: StylePalette): StylePalette {
  switch (shape.kind) {
    case 'text': {
      const { color, fontFamily, fontSize, fontWeight, fontStyle, textAlign } = shape;
      return { ...style, color, fontFamily, fontSize, fontWeight, fontStyle, textAlign };
    }
    case 'rect':
    case 'ellipse':
      return { ...style, color: shape.strokeColor, strokeWidth: shape.strokeWidth };
    case 'highlight':
      return { ...style, highlightColor: shape.color, strokeWidth: shape.strokeWidth };
    case 'arrow':
    case 'path':
    case 'freehand':
      return { ...style, color: shape.color, strokeWidth: shape.strokeWidth };
    case 'emoji':
    case 'sticker':
      return style;
  }
}

/**
 * Apply a colour change to an existing shape. Each shape kind has its
 * own colour-bearing field — text uses `color`, rect/ellipse use
 * `strokeColor` (and never overwrite `fillColor` from the style row),
 * arrow/freehand/highlight use `color`. This is the small price the
 * discriminated union charges us for cross-cutting style edits.
 */
function applyColorToShape(shape: Shape, color: string): Shape {
  switch (shape.kind) {
    case 'text':
      return { ...shape, color };
    case 'rect':
    case 'ellipse':
      return { ...shape, strokeColor: color };
    case 'arrow':
    case 'path':
    case 'freehand':
    case 'highlight':
      return { ...shape, color };
    case 'emoji':
    case 'sticker':
      // Emoji and stickers carry their own colours; the colour controls are
      // hidden for them, so this is unreachable. Return the shape untouched.
      return shape;
  }
}

function applyStrokeWidthToShape(shape: Shape, strokeWidth: number): Shape {
  switch (shape.kind) {
    case 'text':
      // Text has no stroke width; its size is the font-size stepper in the
      // text controls. The Width slider is hidden when text is in play, so
      // this branch is unreachable in practice — leave the shape untouched.
      return shape;
    case 'rect':
    case 'ellipse':
    case 'arrow':
    case 'path':
    case 'freehand':
    case 'highlight':
      return { ...shape, strokeWidth };
    case 'emoji':
    case 'sticker':
      // No stroke for emoji or stickers; the Width control is hidden for them.
      return shape;
  }
}

function normaliseExtent(extent: { x: number; y: number; width: number; height: number }): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let { x, y, width, height } = extent;
  if (width < 0) {
    x += width;
    width = -width;
  }
  if (height < 0) {
    y += height;
    height = -height;
  }
  return { x, y, width, height };
}

/**
 * Topmost (last drawn) shape whose bounding box intersects the
 * marquee rectangle. Returns `undefined` when nothing intersects.
 * Multi-select is out of scope for v1 (per Phase 3 brief), so
 * marquee resolves to a single selection.
 */
function topmostShapeIntersectingMarquee(
  shapes: ReadonlyArray<Shape>,
  marquee: { x: number; y: number; width: number; height: number },
): Shape | undefined {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const shape = shapes[i];
    if (!shape) continue;
    const bbox = boundingBoxOf(shape);
    if (rectsIntersect(bbox, marquee)) return shape;
  }
  return undefined;
}

function rectsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

/**
 * Human-readable label for the keyboard-placement live-region
 * announcement. Each kind reads as a noun in the announcement
 * sentence — "Rectangle placed at centre. Use arrow keys…".
 */
function labelForTool(tool: Exclude<KeyboardPlaceableKind, 'text'>): string {
  switch (tool) {
    case 'rect':
      return 'Rectangle';
    case 'ellipse':
      return 'Ellipse';
    case 'arrow':
      return 'Arrow';
    case 'line':
      return 'Line';
  }
}
