import type { ArrowEnd } from 'inovus-iris-core';
import { buildDropdown, type Dropdown } from '../../dom/dropdown.js';
import { buildField } from '../../dom/field.js';

export interface ArrowEndsValue {
  readonly start: ArrowEnd;
  readonly end: ArrowEnd;
}

const ENDS: ReadonlyArray<{ readonly value: ArrowEnd; readonly label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'arrow', label: 'Arrow' },
  { value: 'arrow-outline', label: 'Open arrow' },
  { value: 'circle', label: 'Circle' },
  { value: 'square', label: 'Square' },
  { value: 'bar', label: 'Bar' },
];

/** Pickers for what an arrow or line draws at its start and end. */
export function buildArrowEnds(onChange: (side: 'start' | 'end', value: ArrowEnd) => void): {
  readonly container: HTMLElement;
  set(ends: ArrowEndsValue | null): void;
} {
  const container = document.createElement('span');
  container.className = 'iris-annotate-ends';
  container.hidden = true;

  function addPicker(side: 'start' | 'end', text: string): Dropdown<ArrowEnd> {
    const picker = buildDropdown<ArrowEnd>({
      label: `Line ${side}`,
      className: 'iris-annotate-font',
      items: ENDS,
      value: 'none',
      onChange: (value) => onChange(side, value),
    });
    picker.button.dataset.side = side;
    container.appendChild(buildField(text, picker.button));
    return picker;
  }

  const start = addPicker('start', 'Start');
  const end = addPicker('end', 'End');
  return {
    container,
    set(ends) {
      container.hidden = ends === null;
      if (!ends) return;
      start.set(ends.start);
      end.set(ends.end);
    },
  };
}
