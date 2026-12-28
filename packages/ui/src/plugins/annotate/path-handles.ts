/** One draggable handle per point of a selected path. */

import { type PathShape, type Point, replaceShape, type Viewport } from 'iris-editor-core';
import { attachPointerDrag, type DragHandlers } from '../../dom/pointer-drag.js';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import type { ToolGestureContext } from './tools.js';

export interface PathHandles {
  update(shape: PathShape | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildPathHandles(
  kit: Kit,
  host: HTMLElement,
  ctx: ToolGestureContext,
): PathHandles {
  const handles: Array<{ button: HTMLButtonElement; detach: () => void }> = [];

  function startPointDrag(index: number): DragHandlers | null {
    const { shapes, selectedId } = ctx.store.get();
    const initial = shapes.find((shape) => shape.id === selectedId);
    if (initial?.kind !== 'path') return null;
    const grabbed = initial.points[index];
    if (!grabbed) return null;
    return {
      onMove(move) {
        const image = ctx.toImageSpace(move);
        ctx.store.update((current) =>
          replaceShape(current, { ...initial, points: movePoint(initial.points, grabbed, image) }),
        );
      },
      onCommit: () => ctx.commit(),
      onCancel: () => ctx.store.update((current) => replaceShape(current, initial)),
    };
  }

  function addHandle(index: number): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-annotate-handle';
    button.dataset.point = String(index);
    const { movePoint } = kit.text(SELECTION_TEXT);
    button.setAttribute('aria-label', fillIn(movePoint, { number: index + 1 }));
    button.tabIndex = -1;
    host.appendChild(button);
    handles.push({ button, detach: attachPointerDrag(button, () => startPointDrag(index)) });
  }

  return {
    update(shape, viewport) {
      const points = shape?.points ?? [];
      while (handles.length < points.length) addHandle(handles.length);
      handles.forEach(({ button }, index) => {
        const point = points[index];
        button.style.display = point ? '' : 'none';
        if (!point) return;
        button.style.left = `${viewport.displayRect.x + point.x * viewport.scale}px`;
        button.style.top = `${viewport.displayRect.y + point.y * viewport.scale}px`;
      });
    },
    destroy() {
      for (const { button, detach } of handles) {
        detach();
        button.remove();
      }
      handles.length = 0;
    },
  };
}

/** Move `grabbed`, and the matching end of a closed path so it stays closed. */
export function movePoint(
  points: ReadonlyArray<Point>,
  grabbed: Point,
  to: Point,
): ReadonlyArray<Point> {
  return points.map((point) => (point.x === grabbed.x && point.y === grabbed.y ? to : point));
}
