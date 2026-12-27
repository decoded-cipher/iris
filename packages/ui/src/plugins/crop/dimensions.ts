import type { Rect } from '@magicpages/kalotyp-core';

export interface CropDimensionsRow {
  readonly container: HTMLDivElement;
  sync(rect: Rect): void;
}

interface BuildCropDimensionsRowOptions {
  readonly initial: Rect;
  readonly bounds: { readonly width: number; readonly height: number };
  onCommit(rect: Rect): void;
}

/** Four numeric inputs (x/y/w/h) committing on blur or Enter. Caller clamps to image bounds. */
export function buildCropDimensionsRow(options: BuildCropDimensionsRowOptions): CropDimensionsRow {
  const container = document.createElement('div');
  container.className = 'kalotyp-crop-dims';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Crop region dimensions');

  const xInput = makeNumericInput('Left', options.initial.x, 0, options.bounds.width);
  const yInput = makeNumericInput('Top', options.initial.y, 0, options.bounds.height);
  const wInput = makeNumericInput('Width', options.initial.width, 1, options.bounds.width);
  const hInput = makeNumericInput('Height', options.initial.height, 1, options.bounds.height);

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

  return { container, sync };
}

function makeNumericInput(
  label: string,
  value: number,
  min: number,
  max: number,
): { wrapper: HTMLLabelElement; input: HTMLInputElement } {
  const wrapper = document.createElement('label');
  wrapper.className = 'kalotyp-crop-dims-field';

  const labelSpan = document.createElement('span');
  labelSpan.className = 'kalotyp-crop-dims-label';
  labelSpan.textContent = label;

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'kalotyp-crop-dims-input';
  input.min = String(min);
  input.max = String(max);
  input.step = '1';
  input.value = String(Math.round(value));
  input.inputMode = 'numeric';
  input.setAttribute('aria-label', `${label} (pixels)`);

  wrapper.appendChild(labelSpan);
  wrapper.appendChild(input);
  return { wrapper, input };
}
