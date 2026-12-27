/**
 * Drawing-tool gesture factories. Each function builds the
 * pointer-drag handlers for one tool (rect, ellipse, arrow, freehand,
 * highlight, plus body-move for the select tool). Text and select
 * dispatch are handled in `mount.ts` because they don't fit the
 * "drag-to-create" shape these factories codify.
 *
 * Each gesture:
 *   1. Mints a fresh shape id and creates an in-progress shape.
 *   2. On every coalesced pointermove, the shape's geometry is
 *      updated and rendered into the live canvas (caller-supplied).
 *   3. On commit (`pointerup`), the shape is added to the store and
 *      a `commit` event is emitted so the editor history snapshots.
 *      A degenerate shape (zero-extent rect, single-tap freehand) is
 *      dropped instead of committed — the user obviously didn't mean
 *      to draw anything.
 */

import {
  type AnnotateState,
  type ArrowShape,
  addShape,
  arrowEndsFor,
  decimatePoints,
  type EllipseShape,
  type FreehandShape,
  HIGHLIGHT_DEFAULT_STROKE,
  type HighlightShape,
  mintShapeId,
  normaliseRectExtent,
  type Point,
  type RectShape,
  type Shape,
  type Store,
  selectShape,
} from 'inovus-iris-core';
import type { DragHandlers } from '../../dom/pointer-drag.js';

/**
 * Shift-modifier constraint helpers. Three flavours, all returning
 * the constrained image-space end-point:
 *
 *  - `constrainSquare`: rect/ellipse drag uses the larger absolute
 *    delta on both axes so the resulting box is a square (and thus
 *    the inscribed ellipse is a circle).
 *  - `constrainAxisOrDiagonal`: arrow drag snaps to the nearest of
 *    eight directions (4 cardinal + 4 diagonal). Length matches the
 *    user's pointer distance projected onto the chosen axis.
 *  - `constrainStroke`: freehand/highlight strokes lock to whichever
 *    axis the cursor moved further along, so a quick shift-drag
 *    draws a straight horizontal or vertical line.
 *
 * Industry convention across Figma / Sketch / Photoshop / Pintura.
 */
function constrainSquare(start: Point, end: Point): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const size = Math.max(Math.abs(dx), Math.abs(dy));
  const sx = dx === 0 ? 1 : Math.sign(dx);
  const sy = dy === 0 ? 1 : Math.sign(dy);
  return { x: start.x + sx * size, y: start.y + sy * size };
}

export function constrainAxisOrDiagonal(start: Point, end: Point): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return start;
  // Snap angle to nearest 45° increment (8 compass directions).
  const angle = Math.atan2(dy, dx);
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  return { x: start.x + Math.cos(snapped) * len, y: start.y + Math.sin(snapped) * len };
}

function constrainStroke(start: Point, end: Point): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) >= Math.abs(dy)) return { x: end.x, y: start.y };
  return { x: start.x, y: end.y };
}

export interface ToolGestureContext {
  readonly store: Store<AnnotateState>;
  /** Project a raw client-space pointer to image-space pixels. */
  toImageSpace(clientPoint: { clientX: number; clientY: number }): Point;
  /** Update the live canvas with the in-progress shape. */
  setLiveShape(shape: Shape | null): void;
  /** Emit the editor's history-commit signal. */
  commit(): void;
  /** Display pixels per image pixel. */
  getScale?(): number;
}

/** `pixels` on screen as a distance in the image; 1:1 while the stage has no size. */
export function onScreen(ctx: ToolGestureContext, pixels: number): number {
  return pixels / (ctx.getScale?.() || 1);
}

/** A drag shorter than this, in display pixels, is a click. */
export const CLICK_SLOP = 3;

