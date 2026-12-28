import { describe, expect, it } from 'vitest';
import { bringShapesToFront, duplicateShapes, eraseShapesAlong } from './arrange.js';
import { type AnnotateState, addShape, initialAnnotateState, type Shape } from './state.js';

function line(id: string, x1: number, y1: number, x2: number, y2: number): Shape {
  return { id, kind: 'arrow', x1, y1, x2, y2, color: '#000000', strokeWidth: 4 };
}

function stateWith(...shapes: Shape[]): AnnotateState {
  const empty = initialAnnotateState({ imageSize: { width: 1000, height: 800 } });
  return { ...shapes.reduce(addShape, empty), nextShapeNumber: 10 };
}

describe('duplicateShapes', () => {
  it('adds a selected copy with its own id, offset inside the picture', () => {
    const next = duplicateShapes(stateWith(line('a', 10, 10, 100, 10)), ['a']);
    expect(next.shapes).toHaveLength(2);
    expect(next.selectedIds).toEqual(['s_a']);
    expect(next.nextShapeNumber).toBe(11);
    expect(next.shapes[1]).toMatchObject({ id: 's_a', x1: 34, y1: 34, x2: 124, y2: 34 });
  });

  it('offsets towards the middle at the far edges', () => {
    const next = duplicateShapes(stateWith(line('a', 900, 790, 990, 790)), ['a']);
    expect(next.shapes[1]).toMatchObject({ x1: 876, y1: 766 });
  });

  it('moves several copies alike and keeps their order', () => {
    const state = stateWith(
      line('a', 10, 10, 20, 10),
      line('b', 0, 0, 9, 9),
      line('c', 960, 30, 990, 30),
    );
    const next = duplicateShapes(state, ['c', 'a']);
    expect(next.selectedIds).toEqual(['s_a', 's_b']);
    expect(next.nextShapeNumber).toBe(12);
    // Together they reach the right edge, so both step to the left.
    expect(next.shapes.slice(3)).toMatchObject([
      { x1: -14, y1: 34 },
      { x1: 936, y1: 54 },
    ]);
  });

  it('leaves the state alone for an unknown id', () => {
    const state = stateWith(line('a', 0, 0, 9, 9));
    expect(duplicateShapes(state, ['nope'])).toBe(state);
  });
});

describe('bringShapesToFront', () => {
  it('moves the shape last and keeps the rest in order', () => {
    const state = stateWith(line('a', 0, 0, 9, 9), line('b', 0, 0, 9, 9), line('c', 0, 0, 9, 9));
    expect(bringShapesToFront(state, ['a']).shapes.map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(bringShapesToFront(state, ['c'])).toBe(state);
    expect(bringShapesToFront(state, ['b', 'a']).shapes.map((s) => s.id)).toEqual(['c', 'a', 'b']);
    expect(bringShapesToFront(state, ['c', 'b'])).toBe(state);
  });
});

describe('eraseShapesAlong', () => {
  const crossed = line('crossed', 500, 0, 500, 800);
  const far = line('far', 0, 790, 100, 790);

  it('removes a thin line a fast swipe jumps across', () => {
    const next = eraseShapesAlong(
      stateWith(far, crossed),
      { x: 100, y: 400 },
      { x: 900, y: 400 },
      10,
    );
    expect(next.shapes.map((s) => s.id)).toEqual(['far']);
    expect(next.selectedIds).toEqual([]);
  });

  it('removes what a tap lands within its radius of', () => {
    const state = stateWith(crossed);
    const tap = { x: 511, y: 400 };
    expect(eraseShapesAlong(state, tap, tap, 10).shapes).toHaveLength(0);
    expect(eraseShapesAlong(state, tap, tap, 5)).toBe(state);
  });

  it('removes a small ellipse from its middle', () => {
    const ellipse: Shape = {
      id: 'e',
      kind: 'ellipse',
      x: 100,
      y: 100,
      width: 20,
      height: 20,
      strokeColor: '#000000',
      strokeWidth: 2,
      fillColor: null,
    };
    const middle = { x: 110, y: 110 };
    expect(eraseShapesAlong(stateWith(ellipse), middle, middle, 40).shapes).toHaveLength(0);
  });
});
