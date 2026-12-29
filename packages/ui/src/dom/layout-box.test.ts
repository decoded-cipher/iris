/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { boxIn, clientToElement, layoutSize, shownScale } from './layout-box.js';

/** jsdom lays nothing out: where the page shows it, and how wide and high it is without a scale. */
function box(shown: [number, number, number, number], width: number, height: number): HTMLElement {
  const [x, y, shownWidth, shownHeight] = shown;
  const element = document.createElement('div');
  const rect = { left: x, top: y, right: x + shownWidth, bottom: y + shownHeight };
  Object.defineProperties(element, {
    offsetWidth: { value: width },
    offsetHeight: { value: height },
    getBoundingClientRect: { value: () => ({ ...rect, width: shownWidth, height: shownHeight }) },
  });
  return element;
}

describe('an element that the page scales', () => {
  const host = box([100, 50, 400, 300], 800, 600);

  it('keeps the size it is laid out in', () => {
    expect(layoutSize(host)).toEqual({ width: 800, height: 600 });
    expect(shownScale(host)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('has points and other elements where they are inside it', () => {
    expect(clientToElement(host, 150, 100)).toEqual({ x: 100, y: 100 });
    expect(boxIn(host, box([110, 60, 50, 20], 100, 40))).toEqual({
      left: 20,
      top: 20,
      right: 120,
      bottom: 60,
      width: 100,
      height: 40,
    });
  });
});

describe('an element shown as it is laid out', () => {
  it('keeps the part of a pixel that `offsetWidth` rounds away', () => {
    const element = box([0, 0, 820.4, 503.6], 820, 504);
    expect(layoutSize(element)).toEqual({ width: 820.4, height: 503.6 });
    expect(shownScale(element)).toEqual({ x: 1, y: 1 });
  });
});
