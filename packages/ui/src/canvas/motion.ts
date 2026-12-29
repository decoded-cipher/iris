/** Movement of the picture itself: gliding between tools, turning and mirroring. */

import type { Point, Rect, ViewportController } from 'iris-editor-core';
import { shownScale } from '../dom/layout-box.js';
import { reducedMotion } from '../dom/reveal.js';

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const GLIDE_MS = 360;
const TURN_MS = 320;

/** Where the picture is on the page right now, in the editor's own pixels. */
export function pictureOnPage(stage: HTMLElement, controller: ViewportController): Rect | null {
  const { shown } = controller;
  if (!shown || shown.width <= 0) return null;
  const { x, y } = placeOnPage(stage);
  return { ...shown, x: x + shown.x, y: y + shown.y };
}

function placeOnPage(stage: HTMLElement): Point {
  const { left, top } = stage.getBoundingClientRect();
  const scale = shownScale(stage);
  return { x: left / scale.x, y: top / scale.y };
}

/**
 * Move the picture from where it was to where the new tool draws it. Only the
 * canvases move, so pointer positions are right from the first moment. A picture
 * whose shape changed fades in instead.
 */
export function glidePicture(
  stage: HTMLElement,
  controller: ViewportController,
  from: Rect | null,
): void {
  if (!canAnimate(stage)) return;
  // Runs after the tool's own resize observer and before the browser paints,
  // so the picture's final place is known and never flashes up first.
  const observer = new ResizeObserver(() => {
    observer.disconnect();
    const to = pictureOnPage(stage, controller);
    if (!to) return;
    const page = placeOnPage(stage);
    const x = to.x - page.x;
    const y = to.y - page.y;
    let start: Keyframe = { opacity: 0, transform: 'scale(0.985)' };
    let origin: Point | undefined;
    if (from && Math.abs((from.width * to.height) / (from.height * to.width) - 1) < 0.02) {
      const scale = from.width / to.width;
      const dx = from.x - page.x - x * scale;
      const dy = from.y - page.y - y * scale;
      if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) < 1 && Math.abs(scale - 1) < 0.002) {
        return;
      }
      start = { transform: `translate(${dx}px, ${dy}px) scale(${scale})` };
      origin = { x: 0, y: 0 };
    }
    run(stage, start, GLIDE_MS, origin);
  });
  observer.observe(stage);
}

/** Animate the picture into its new orientation. `before` is the transform that undoes the change. */
export function turnPicture(
  stage: HTMLElement,
  controller: ViewportController | undefined,
  before: string,
): void {
  if (!canAnimate(stage)) return;
  const shown = controller?.shown;
  const origin = shown && { x: shown.x + shown.width / 2, y: shown.y + shown.height / 2 };
  run(stage, { transform: before }, TURN_MS, origin);
}

function canAnimate(stage: HTMLElement): boolean {
  return typeof stage.animate === 'function' && !reducedMotion(stage);
}

/** `origin` is the point of the stage that stays still; the canvas's own middle if left out. */
function run(stage: HTMLElement, start: Keyframe, duration: number, origin?: Point | null): void {
  for (const canvas of stage.querySelectorAll<HTMLCanvasElement>(
    'canvas:not(.iris-stage-overlay)',
  )) {
    for (const running of canvas.getAnimations()) running.cancel();
    // A canvas that covers more than the stage starts before it.
    const transformOrigin = origin
      ? `${origin.x - canvas.offsetLeft}px ${origin.y - canvas.offsetTop}px`
      : 'center';
    canvas.animate(
      [
        { ...start, transformOrigin },
        { opacity: 1, transform: 'none', transformOrigin },
      ],
      { duration, easing: EASE },
    );
  }
  // The crop's frame and the handles would be in the wrong place until the picture arrives.
  for (const layer of stage.querySelectorAll(
    '.iris-stage-overlay, .iris-handles, .iris-annotate-handles, .iris-redact-handles',
  )) {
    layer.animate({ opacity: [0, 0, 1] }, { duration: duration + 120, easing: 'ease-out' });
  }
}