export function startRectGesture(ctx: ToolGestureContext, origin: PointerEvent): DragHandlers {
  const startImage = ctx.toImageSpace(origin);
  const state = ctx.store.get();
  const { id, nextShapeNumber } = mintShapeId(state);
  let lastImage = startImage;
  return {
    onMove(point) {
      const raw = ctx.toImageSpace(point);
      // Shift constrains to a square (and thus the inscribed ellipse
      // would be a circle for the ellipse tool).
      lastImage = point.shiftKey ? constrainSquare(startImage, raw) : raw;
      const draft: RectShape = {
        id,
        kind: 'rect',
        x: startImage.x,
        y: startImage.y,
        width: lastImage.x - startImage.x,
        height: lastImage.y - startImage.y,
        strokeColor: state.currentStyle.color,
        strokeWidth: state.currentStyle.strokeWidth,
        fillColor: state.currentStyle.fillColor,
      };
      ctx.setLiveShape(draft);
    },
    onCommit() {
      const extent = normaliseRectExtent({
        x: startImage.x,
        y: startImage.y,
        width: lastImage.x - startImage.x,
        height: lastImage.y - startImage.y,
      });
      ctx.setLiveShape(null);
      // Drop zero-extent gestures (a click that didn't drag).
      const slop = onScreen(ctx, CLICK_SLOP);
      if (extent.width < slop || extent.height < slop) return;
      const shape: RectShape = {
        id,
        kind: 'rect',
        ...extent,
        strokeColor: state.currentStyle.color,
        strokeWidth: state.currentStyle.strokeWidth,
        fillColor: state.currentStyle.fillColor,
      };
      ctx.store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
      ctx.commit();
    },
    onCancel() {
      ctx.setLiveShape(null);
    },
  };
}

export function startEllipseGesture(ctx: ToolGestureContext, origin: PointerEvent): DragHandlers {
  const startImage = ctx.toImageSpace(origin);
  const state = ctx.store.get();
  const { id, nextShapeNumber } = mintShapeId(state);
  let lastImage = startImage;
  return {
    onMove(point) {
      const raw = ctx.toImageSpace(point);
      // Shift constrains the bounding box to a square so the
      // inscribed ellipse becomes a circle.
      lastImage = point.shiftKey ? constrainSquare(startImage, raw) : raw;
      const draft: EllipseShape = {
        id,
        kind: 'ellipse',
        x: startImage.x,
        y: startImage.y,
        width: lastImage.x - startImage.x,
        height: lastImage.y - startImage.y,
        strokeColor: state.currentStyle.color,
        strokeWidth: state.currentStyle.strokeWidth,
        fillColor: state.currentStyle.fillColor,
      };
      ctx.setLiveShape(draft);
    },
    onCommit() {
      const extent = normaliseRectExtent({
        x: startImage.x,
        y: startImage.y,
        width: lastImage.x - startImage.x,
        height: lastImage.y - startImage.y,
      });
      ctx.setLiveShape(null);
      const slop = onScreen(ctx, CLICK_SLOP);
      if (extent.width < slop || extent.height < slop) return;
      const shape: EllipseShape = {
        id,
        kind: 'ellipse',
        ...extent,
        strokeColor: state.currentStyle.color,
        strokeWidth: state.currentStyle.strokeWidth,
        fillColor: state.currentStyle.fillColor,
      };
      ctx.store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
      ctx.commit();
    },
    onCancel() {
      ctx.setLiveShape(null);
    },
  };
}

export function startArrowGesture(
  ctx: ToolGestureContext,
  origin: PointerEvent,
  tool: 'arrow' | 'line',
): DragHandlers {
  const startImage = ctx.toImageSpace(origin);
  const state = ctx.store.get();
  const ends = arrowEndsFor(tool, state.currentStyle);
  const { id, nextShapeNumber } = mintShapeId(state);
  let lastImage = startImage;
  return {
    onMove(point) {
      const raw = ctx.toImageSpace(point);
      // Shift snaps arrow direction to the nearest 45° increment
      // (4 cardinal + 4 diagonal). Length follows the projection.
      lastImage = point.shiftKey ? constrainAxisOrDiagonal(startImage, raw) : raw;
      const draft: ArrowShape = {
        id,
        kind: 'arrow',
        x1: startImage.x,
        y1: startImage.y,
        x2: lastImage.x,
        y2: lastImage.y,
        color: state.currentStyle.color,
        strokeWidth: state.currentStyle.strokeWidth,
        ...ends,
      };
      ctx.setLiveShape(draft);
    },
    onCommit() {
      ctx.setLiveShape(null);
      const dx = lastImage.x - startImage.x;
      const dy = lastImage.y - startImage.y;
      if (Math.hypot(dx, dy) < onScreen(ctx, CLICK_SLOP)) return;
      const shape: ArrowShape = {
        id,
        kind: 'arrow',
        x1: startImage.x,
        y1: startImage.y,
        x2: lastImage.x,
        y2: lastImage.y,
        color: state.currentStyle.color,
        strokeWidth: state.currentStyle.strokeWidth,
        ...ends,
      };
      ctx.store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
      ctx.commit();
    },
    onCancel() {
      ctx.setLiveShape(null);
    },
  };
}

