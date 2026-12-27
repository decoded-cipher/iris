import type { ArrowEnd } from 'inovus-iris-core';
import { buildField } from '../../dom/field.js';

export interface ArrowEndsValue {
  readonly start: ArrowEnd;
  readonly end: ArrowEnd;
}

const END_LABELS: Record<ArrowEnd, string> = {
  none: 'None',
  arrow: 'Arrow',
  'arrow-outline': 'Open arrow',
  circle: 'Circle',
  square: 'Square',
  bar: 'Bar',
};

/** Pickers for what an arrow or line draws at its start and end. */
export function buildArrowEnds(onChange: (side: 'start' | 'end', value: ArrowEnd) => void): {
  readonly container: HTMLElement;
  set(ends: ArrowEndsValue | null): void;
} {
  const container = document.createElement('span');
  container.className = 'iris-annotate-ends';
  container.hidden = true;

  function addPicker(side: 'start' | 'end', text: string): HTMLSelectElement {
    const select = document.createElement('select');
    select.className = 'iris-annotate-font';
    select.dataset.side = side;
    select.setAttribute('aria-label', `Line ${side}`);
    for (const [value, name] of Object.entries(END_LABELS)) select.add(new Option(name, value));
    // Every option value is a key of END_LABELS.
    select.addEventListener('change', () => onChange(side, select.value as ArrowEnd));
    container.appendChild(buildField(text, select));
    return select;
  }

  const start = addPicker('start', 'Start');
  const end = addPicker('end', 'End');
  return {
    container,
    set(ends) {
      container.hidden = ends === null;
      if (!ends) return;
      start.value = ends.start;
      end.value = ends.end;
    },
  };
}
