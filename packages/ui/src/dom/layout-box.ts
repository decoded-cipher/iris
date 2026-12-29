/**
 * Sizes and places in the editor's own pixels. A page can show the editor larger or smaller
 * than it is laid out, with a CSS `scale()` or while a pop-up around it zooms in, and
 * `getBoundingClientRect` and the pointer are in the page's pixels.
 */

import type { Point, Size } from 'iris-editor-core';

export interface Box extends Size {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export function layoutSize(element: HTMLElement): Size {
  const { width, height } = element.getBoundingClientRect();
  return {
    width: laidOut(width, element.offsetWidth),
    height: laidOut(height, element.offsetHeight),
  };
}

/** `offsetWidth` leaves the scale out but is rounded, so it is only used when there is one. */
function laidOut(shown: number, rounded: number): number {
  return rounded === 0 || Math.abs(shown - rounded) < 1 ? shown : rounded;
}

/** How many of the page's pixels one pixel of `element` takes up. */
export function shownScale(element: HTMLElement): Point {
  const shown = element.getBoundingClientRect();
  const { width, height } = layoutSize(element);
  return {
    x: width > 0 && shown.width > 0 ? shown.width / width : 1,
    y: height > 0 && shown.height > 0 ? shown.height / height : 1,
  };
}

/** A point on the page, from the top left of `element`. */
export function clientToElement(element: HTMLElement, clientX: number, clientY: number): Point {
  const { left, top } = element.getBoundingClientRect();
  const scale = shownScale(element);
  return { x: (clientX - left) / scale.x, y: (clientY - top) / scale.y };
}

/** Where `element` is in `host`. */
export function boxIn(host: HTMLElement, element: HTMLElement): Box {
  const from = element.getBoundingClientRect();
  const { x: left, y: top } = clientToElement(host, from.left, from.top);
  const { x: right, y: bottom } = clientToElement(host, from.right, from.bottom);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
