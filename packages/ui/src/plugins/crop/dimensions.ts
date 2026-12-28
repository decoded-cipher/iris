import type { Rect } from 'iris-editor-core';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';
import { CROP_TEXT } from './text.js';

export interface CropDimensionsRow {
  readonly container: HTMLDivElement;
  sync(rect: Rect): void;
  setBounds(bounds: Rect): void;
}

interface BuildCropDimensionsRowOptions {
  readonly kit: Kit;
  readonly initial: Rect;
  readonly bounds: Rect;
  onCommit(rect: Rect): void;
}

/** Four numeric inputs (x/y/w/h) committing on blur or Enter. Caller clamps to image bounds. */
export function buildCropDimensionsRow(options: BuildCropDimensionsRowOptions): CropDimensionsRow {
  const container = document.createElement('div');
  container.className = 'iris-crop-dims';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', options.kit.text(CROP_TEXT).position);

  const text = options.kit.text(SELECTION_TEXT);
  const field = (label: string, value: number): ReturnType<typeof makeNumericInput> =>
    makeNumericInput(label, fillIn(text.inPixels, { name: label }), value);
  const xInput = field(text.left, options.initial.x);
  const yInput = field(text.top, options.initial.y);
  const wInput = field(text.width, options.initial.width);
  const hInput = field(text.height, options.initial.height);

  function readRect(): Rect {
    return {
      x: Math.round(xInput.input.valueAsNumber),
      y: Math.round(yInput.input.valueAsNumber),
      width: Math.round(wInput.input.valueAsNumber),
      height: Math.round(hInput.input.valueAsNumber),
    };
  }

  for (const field of [xInput, yInput, wInput, hInput]) {
    field.input.addEventListener('change', () => {
      const next = readRect();
      if (!Number.isFinite(next.x + next.y + next.width + next.height)) return;
      options.onCommit(next);
    });
  }

  container.appendChild(xInput.wrapper);
  container.appendChild(yInput.wrapper);
  container.appendChild(wInput.wrapper);
  container.appendChild(hInput.wrapper);

  function sync(rect: Rect): void {
    if (xInput.input.valueAsNumber !== rect.x) xInput.input.value = String(Math.round(rect.x));
    if (yInput.input.valueAsNumber !== rect.y) yInput.input.value = String(Math.round(rect.y));
    if (wInput.input.valueAsNumber !== rect.width)
      wInput.input.value = String(Math.round(rect.width));
    if (hInput.input.valueAsNumber !== rect.height)
      hInput.input.value = String(Math.round(rect.height));
  }

  function setBounds({ x, y, width, height }: Rect): void {
    setRange(xInput.input, x, x + width);
    setRange(yInput.input, y, y + height);
    setRange(wInput.input, 1, width);
    setRange(hInput.input, 1, height);
  }
  setBounds(options.bounds);

  return { container, sync, setBounds };
}

function setRange(input: HTMLInputElement, min: number, max: number): void {
  input.min = String(min);
  input.max = String(max);
  // The number pad on an iPhone has no minus sign.
  if (min < 0) input.removeAttribute('inputmode');
  else input.setAttribute('inputmode', 'numeric');
}

function makeNumericInput(
  label: string,
  name: string,
  value: number,
): { wrapper: HTMLLabelElement; input: HTMLInputElement } {
  const wrapper = document.createElement('label');
  wrapper.className = 'iris-crop-dims-field';

  const labelSpan = document.createElement('span');
  labelSpan.className = 'iris-crop-dims-label';
  labelSpan.textContent = label;

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'iris-crop-dims-input';
  input.step = '1';
  input.value = String(Math.round(value));
  input.setAttribute('aria-label', name);

  wrapper.appendChild(labelSpan);
  wrapper.appendChild(input);
  return { wrapper, input };
}
