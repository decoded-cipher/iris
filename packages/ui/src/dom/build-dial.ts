/**
 * Dial: a ruler of dots that slides under a fixed centre reading. A real range
 * input underneath carries keyboard and screen-reader use.
 */

import { shownScale } from './layout-box.js';

export interface DialOptions {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Units between dots; every fifth dot is larger. */
  readonly tick: number;
  readonly value: number;
  format(value: number): string;
  onInput(value: number): void;
  /** Once per drag or key press. */
  onCommit(): void;
}

export interface Dial {
  readonly container: HTMLDivElement;
  readonly input: HTMLInputElement;
  setValue(value: number): void;
}

const TICK_PX = 10;
const MAJOR_EVERY = 5;

export function buildDial(options: DialOptions): Dial {
  const { min, max, step, tick } = options;
  const pxPerUnit = TICK_PX / tick;
  let value = options.value;

  const container = document.createElement('div');
  container.className = 'iris-dial';

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'iris-dial-input';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.setAttribute('aria-label', options.label);

  const track = document.createElement('div');
  track.className = 'iris-dial-track';
  track.setAttribute('aria-hidden', 'true');
  for (let at = min; at <= max + 1e-9; at += tick) {
    const dot = document.createElement('span');
    dot.className = 'iris-dial-dot';
    if (Math.round(at / tick) % MAJOR_EVERY === 0) dot.dataset.major = '';
    dot.style.left = `${at * pxPerUnit}px`;
    track.appendChild(dot);
  }

  const dots = document.createElement('div');
  dots.className = 'iris-dial-window';
  dots.appendChild(track);

  const readout = document.createElement('span');
  readout.className = 'iris-dial-readout';
  readout.setAttribute('aria-hidden', 'true');

  container.append(input, dots, readout);

  function setValue(next: number): void {
    value = next;
    const text = options.format(next);
    if (input.valueAsNumber !== next) input.value = String(next);
    input.setAttribute('aria-valuetext', text);
    readout.textContent = text;
    track.style.transform = `translateX(${-next * pxPerUnit}px)`;
  }

  function change(next: number): void {
    const snapped = Math.round(next / step) * step;
    const clamped = Math.min(max, Math.max(min, snapped));
    // Trim float noise such as 0.30000000000000004.
    const clean = Number(clamped.toFixed(4));
    if (clean === value) return;
    setValue(clean);
    options.onInput(clean);
  }

  input.addEventListener('input', () => change(input.valueAsNumber));
  input.addEventListener('change', () => options.onCommit());

  container.addEventListener('pointerdown', (start) => {
    if (start.button !== 0) return;
    start.preventDefault();
    input.focus({ preventScroll: true });
    container.setPointerCapture(start.pointerId);
    const from = value;
    const pxOnPage = pxPerUnit * shownScale(container).x;
    const onMove = (event: PointerEvent): void => {
      if (event.pointerId === start.pointerId) {
        change(from - (event.clientX - start.clientX) / pxOnPage);
      }
    };
    const onEnd = (event: PointerEvent): void => {
      if (event.pointerId !== start.pointerId) return;
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerup', onEnd);
      container.removeEventListener('pointercancel', onEnd);
      // Even when the drag ends where it began: the caller tracks each drag's start.
      options.onCommit();
    };
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerup', onEnd);
    container.addEventListener('pointercancel', onEnd);
  });
  container.addEventListener('dblclick', () => {
    if (value === 0) return;
    change(0);
    options.onCommit();
  });

  setValue(value);
  return { container, input, setValue };
}
