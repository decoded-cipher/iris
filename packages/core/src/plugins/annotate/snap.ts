/** Lining up what is being moved with what stays where it is. */

import type { Rect } from '../../geometry/rect.js';

export interface Snapped {
  /** How far to move on top of the drag. */
  readonly dx: number;
  readonly dy: number;
  /** Where the two line up: `x` of an upright line, `y` of a level one. */
  readonly x: number | null;
  readonly y: number | null;
}

/**
 * Pull a box to the nearest edge or middle of the others, across and down on its own. It has
 * to be within `reach` of it.
 */
export function snapBox(box: Rect, others: ReadonlyArray<Rect>, reach: number): Snapped {
  const x = nearest(
    marks(box.x, box.width),
    others.flatMap((other) => marks(other.x, other.width)),
    reach,
  );
  const y = nearest(
    marks(box.y, box.height),
    others.flatMap((other) => marks(other.y, other.height)),
    reach,
  );
  return { dx: x?.by ?? 0, dy: y?.by ?? 0, x: x?.at ?? null, y: y?.at ?? null };
}

const marks = (start: number, length: number): readonly number[] => [
  start,
  start + length / 2,
  start + length,
];

function nearest(
  own: readonly number[],
  theirs: readonly number[],
  reach: number,
): { by: number; at: number } | undefined {
  let best: { by: number; at: number } | undefined;
  for (const at of theirs) {
    for (const mark of own) {
      const by = at - mark;
      if (best ? Math.abs(by) < Math.abs(best.by) : Math.abs(by) <= reach) best = { by, at };
    }
  }
  return best;
}
