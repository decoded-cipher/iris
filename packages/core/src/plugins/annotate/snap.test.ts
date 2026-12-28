import { describe, expect, it } from 'vitest';
import { snapBox } from './snap.js';

const box = (x: number, y: number, width = 100, height = 50) => ({ x, y, width, height });

describe('snapBox', () => {
  it('pulls an edge to the nearest edge or middle, across and down on their own', () => {
    const other = box(300, 300);
    expect(snapBox(box(304, 100), [other], 6)).toEqual({ dx: -4, dy: 0, x: 300, y: null });
    // Its right edge next to the other's left one, and its middle to the other's middle.
    expect(snapBox(box(197, 302), [other], 6)).toEqual({ dx: 3, dy: -2, x: 300, y: 300 });
    expect(snapBox(box(353, 0), [other], 6)).toMatchObject({ dx: -3, x: 350 });
  });

  it('leaves a box alone that is out of reach of everything', () => {
    const free = { dx: 0, dy: 0, x: null, y: null };
    expect(snapBox(box(0, 0), [box(300, 300)], 6)).toEqual(free);
    expect(snapBox(box(0, 0), [], 6)).toEqual(free);
  });

  it('takes the nearest of several', () => {
    const others = [box(305, 0, 1000), box(302, 0, 1000)];
    expect(snapBox(box(300, 500), others, 6)).toMatchObject({ dx: 2, x: 302 });
  });
});
