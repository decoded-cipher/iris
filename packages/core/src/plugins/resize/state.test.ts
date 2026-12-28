import { describe, expect, it } from 'vitest';
import {
  clearSide,
  effectivePercent,
  initialResizeState,
  isResizeNoOp,
  MAX_DIMENSION,
  resolveOutputSize,
  setHeightPx,
  setLockAspect,
  setPercent,
  setWidthPx,
} from './state.js';

describe('initialResizeState', () => {
  it('is a 1× scale on both axes that stretches nothing', () => {
    expect(initialResizeState()).toEqual({ scaleX: 1, scaleY: 1, lockAspect: false });
  });
});

describe('resolveOutputSize', () => {
  it('produces exact integers; 1000 × 33.3% = 333', () => {
    const upstream = { width: 1000, height: 1000 };
    const state = setPercent(initialResizeState(), 33.3, upstream);
    const { width, height } = resolveOutputSize(state, upstream);
    expect(width).toBe(333);
    expect(height).toBe(333);
  });

  it('rounds half-pixels to the nearest integer', () => {
    const upstream = { width: 333, height: 333 };
    const state = setPercent(initialResizeState(), 50, upstream);
    const { width, height } = resolveOutputSize(state, upstream);
    expect(width).toBe(167);
    expect(height).toBe(167);
  });

  it('clamps to the soft maximum dimension', () => {
    const upstream = { width: 4000, height: 4000 };
    const state = setPercent(initialResizeState(), 500, upstream);
    const { width, height } = resolveOutputSize(state, upstream);
    expect(width).toBe(MAX_DIMENSION);
    expect(height).toBe(MAX_DIMENSION);
  });

  it('keeps the shape of a wide picture at the maximum', () => {
    const upstream = { width: 4000, height: 1000 };
    const state = setPercent(initialResizeState(), 500, upstream);
    expect(resolveOutputSize(state, upstream)).toEqual({ width: 8000, height: 2000 });
    const unlocked = setLockAspect(state, false);
    expect(resolveOutputSize(unlocked, upstream)).toEqual({ width: 8000, height: 2000 });
  });

  it('leaves a picture that is already past the maximum alone', () => {
    const upstream = { width: 8160, height: 6120 };
    expect(resolveOutputSize(initialResizeState(), upstream)).toEqual(upstream);
  });

  it('clamps below 1px to 1', () => {
    const upstream = { width: 100, height: 100 };
    const state = setPercent(initialResizeState(), 0, upstream);
    const { width } = resolveOutputSize(state, upstream);
    expect(width).toBe(1);
  });
});

describe('setting the sides', () => {
  const upstream = { width: 1000, height: 500 };
  const wide = setWidthPx(initialResizeState(), 250, upstream);

  it('lets the other side follow until it is set too', () => {
    expect(wide.auto).toBe('height');
    expect(resolveOutputSize(wide, upstream)).toEqual({ width: 250, height: 125 });
    const both = setHeightPx(wide, 400, upstream);
    expect(both.auto).toBeUndefined();
    expect(resolveOutputSize(both, upstream)).toEqual({ width: 250, height: 400 });
    const wider = setWidthPx(both, 500, upstream);
    expect(resolveOutputSize(wider, upstream)).toEqual({ width: 500, height: 400 });
  });

  it('works the same from the height', () => {
    const tall = setHeightPx(initialResizeState(), 1000, upstream);
    expect(tall.auto).toBe('width');
    expect(resolveOutputSize(tall, upstream)).toEqual({ width: 2000, height: 1000 });
  });

  it('keeps a stretched shape once it is locked', () => {
    const locked = setLockAspect(setHeightPx(wide, 250, upstream), true);
    expect(resolveOutputSize(locked, upstream)).toEqual({ width: 250, height: 250 });
    expect(resolveOutputSize(setWidthPx(locked, 100, upstream), upstream)).toEqual({
      width: 100,
      height: 100,
    });
  });

  it('holds the shape at the largest size', () => {
    const tall = setHeightPx(initialResizeState(), 7000, upstream);
    expect(resolveOutputSize(tall, upstream)).toEqual({ width: 8000, height: 4000 });
  });

  it('goes back when a side is cleared', () => {
    expect(isResizeNoOp(clearSide(wide, 'width'))).toBe(true);
    const both = setHeightPx(wide, 400, upstream);
    expect(resolveOutputSize(clearSide(both, 'height'), upstream)).toEqual({
      width: 250,
      height: 125,
    });
    expect(clearSide(wide, 'height')).toBe(wide);
  });
});

describe('setPercent', () => {
  it('applies uniformly to both axes regardless of lock', () => {
    const start = setLockAspect(initialResizeState(), false);
    const state = setPercent(start, 50, { width: 100, height: 100 });
    expect(state.scaleX).toBeCloseTo(0.5, 9);
    expect(state.scaleY).toBeCloseTo(0.5, 9);
  });

  it('treats non-positive percentages as a tiny floor (1%)', () => {
    expect(
      setPercent(initialResizeState(), -5, { width: 100, height: 100 }).scaleX,
    ).toBeGreaterThan(0);
  });
});

describe('setLockAspect', () => {
  it('is a no-op when the lock state is unchanged', () => {
    const start = initialResizeState();
    expect(setLockAspect(start, false)).toBe(start);
  });
});

describe('isResizeNoOp', () => {
  it('detects the identity scale', () => {
    expect(isResizeNoOp(initialResizeState())).toBe(true);
  });

  it('returns false for non-1 scales', () => {
    expect(isResizeNoOp(setPercent(initialResizeState(), 99, { width: 100, height: 100 }))).toBe(
      false,
    );
  });
});

describe('effectivePercent', () => {
  it('returns the larger of the two scales as a percent rounded to 1 decimal', () => {
    const skewed: import('./state.js').ResizeState = {
      scaleX: 0.4444,
      scaleY: 0.6789,
      lockAspect: false,
    };
    expect(effectivePercent(skewed)).toBeCloseTo(67.9, 1);
  });
});
