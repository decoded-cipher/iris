/**
 * The Path tool: each press adds a point, and the path stays open until it is
 * finished. From the second point on it is a real shape in the store, so
 * saving or switching tabs never loses it and undo steps back a point.
 */

import {
  type AnnotateState,
  addShape,
  mintShapeId,
  type PathShape,
  type Point,
  replaceShape,
} from 'iris-editor-core';
import { ownsKey } from '../../dom/key-owner.js';
import type { DragHandlers } from '../../dom/pointer-drag.js';
import { constrainAxisOrDiagonal, type ToolGestureContext } from './tools.js';

/** A press this close (CSS pixels) to an existing end point finishes the path. */
const FINISH_DISTANCE = 12;
/** Smallest dot (CSS pixels) marking the first point. */
const FIRST_POINT_SIZE = 8;

export interface PathToolOptions {
  readonly ctx: ToolGestureContext;
  readonly hitArea: HTMLElement;
  /** Display pixels per image pixel. */
  getScale(): number;
  /** Called when a path stops taking points. */
  onFinish(): void;
  announce(message: string): void;
}

export interface PathTool {
  start(event: PointerEvent): DragHandlers | null;
  /** Finish the open path, or forget a lone first point. Does nothing otherwise. */
  finish(): void;
  destroy(): void;
}

/** The path still taking points, or `null`. */
export function draftPathOf(state: AnnotateState): PathShape | null {
  if (state.activeTool !== 'path' || !state.draftPathId) return null;
  if (state.selectedId !== state.draftPathId) return null;
  const shape = state.shapes.find((candidate) => candidate.id === state.draftPathId);
  return shape?.kind === 'path' ? shape : null;
}

export function buildPathTool(options: PathToolOptions): PathTool {
  const { ctx, hitArea, getScale, announce } = options;
  const { store } = ctx;
  let first: Point | null = null;
  let dragging = false;

  const isNear = (a: Point, b: Point): boolean =>
    Math.hypot(a.x - b.x, a.y - b.y) * getScale() <= FINISH_DISTANCE;

  function preview(points: ReadonlyArray<Point>): void {
    const { color, strokeWidth } = draftPathOf(store.get()) ?? store.get().currentStyle;
    ctx.setLiveShape({ id: 'path-preview', kind: 'path', points, color, strokeWidth });
  }

  function showFirstPoint({ x, y }: Point): void {
    const { color, strokeWidth } = store.get().currentStyle;
    const size = Math.max(strokeWidth, FIRST_POINT_SIZE / getScale());
    ctx.setLiveShape({
      id: 'path-preview',
      kind: 'ellipse',
      x: x - size / 2,
      y: y - size / 2,
      width: size,
      height: size,
      strokeColor: color,
      strokeWidth: 0,
      fillColor: color,
    });
  }

  function finish(): void {
    const wasOpen = draftPathOf(store.get()) !== null;
    if (!wasOpen && !first) return;
    first = null;
    ctx.setLiveShape(null);
    if (!wasOpen) return;
    store.update((current) => ({ ...current, draftPathId: null }));
    // Its own step, so undoing a later edit doesn't reopen the path.
    ctx.commit();
    options.onFinish();
    announce('Path finished.');
  }

  function append(point: Point): void {
    const draft = draftPathOf(store.get());
    if (draft) {
      store.update((current) =>
        replaceShape(current, { ...draft, points: [...draft.points, point] }),
      );
    } else if (first) {
      const points = [first, point];
      store.update((current) => {
        const { id, nextShapeNumber } = mintShapeId(current);
        const { color, strokeWidth } = current.currentStyle;
        const shape: PathShape = { id, kind: 'path', points, color, strokeWidth };
        return { ...addShape(current, shape), nextShapeNumber, draftPathId: id };
      });
      first = null;
    }
    ctx.commit();
  }

  function start(event: PointerEvent): DragHandlers | null {
    const origin = ctx.toImageSpace(event);
    const draft = draftPathOf(store.get());
    const last = draft?.points.at(-1) ?? first;
    const head = draft?.points[0];
    if (draft && last && isNear(origin, last)) {
      finish();
      return null;
    }
    if (draft && head && draft.points.length > 2 && isNear(origin, head)) {
      append(head);
      finish();
      return null;
    }
    dragging = true;
    let anchor = last;
    if (!anchor) {
      anchor = origin;
      first = origin;
      store.update((current) => ({ ...current, selectedId: null }));
    }
    const from = anchor;
    let point = origin;
    preview([from, point]);
    return {
      onMove(move) {
        const raw = ctx.toImageSpace(move);
        point = move.shiftKey ? constrainAxisOrDiagonal(from, raw) : raw;
        preview([from, point]);
      },
      onCommit() {
        dragging = false;
        ctx.setLiveShape(null);
        // A press without a drag on empty canvas only places the first point.
        if (isNear(point, from)) onLeave();
        else append(point);
      },
      onCancel() {
        dragging = false;
        if (!last) first = null;
        ctx.setLiveShape(null);
      },
    };
  }

  const onHover = (event: PointerEvent): void => {
    if (dragging || event.pointerType === 'touch') return;
    const from = draftPathOf(store.get())?.points.at(-1) ?? first;
    if (!from) return;
    const raw = ctx.toImageSpace(event);
    preview([from, event.shiftKey ? constrainAxisOrDiagonal(from, raw) : raw]);
  };
  const onLeave = (): void => {
    if (dragging) return;
    // Lifting a finger also counts as leaving, and the first point must stay visible.
    if (first) showFirstPoint(first);
    else ctx.setLiveShape(null);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    if (!ownsKey(hitArea, event)) return;
    if (!first && !draftPathOf(store.get())) return;
    if (
      event.target instanceof Element &&
      event.target.closest('input, select, textarea, [data-iris-own-keys]')
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    finish();
  };

  hitArea.addEventListener('pointermove', onHover);
  hitArea.addEventListener('pointerleave', onLeave);
  document.addEventListener('keydown', onKeyDown, true);

  return {
    start,
    finish,
    destroy() {
      hitArea.removeEventListener('pointermove', onHover);
      hitArea.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('keydown', onKeyDown, true);
    },
  };
}
