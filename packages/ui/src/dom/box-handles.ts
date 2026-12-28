/** The outline, corner dots and turning knob around whatever is selected. */

import { centerOf, type Point, type Rect, rotatedCorners, type Viewport } from 'iris-editor-core';
import type { Kit } from '../kit.js';
import { attachPointerDrag, type DragHandlers } from './pointer-drag.js';
import { SELECTION_TEXT } from './text.js';

export type Corner = 'tl' | 'tr' | 'bl' | 'br';

export const CORNERS: ReadonlyArray<Corner> = ['tl', 'tr', 'bl', 'br'];
const CORNER_WORDS = {
  tl: 'resizeTopLeft',
  tr: 'resizeTopRight',
  bl: 'resizeBottomLeft',
  br: 'resizeBottomRight',
} as const satisfies Record<Corner, string>;
/** Display pixels from the bottom of the box to the knob. */
const KNOB_DISTANCE = 20;

export interface BoxHandlesOptions {
  readonly kit: Kit;
  readonly host: HTMLElement;
  onCorner(corner: Corner, event: PointerEvent): DragHandlers | null;
  onRotate(event: PointerEvent): DragHandlers | null;
}

export interface SelectedBox {
  readonly box: Rect;
  readonly rotation: number;
  /** Room between the box and its outline, in image pixels. */
  readonly pad?: number;
  readonly corners: ReadonlyArray<Corner>;
  readonly turns: boolean;
}

export interface BoxHandles {
  update(selected: SelectedBox | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildBoxHandles(options: BoxHandlesOptions): BoxHandles {
  const { host } = options;
  const text = options.kit.text(SELECTION_TEXT);
  const outline = document.createElement('div');
  outline.className = 'iris-box-outline';
  outline.hidden = true;
  host.append(outline);
  const cleanups: Array<() => void> = [() => outline.remove()];

  /** Pointer only: the keyboard has "Position and size", so Tab doesn't stop here. */
  function addHandle(className: string, label: string): HTMLButtonElement {
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = className;
    handle.setAttribute('aria-label', label);
    handle.tabIndex = -1;
    handle.style.display = 'none';
    host.append(handle);
    cleanups.push(() => handle.remove());
    return handle;
  }

  const corners = CORNERS.map((corner) => {
    const handle = addHandle('iris-annotate-handle', text[CORNER_WORDS[corner]]);
    handle.dataset.direction = corner;
    cleanups.push(attachPointerDrag(handle, (event) => options.onCorner(corner, event)));
    return { corner, handle };
  });
  const knob = addHandle('iris-annotate-rotate-handle', text.rotate);
  cleanups.push(attachPointerDrag(knob, (event) => options.onRotate(event)));

  return {
    update(selected, viewport) {
      outline.hidden = selected === null;
      if (!selected) {
        for (const { handle } of corners) handle.style.display = 'none';
        knob.style.display = 'none';
        return;
      }
      const { rotation, turns } = selected;
      const box = padded(selected);
      const { scale } = viewport;
      const middle = toDisplay(centerOf(box), viewport);
      outline.dataset.turns = String(turns);
      outline.style.width = `${box.width * scale}px`;
      outline.style.height = `${box.height * scale}px`;
      outline.style.left = `${middle.x - (box.width * scale) / 2}px`;
      outline.style.top = `${middle.y - (box.height * scale) / 2}px`;
      outline.style.transform = `rotate(${rotation}deg)`;
      const [tl, tr, br, bl] = rotatedCorners(box, rotation);
      const at: Record<Corner, Point> = { tl, tr, br, bl };
      for (const { corner, handle } of corners) {
        place(handle, selected.corners.includes(corner) ? toDisplay(at[corner], viewport) : null);
      }
      const offset = knobOffset(box.height, rotation, scale);
      place(knob, turns ? { x: middle.x + offset.x, y: middle.y + offset.y } : null);
    },
    destroy() {
      for (const cleanup of cleanups) cleanup();
    },
  };
}

/** On-screen bounds of a selection with its handles. */
export function selectionBounds(
  selected: SelectedBox,
  viewport: Viewport,
): { left: number; right: number; top: number; bottom: number } {
  const box = padded(selected);
  const points = rotatedCorners(box, selected.rotation).map((point) => toDisplay(point, viewport));
  if (selected.turns) {
    const middle = toDisplay(centerOf(box), viewport);
    const offset = knobOffset(box.height, selected.rotation, viewport.scale);
    points.push({ x: middle.x + offset.x, y: middle.y + offset.y });
  }
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

/** From the middle of a box to its knob, in display pixels. */
export function knobOffset(height: number, rotation: number, scale: number): Point {
  const distance = (height / 2) * scale + KNOB_DISTANCE;
  const theta = (rotation * Math.PI) / 180;
  return { x: -distance * Math.sin(theta), y: distance * Math.cos(theta) };
}

/** The angle that brings the knob, which hangs below the box, under the pointer. */
export function rotationToward(center: Point, pointer: Point): number {
  const degrees = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI - 90;
  return ((degrees % 360) + 360) % 360;
}

function padded({ box, pad = 0 }: SelectedBox): Rect {
  return {
    x: box.x - pad,
    y: box.y - pad,
    width: box.width + pad * 2,
    height: box.height + pad * 2,
  };
}

function toDisplay(point: Point, { displayRect, scale }: Viewport): Point {
  return { x: displayRect.x + point.x * scale, y: displayRect.y + point.y * scale };
}

function place(handle: HTMLElement, at: Point | null): void {
  handle.style.display = at ? '' : 'none';
  if (!at) return;
  handle.style.left = `${at.x}px`;
  handle.style.top = `${at.y}px`;
}
