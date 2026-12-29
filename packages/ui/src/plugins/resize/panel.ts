import { RESIZE_MAX_DIMENSION, RESIZE_MIN_DIMENSION, type Size } from 'iris-editor-core';
import { fillIn, type Kit } from '../../kit.js';
import { RESIZE_TEXT } from './text.js';

type Side = 'width' | 'height';

export interface ResizePanelOptions {
  readonly kit: Kit;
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
  const { kit } = options;
  const text = kit.text(RESIZE_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-resize-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', text.size);
  container.title = fillIn(text.limit, { max: RESIZE_MAX_DIMENSION });

  const width = buildSide('width', text.width, text.widthShort);
  const height = buildSide('height', text.height, text.heightShort);
  const lock = document.createElement('button');
  lock.type = 'button';
  lock.className = 'iris-resize-lock';
  lock.title = text.lock;
  lock.setAttribute('aria-label', lock.title);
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
      lock.innerHTML = kit.icon(state.locked ? 'lockClosed' : 'lockOpen');
      const { original } = state;
      // A picture that is already larger may keep its size.
      width.input.max = String(Math.max(RESIZE_MAX_DIMENSION, original.width));
      height.input.max = String(Math.max(RESIZE_MAX_DIMENSION, original.height));
      const size = { width: state.width.value, height: state.height.value };
      const isOriginal = size.width === original.width && size.height === original.height;
      summary.textContent = fillIn(isOriginal ? text.originalSize : text.newSize, {
        ...size,
        oldWidth: original.width,
        oldHeight: original.height,
      });
    },
  };
}
