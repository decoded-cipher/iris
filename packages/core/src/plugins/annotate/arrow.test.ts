import { describe, expect, it } from 'vitest';
import { paintArrow } from './arrow.js';
import type { ArrowEnd, ArrowShape } from './state.js';

/** Paint a line from 0 to 200 with this end, and note where the shaft stops and what is drawn. */
function paint(endCap: ArrowEnd): { shaftEnd: number; calls: string[]; radius: number } {
  const calls: string[] = [];
  let shaftEnd = 0;
  let radius = 0;
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) => {
      if (name === 'lineTo') return (x: number) => (shaftEnd ||= x);
      if (name === 'arc') return (_x: number, _y: number, r: number) => (radius = r);
      return () => calls.push(name);
    },
    set: () => true,
  });
  const shape = { id: 'a', kind: 'arrow', x1: 0, y1: 0, x2: 200, y2: 0, color: '#f00' };
  paintArrow(
    ctx as unknown as CanvasRenderingContext2D,
    { ...shape, strokeWidth: 4, startCap: 'none', endCap } as ArrowShape,
  );
  return { shaftEnd, calls, radius };
}

describe('line ends', () => {
  it('stops the line where a hollow end begins, so nothing shows inside it', () => {
    for (const end of ['circle-outline', 'square-outline'] as const) {
      const { shaftEnd, calls } = paint(end);
      expect(shaftEnd).toBe(182);
      expect(calls).not.toContain('fill');
    }
  });

  it('keeps the outer edge of a hollow end where a solid one has it', () => {
    expect(paint('circle').radius).toBe(9);
    expect(paint('circle-outline').radius).toBe(9 - 4 / 2);
  });

  it('fills a solid end', () => {
    expect(paint('square').calls).toContain('fill');
  });
});
