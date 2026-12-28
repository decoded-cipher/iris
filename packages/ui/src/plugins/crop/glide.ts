/** The picture moves on a little when a drag of it ends with a flick. */

import type { Point } from 'iris-editor-core';
import { reducedMotion } from '../../dom/reveal.js';

/** How long a glide takes to die down. */
const GLIDE_MS = 80;
/** The end of the drag that sets the speed. */
const SPEED_MS = 80;
/** Let go this long after the last move and the picture stays where it is. */
const REST_MS = 60;
const FRAME_MS = 16;

export interface SpeedMeter {
  add(x: number, y: number): void;
  /** Pixels per millisecond at the moment of letting go. */
  read(): Point;
}

export function createSpeedMeter(x: number, y: number): SpeedMeter {
  let moves = [{ x, y, time: performance.now() }];
  return {
    add(toX, toY) {
      const time = performance.now();
      const recent = moves.filter((move) => time - move.time <= SPEED_MS);
      moves = [...(recent.length > 0 ? recent : moves.slice(-1)), { x: toX, y: toY, time }];
    },
    read() {
      const [first, last] = [moves[0], moves.at(-1)];
      if (!first || !last || performance.now() - last.time > REST_MS) return { x: 0, y: 0 };
      const passed = Math.max(FRAME_MS, last.time - first.time);
      return { x: (last.x - first.x) / passed, y: (last.y - first.y) / passed };
    },
  };
}

export interface Glide {
  /** False when there is nothing to glide. Otherwise `onEnd` follows. */
  start(speed: Point): boolean;
  stop(): void;
}

export function createGlide(options: {
  readonly element: HTMLElement;
  /** Move the picture, in display pixels. */
  moveBy(dx: number, dy: number): void;
  onEnd(): void;
}): Glide {
  const { element, moveBy, onEnd } = options;
  let frame: number | undefined;

  function stop(): void {
    if (frame === undefined) return;
    cancelAnimationFrame(frame);
    frame = undefined;
    onEnd();
  }

  return {
    start(speed) {
      let left = { x: speed.x * GLIDE_MS, y: speed.y * GLIDE_MS };
      if (Math.hypot(left.x, left.y) < 1 || reducedMotion(element)) return false;
      let last = performance.now();
      const step = (now: number): void => {
        const share = 1 - Math.exp(-Math.max(0, now - last) / GLIDE_MS);
        last = now;
        moveBy(left.x * share, left.y * share);
        left = { x: left.x * (1 - share), y: left.y * (1 - share) };
        if (Math.hypot(left.x, left.y) < 0.5) stop();
        else frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      return true;
    },
    stop,
  };
}
