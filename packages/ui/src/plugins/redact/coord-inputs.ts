/**
 * Per-region coordinate-input row for the redact plugin's keyboard
 * placement path. Same shape as the annotate
 * plugin's coord-inputs.ts but with one shape kind (rect) and four
 * fields (Left, Top, Width, Height).
 */

import type { RedactRegion } from 'iris-editor-core';
import { SELECTION_TEXT } from '../../dom/text.js';
import { fillIn, type Kit } from '../../kit.js';

export interface RedactCoordInputsOptions {
  readonly kit: Kit;
  onRegionChanged(region: RedactRegion): void;
}

export interface RedactCoordInputsHandle {
  readonly container: HTMLDivElement;
  /** Show inputs for the given region, or hide when null. */
  updateForRegion(region: RedactRegion | null): void;
  destroy(): void;
}

interface FieldSpec {
  readonly id: 'x' | 'y' | 'width' | 'height';
  readonly name: 'left' | 'top' | 'width' | 'height';
  readonly min?: number;
}

const FIELDS: ReadonlyArray<FieldSpec> = [
  { id: 'x', name: 'left' },
  { id: 'y', name: 'top' },
  { id: 'width', name: 'width', min: 1 },
  { id: 'height', name: 'height', min: 1 },
];

export function buildRedactCoordInputs(options: RedactCoordInputsOptions): RedactCoordInputsHandle {
  const text = options.kit.text(SELECTION_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-redact-coords';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', text.areaPosition);
  container.hidden = true;

  let activeRegion: RedactRegion | null = null;
  const inputs = new Map<FieldSpec['id'], HTMLInputElement>();

  for (const spec of FIELDS) {
    const wrapper = document.createElement('label');
    wrapper.className = 'iris-redact-coords-field';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'iris-redact-coords-label';
    labelSpan.textContent = text[spec.name];

    const input = document.createElement('input');
    input.type = 'number';
    input.className = 'iris-redact-coords-input';
    input.dataset.field = spec.id;
    input.step = '1';
    input.inputMode = 'numeric';
    if (spec.min !== undefined) input.min = String(spec.min);
    input.setAttribute('aria-label', fillIn(text.inPixels, { name: text[spec.name] }));
    input.addEventListener('change', onAnyInputChange);

    wrapper.appendChild(labelSpan);
    wrapper.appendChild(input);
    container.appendChild(wrapper);
    inputs.set(spec.id, input);
  }

  function syncValuesFromRegion(region: RedactRegion): void {
    const setVal = (id: FieldSpec['id'], value: number): void => {
      const el = inputs.get(id);
      if (!el) return;
      const next = String(Math.round(value));
      // Skip the assignment if the user is mid-edit on the input —
      // overwriting a focused, partially-typed value is the most
      // surprising thing an a11y helper can do.
      if (document.activeElement === el) return;
      if (el.value !== next) el.value = next;
    };
    setVal('x', region.x);
    setVal('y', region.y);
    setVal('width', region.width);
    setVal('height', region.height);
  }

  function onAnyInputChange(): void {
    if (!activeRegion) return;
    const x = readNumber('x');
    const y = readNumber('y');
    const width = readNumber('width');
    const height = readNumber('height');
    if (![x, y, width, height].every(Number.isFinite)) return;
    const next: RedactRegion = {
      ...activeRegion,
      x,
      y,
      width,
      height,
    };
    if (
      next.x === activeRegion.x &&
      next.y === activeRegion.y &&
      next.width === activeRegion.width &&
      next.height === activeRegion.height
    ) {
      return;
    }
    activeRegion = next;
    options.onRegionChanged(next);
  }

  function readNumber(id: FieldSpec['id']): number {
    const el = inputs.get(id);
    if (!el) return Number.NaN;
    const value = Math.round(el.valueAsNumber);
    const min = FIELDS.find((spec) => spec.id === id)?.min;
    if (min === undefined || !(value < min)) return value;
    el.value = String(min);
    return min;
  }

  return {
    container,
    updateForRegion(region): void {
      if (!region) {
        activeRegion = null;
        container.hidden = true;
        return;
      }
      activeRegion = region;
      syncValuesFromRegion(region);
      container.hidden = false;
    },
    destroy(): void {
      container.replaceChildren();
      inputs.clear();
      container.remove();
    },
  };
}
