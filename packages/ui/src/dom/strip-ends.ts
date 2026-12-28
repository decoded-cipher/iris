/** What a strip shows at its two ends: a fade while there is more, and some give when pulled past. */

import { onResize } from './on-resize.js';
import { scrollAxis } from './reveal.js';

const FADE_PX = 32;
/** The most a strip gives, however far it is pulled. */
const STRETCH_LIMIT_PX = 130;
const STRETCH_EASE = 0.4;

/** Fade the ends of `strip` for as far as it can still scroll that way. */
export function fadeEnds(strip: HTMLElement): () => void {
  const update = (): void => {
    const isSideways = scrollAxis(strip) === 'x';
    const position = isSideways ? strip.scrollLeft : strip.scrollTop;
    const room = isSideways
      ? strip.scrollWidth - strip.clientWidth
      : strip.scrollHeight - strip.clientHeight;
    const fade = (left: number): string => `${Math.max(0, Math.min(FADE_PX, left))}px`;
    strip.style.setProperty('--iris-fade-start', fade(position));
    strip.style.setProperty('--iris-fade-end', fade(room - position));
  };
  strip.addEventListener('scroll', update, { passive: true });
  const stopWatching = onResize(update, strip);
  return () => {
    strip.removeEventListener('scroll', update);
    stopWatching();
  };
}

/** How far a strip gives when it is pulled `past` its end: less and less. */
export function stretchFor(past: number): number {
  const pull = Math.abs(past) * STRETCH_EASE;
  return (Math.sign(past) * pull * STRETCH_LIMIT_PX) / (pull + STRETCH_LIMIT_PX);
}

export interface Stretch {
  /** Pixels past the start when negative, past the end when positive; 0 to end it. */
  show(amount: number): void;
}

/**
 * Open a gap at an end of a strip. As padding: moving the items instead would change how far the
 * strip can scroll, and the browser would take the movement back.
 */
export function stretchOf(strip: HTMLElement, isSideways: boolean): Stretch {
  const [start, end] = isSideways
    ? (['paddingLeft', 'paddingRight'] as const)
    : (['paddingTop', 'paddingBottom'] as const);
  const own = getComputedStyle(strip);
  const ownStart = Number.parseFloat(own[start]) || 0;
  const ownEnd = Number.parseFloat(own[end]) || 0;
  return {
    show(amount) {
      strip.style[start] = amount < 0 ? `${ownStart - amount}px` : '';
      strip.style[end] = amount > 0 ? `${ownEnd + amount}px` : '';
      if (amount <= 0) return;
      if (isSideways) strip.scrollLeft = strip.scrollWidth;
      else strip.scrollTop = strip.scrollHeight;
    },
  };
}
