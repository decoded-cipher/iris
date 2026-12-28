/** Makes moved drawings stick to the others and to the picture, with a line where they meet. */

import {
  type AnnotateState,
  boundsOf,
  type Point,
  type Shape,
  type Store,
  snapBox,
  type Viewport,
} from 'iris-editor-core';

/** Display pixels. */
const REACH = 6;

export interface SnapDrag {
  /** Where a drag by this much ends up. */
  to(dx: number, dy: number): Point;
  end(): void;
}

/** Begin to move these shapes. */
export type StartSnapping = (moving: ReadonlyArray<Shape>) => SnapDrag;

export function buildSnapping(options: {
  readonly stage: HTMLElement;
  readonly store: Store<AnnotateState>;
  getViewport(): Viewport;
}): StartSnapping {
  const { stage, store, getViewport } = options;
  const lines = (['x', 'y'] as const).map((axis) => {
    const line = document.createElement('div');
    line.className = 'iris-snap-line';
    line.dataset.axis = axis;
    line.hidden = true;
    stage.append(line);
    return { axis, line };
  });

  return (moving) => {
    const { shapes, imageSize } = store.get();
    const ids = new Set(moving.map(({ id }) => id));
    const box = boundsOf(moving);
    const others = [
      { x: 0, y: 0, ...imageSize },
      ...shapes.filter(({ id }) => !ids.has(id)).map((shape) => boundsOf([shape])),
    ];
    return {
      to(dx, dy) {
        const { scale, displayRect } = getViewport();
        const moved = { ...box, x: box.x + dx, y: box.y + dy };
        const snapped = snapBox(moved, others, REACH / (scale || 1));
        for (const { axis, line } of lines) {
          const at = snapped[axis];
          line.hidden = at === null;
          if (at === null) continue;
          line.style[axis === 'x' ? 'left' : 'top'] = `${displayRect[axis] + at * scale}px`;
        }
        return { x: dx + snapped.dx, y: dy + snapped.dy };
      },
      end() {
        for (const { line } of lines) line.hidden = true;
      },
    };
  };
}
