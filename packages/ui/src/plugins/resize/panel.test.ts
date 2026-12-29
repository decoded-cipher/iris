/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { createKit } from '../../kit.js';
import { buildResizePanel } from './panel.js';

describe('buildResizePanel', () => {
  it.each([
    [1200, '8000'],
    [9000, '9000'],
  ])('lets a picture %d pixels wide have up to %s', (width, max) => {
    const panel = buildResizePanel({ kit: createKit(), onSide: () => {}, onLock: () => {} });
    const [value, height] = [
      { value: width, set: false },
      { value: 300, set: false },
    ];
    panel.show({ width: value, height, locked: false, original: { width, height: 300 } });
    const [widthInput, heightInput] = panel.container.querySelectorAll('input');
    expect(widthInput?.max).toBe(max);
    expect(heightInput?.max).toBe('8000');
  });
});
