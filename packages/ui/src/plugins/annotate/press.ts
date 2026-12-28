/**
 * What a press on the picture does. Any tool can pick drawings with a click and move the
 * selected ones; a drag anywhere else draws.
 */

import {
  type AnnotateState,
  addShape,
  mintShapeId,
  type Point,
  pickShape,
  type Shape,
  selectShapes,
  TEXT_LINE_HEIGHT,
  type TextShape,
  textLookOf,
  toggleShape,
} from 'iris-editor-core';
import { type DragHandlers, pickReach } from '../../dom/pointer-drag.js';
import { startEraseGesture } from './eraser.js';
import { draftPathOf, type PathTool } from './path-tool.js';
import { isAdding, startPicking } from './pick.js';
import type { TextSession } from './text-session.js';
import {
  boxShape,
  CLICK_SLOP,
  onScreen,
  startArrowGesture,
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
  /** Off, a text takes a drag, so that a click by mistake adds none. */
  readonly clickToAddText: boolean;
  /** Move the picture, in display pixels. */
  panBy(dx: number, dy: number): void;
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

  function addText(point: Point): void {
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
    } else if (activeTool === 'text' && options.clickToAddText) addText(point);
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
      case 'text':
        return { onMove() {}, onCommit: () => addText(ctx.toImageSpace(event)), onCancel() {} };
      default:
        return { onMove() {}, onCommit() {}, onCancel() {} };
    }
  }

  return (event) => {
    if (text.endedBy(event)) return null;
    const state = store.get();
    if (state.activeTool === 'view') return startPan(event, options.panBy);
    if (state.activeTool === 'eraser') {
      return startEraseGesture(ctx, event, ctx.getScale?.() ?? 1);
    }
    if (draftPathOf(state)) return pathTool.start(event);

    const picking = startPicking(ctx, event, {
      takesAny: state.activeTool === 'select' || state.activeTool === 'path',
      onClickAgain: (shape) => {
        if (shape.kind === 'text') text.open(shape);
      },
    });
    if (picking) return picking;
    if (state.activeTool === 'select') return options.startMarquee(event);

    const adds = isAdding(event);
    const hadSelection = state.selectedIds.length > 0;
    const deselect = (): void => store.update((current) => selectShapes(current, []));
    if (hadSelection && !adds) deselect();
    if (state.activeTool === 'path') return hadSelection ? null : pathTool.start(event);

    const point = ctx.toImageSpace(event);
    const under = pickShape(state.shapes, point, onScreen(ctx, pickReach(event)));
    const drawing = startDrawing(event, state);
    let dragged = false;
    return {
      onMove(move) {
        const here = ctx.toImageSpace(move);
        const distance = Math.hypot(here.x - point.x, here.y - point.y);
        if (!dragged && distance < onScreen(ctx, CLICK_SLOP)) return;
        if (!dragged && adds) deselect();
        dragged = true;
        drawing.onMove(move);
      },
      onCommit() {
        if (dragged) {
          drawing.onCommit();
          return;
        }
        if (
          !under &&
          !hadSelection &&
          (state.activeTool === 'freehand' || state.activeTool === 'highlight')
        ) {
          drawing.onCommit();
          return;
        }
        drawing.onCancel();
        if (under) {
          store.update((current) =>
            adds ? toggleShape(current, under.id) : selectShapes(current, [under.id]),
          );
        } else if (!hadSelection) placeDefault(point);
      },
      onCancel: () => drawing.onCancel(),
    };
  };
}

function startPan(event: PointerEvent, panBy: PressOptions['panBy']): DragHandlers {
  let last: { clientX: number; clientY: number } = event;
  return {
    onMove(point) {
      panBy(point.clientX - last.clientX, point.clientY - last.clientY);
      last = point;
    },
    onCommit() {},
    onCancel() {},
  };
}
