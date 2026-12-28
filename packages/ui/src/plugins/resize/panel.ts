import { RESIZE_MAX_DIMENSION, RESIZE_MIN_DIMENSION, type Size } from 'iris-editor-core';
import { icon } from '../../icons.js';

type Side = 'width' | 'height';

export interface ResizePanelOptions {
  /** `null` when the box was emptied. */
  onSide(side: Side, pixels: number | null): void;
  onLock(locked: boolean): void;
}

export interface ResizePanel {
  readonly container: HTMLElement;
  show(state: {
    /** A side that was not `set` is only suggested, in the empty box. */
    readonly width: { readonly value: number; readonly set: boolean };
    readonly height: { readonly value: number; readonly set: boolean };
    readonly locked: boolean;
    readonly original: Size;
  }): void;
}

export function buildResizePanel(options: ResizePanelOptions): ResizePanel {
  const container = document.createElement('div');
  container.className = 'iris-resize-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Size');
  container.title = `Up to ${RESIZE_MAX_DIMENSION} pixels on each side`;

  const width = buildSide('width', 'Width in pixels', 'W');
  const height = buildSide('height', 'Height in pixels', 'H');
  const lock = document.createElement('button');
  lock.type = 'button';
  lock.className = 'iris-resize-lock';
  lock.setAttribute('aria-label', 'Lock the shape');
  lock.title = 'Lock the shape';
  lock.addEventListener('click', () =>
    options.onLock(lock.getAttribute('aria-pressed') !== 'true'),
  );
  // The picture is only seen, so the size is also said.
  const summary = document.createElement('span');
  summary.className = 'iris-visually-hidden iris-resize-summary';
  summary.setAttribute('aria-live', 'polite');
  container.append(width.box, lock, height.box, summary);

  function buildSide(
    side: Side,
    label: string,
    letter: string,
  ): { box: HTMLElement; input: HTMLInputElement } {
    const box = document.createElement('label');
    box.className = 'iris-resize-field';
    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'iris-resize-input';
    input.min = String(RESIZE_MIN_DIMENSION);
    input.max = String(RESIZE_MAX_DIMENSION);
    input.step = '1';
    input.inputMode = 'numeric';
    input.setAttribute('aria-label', label);
    // On `change`, so half a number never resizes the picture.
    input.addEventListener('change', () => {
      const pixels = input.valueAsNumber;
      options.onSide(side, Number.isFinite(pixels) ? pixels : null);
    });
    const suffix = document.createElement('span');
    suffix.setAttribute('aria-hidden', 'true');
    suffix.textContent = letter;
    box.append(input, suffix);
    return { box, input };
  }

  return {
    container,
    show(state) {
      for (const [{ input }, { value, set }] of [
        [width, state.width],
        [height, state.height],
      ] as const) {
        input.placeholder = String(value);
        input.value = set ? String(value) : '';
      }
      lock.setAttribute('aria-pressed', String(state.locked));
      lock.innerHTML = icon(state.locked ? 'lockClosed' : 'lockOpen');
      const { original } = state;
      const now = `${state.width.value} × ${state.height.value} pixels`;
      const before = `${original.width} × ${original.height}`;
      summary.textContent =
        now === `${before} pixels` ? `Original size, ${now}` : `${now}, was ${before}`;
    },
  };
}