export function startFreehandGesture(
  ctx: ToolGestureContext,
  origin: PointerEvent,
  options: { kind: 'freehand' | 'highlight' },
): DragHandlers {
  const startImage = ctx.toImageSpace(origin);
  const state = ctx.store.get();
  const { id, nextShapeNumber } = mintShapeId(state);
  /**
   * Two parallel point streams:
   *
   *  - `freePoints` — the natural freehand path, recorded every move
   *    regardless of shift state. Used when shift is released so a
   *    user can press-and-release shift mid-stroke without losing
   *    earlier curvy segments.
   *  - The render path is computed per-frame: while shift is held
   *    we render a straight axis-locked line from `startImage` to
   *    the projected end-point; otherwise we render the full
   *    freehand path.
   *
   * On commit we choose: if shift was held at release, the persisted
   * shape is just the two endpoints; otherwise the decimated free path.
   */
  const freePoints: Point[] = [startImage];
  let lastWasShift = false;
  let lastConstrainedEnd: Point = startImage;
  const isHighlight = options.kind === 'highlight';
  const color = isHighlight ? state.currentStyle.highlightColor : state.currentStyle.color;
  const strokeWidth = isHighlight
    ? HIGHLIGHT_DEFAULT_STROKE * (state.unit ?? 1)
    : state.currentStyle.strokeWidth;

  function paint(points: ReadonlyArray<Point>): void {
    const draft: FreehandShape | HighlightShape = {
      id,
      kind: options.kind,
      points,
      color,
      strokeWidth,
    };
    ctx.setLiveShape(draft);
  }

  return {
    onMove(point) {
      const raw = ctx.toImageSpace(point);
      lastWasShift = point.shiftKey;
      if (point.shiftKey) {
        // Lock the stroke to a horizontal/vertical line from the
        // gesture's start to the current pointer projection.
        lastConstrainedEnd = constrainStroke(startImage, raw);
        paint([startImage, lastConstrainedEnd]);
      } else {
        freePoints.push(raw);
        paint(freePoints);
      }
    },
    onCommit() {
      ctx.setLiveShape(null);
      const finalPoints: ReadonlyArray<Point> = lastWasShift
        ? [startImage, lastConstrainedEnd]
        : decimatePoints(freePoints);
      if (finalPoints.length < 2) return;
      // Reject zero-length shift-clicks.
      if (finalPoints.length === 2) {
        const a = finalPoints[0];
        const b = finalPoints[1];
        if (a && b) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (Math.hypot(dx, dy) < onScreen(ctx, CLICK_SLOP)) return;
        }
      }
      const shape: FreehandShape | HighlightShape = {
        id,
        kind: options.kind,
        points: finalPoints,
        color,
        strokeWidth,
      };
      ctx.store.update((current) => ({ ...addShape(current, shape), nextShapeNumber }));
      ctx.commit();
    },
    onCancel() {
      ctx.setLiveShape(null);
    },
  };
}

/**
 * Body-drag (move) gesture used by the select tool when the user
 * presses on an already-selected shape and drags. Translates the
 * shape by the per-frame delta; commits on pointerup. The caller
 * supplies the `translate` and `replace` closures so this stays
 * decoupled from the store-write specifics.
 */
export function startBodyMoveGesture(
  ctx: ToolGestureContext,
  origin: PointerEvent,
  shapeId: string,
  initialShape: Shape,
  translate: (shape: Shape, dx: number, dy: number) => Shape,
  replace: (shape: Shape) => void,
): DragHandlers {
  const startImage = ctx.toImageSpace(origin);
  ctx.store.update((current) => selectShape(current, shapeId));
  let dragged = false;
  return {
    onMove(point) {
      const here = ctx.toImageSpace(point);
      const distance = Math.hypot(here.x - startImage.x, here.y - startImage.y);
      dragged ||= distance >= onScreen(ctx, CLICK_SLOP);
      if (!dragged) return;
      const moved = translate(initialShape, here.x - startImage.x, here.y - startImage.y);
      replace(moved);
    },
    onCommit() {
      if (dragged) ctx.commit();
    },
    onCancel() {
      replace(initialShape);
    },
  };
}
