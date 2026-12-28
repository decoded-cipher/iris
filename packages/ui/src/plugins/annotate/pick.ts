/** Choosing drawings with the pointer, and moving the chosen ones. */

import {
  pickShape,
  type Shape,
  selectedShapesOf,
  selectShapes,
  toggleShape,
} from 'iris-editor-core';
import { type DragHandlers, pickReach } from '../../dom/pointer-drag.js';
import { onScreen, startMoveGesture, type ToolGestureContext } from './tools.js';

/** Held to choose more than one drawing. */
export function isAdding(event: PointerEvent): boolean {
  return event.shiftKey || event.ctrlKey || event.metaKey;
}

export interface PickOptions {
  /** Whether a drag on a drawing that isn't selected moves it, too. */
  readonly takesAny: boolean;
  /** The only selected drawing was clicked again. */
  onClickAgain?(shape: Shape): void;
}

/** A press on a drawing: choose it, and move all that are chosen. Null when it isn't on one. */
export function startPicking(
  ctx: ToolGestureContext,
  event: PointerEvent,
  { takesAny, onClickAgain }: PickOptions,
): DragHandlers | null {
  const { store } = ctx;
  const state = store.get();
  const selected = selectedShapesOf(state);
  const point = ctx.toImageSpace(event);
  const under = (shapes: ReadonlyArray<Shape>): Shape | undefined =>
    pickShape(shapes, point, onScreen(ctx, pickReach(event)));

  if (isAdding(event)) {
    const pressed = under(state.shapes);
    if (!pressed) return null;
    const toggle = (): void => store.update((current) => toggleShape(current, pressed.id));
    // Taken out on release, so all of them can still be dragged by this one.
    if (selected.includes(pressed)) return startMoveGesture(ctx, event, toggle);
    if (!takesAny) return null;
    toggle();
    return startMoveGesture(ctx, event);
  }

  const held = under(selected);
  if (held) {
    return startMoveGesture(ctx, event, () => {
      if (selected.length === 1) onClickAgain?.(held);
      else store.update((current) => selectShapes(current, [held.id]));
    });
  }
  const pressed = takesAny ? under(state.shapes) : undefined;
  if (!pressed) return null;
  store.update((current) => selectShapes(current, [pressed.id]));
  return startMoveGesture(ctx, event);
}
