/**
 * What a press on the picture does. Any tool can pick a drawing with a click and move the
 * selected one; a drag anywhere else draws.
 */

import {
  type AnnotateState,
  addShape,
  mintShapeId,
  type Point,
  pickShape,
  replaceShape,
  type Shape,
  selectShape,
  TEXT_LINE_HEIGHT,
  type TextShape,
  textLookOf,
  translateShape,
} from 'iris-editor-core';
import { type DragHandlers, pickReach } from '../../dom/pointer-drag.js';
import { startEraseGesture } from './eraser.js';
import { draftPathOf, type PathTool } from './path-tool.js';
import { selectedShapeOf } from './selection.js';
import type { TextSession } from './text-session.js';
import {
  boxShape,
  CLICK_SLOP,
  onScreen,
  startArrowGesture,
  startBodyMoveGesture,
  startBoxGesture,
  startFreehandGesture,
  type ToolGestureContext,
} from './tools.js';

/** Display size of a rectangle or ellipse placed with a click. */
const CLICKED_BOX = { width: 80, height: 48 };

export interface PressOptions {
  /** What a text says until something is typed. */
  readonly newText: string;
  readonly ctx: ToolGestureContext;
  readonly pathTool: PathTool;
  readonly text: TextSession;
  /** Drag over empty space with the Select tool. */
  startMarquee(event: PointerEvent): DragHandlers;
}

export function buildPress(options: PressOptions): (event: PointerEvent) => DragHandlers | null {
  const { ctx, pathTool, text } = options;
  const { store } = ctx;

  function add(create: (id: string, state: AnnotateState) => Shape): Shape {
    const state = store.get();
    const { id, nextShapeNumber } = mintShapeId(state);
    const shape = create(id, state);
    store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
    return shape;
  }

  /** A click that drew nothing, on empty space with nothing selected. */
  function placeDefault(point: Point): void {
    const { activeTool } = store.get();
    if (activeTool === 'rect' || activeTool === 'ellipse') {
      const end = {
        x: point.x + onScreen(ctx, CLICKED_BOX.width),
        y: point.y + onScreen(ctx, CLICKED_BOX.height),
      };
      add((id, { currentStyle }) => boxShape(activeTool, id, currentStyle, point, end));
      ctx.commit();
    } else if (activeTool === 'text') {
      const shape = add((id, { currentStyle }): TextShape => {
        const { fontSize, lineHeight = TEXT_LINE_HEIGHT } = currentStyle;
        const y = point.y - (fontSize * lineHeight) / 2;
        return {
          id,
          kind: 'text',
          x: point.x,
          y,
          text: options.newText,
          ...textLookOf(currentStyle),
        };
      });
      if (shape.kind === 'text') text.open(shape, true);
    }
  }

  function startMove(event: PointerEvent, shape: Shape, onClick?: () => void): DragHandlers {
    return startBodyMoveGesture(
      ctx,
      event,
      shape.id,
      shape,
      translateShape,
      (next) => store.update((current) => replaceShape(current, next)),
      onClick,
    );
  }

  function startDrawing(event: PointerEvent, state: AnnotateState): DragHandlers {
    switch (state.activeTool) {
      case 'rect':
      case 'ellipse':
        return startBoxGesture(ctx, event, state.activeTool);
      case 'arrow':
      case 'line':
        return startArrowGesture(ctx, event, state.activeTool);
      case 'freehand':
      case 'highlight':
        return startFreehandGesture(ctx, event, { kind: state.activeTool });
      default:
        return { onMove() {}, onCommit() {}, onCancel() {} };
    }
  }

  return (event) => {
    if (text.endedBy(event)) return null;
    const state = store.get();
    if (state.activeTool === 'eraser') {
      return startEraseGesture(ctx, event, ctx.getScale?.() ?? 1);
    }
    if (draftPathOf(state)) return pathTool.start(event);

    const point = ctx.toImageSpace(event);
    const reach = onScreen(ctx, pickReach(event));
    const selected = selectedShapeOf(state);
    if (selected && pickShape([selected], point, reach)) {
      return startMove(event, selected, () => {
        if (selected.kind === 'text') text.open(selected);
      });
    }
    const under = pickShape(state.shapes, point, reach);
    if (state.activeTool === 'select') {
      if (!under) return options.startMarquee(event);
      store.update((current) => selectShape(current, under.id));
      return startMove(event, under);
    }

    if (state.activeTool === 'path') {
      if (selected || under) {
        store.update((current) => selectShape(current, under?.id ?? null));
        return under ? startMove(event, under) : null;
      }
      return pathTool.start(event);
    }
    if (selected) store.update((current) => selectShape(current, null));
    const drawing = startDrawing(event, state);
    let dragged = false;
    return {
      onMove(move) {
        const here = ctx.toImageSpace(move);
        const distance = Math.hypot(here.x - point.x, here.y - point.y);
        dragged ||= distance >= onScreen(ctx, CLICK_SLOP);
        if (dragged) drawing.onMove(move);
      },
      onCommit() {
        if (dragged) {
          drawing.onCommit();
          return;
        }
        if (
          !under &&
          !selected &&
          (state.activeTool === 'freehand' || state.activeTool === 'highlight')
        ) {
          drawing.onCommit();
          return;
        }
        drawing.onCancel();
        if (under) store.update((current) => selectShape(current, under.id));
        else if (!selected) placeDefault(point);
      },
      onCancel: () => drawing.onCancel(),
    };
  };
}
