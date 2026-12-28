/** The colour dot in the panel, and the popover of colours it opens. */

import { expandHex, parseHex } from '../../dom/hex.js';
import { type NestedModalHandle, openNestedModal } from '../../dom/nested-modal.js';

export const PRESET_COLORS: ReadonlyArray<{ readonly value: string; readonly name: string }> = [
  { value: '#ff3b30', name: 'Red' },
  { value: '#ff9500', name: 'Orange' },
  { value: '#ffcc00', name: 'Yellow' },
  { value: '#34c759', name: 'Green' },
  { value: '#00c7be', name: 'Teal' },
  { value: '#007aff', name: 'Blue' },
  { value: '#5856d6', name: 'Indigo' },
  { value: '#af52de', name: 'Purple' },
  { value: '#ff2d55', name: 'Pink' },
  { value: '#ffffff', name: 'White' },
  { value: '#8e8e93', name: 'Grey' },
  { value: '#000000', name: 'Black' },
];

export interface ColorButton {
  readonly button: HTMLButtonElement;
  readonly hexInput: HTMLInputElement;
  readonly swatches: ReadonlyArray<HTMLButtonElement>;
  set(color: string): void;
  close(): void;
}

export function buildColorButton(initial: string, onChange: (color: string) => void): ColorButton {
  let current = expandHex(initial);
  let popover: NestedModalHandle | undefined;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'iris-color-button';
  button.setAttribute('aria-haspopup', 'dialog');

  const body = document.createElement('div');
  body.className = 'iris-color-popover-body';

  const grid = document.createElement('div');
  grid.className = 'iris-annotate-swatches';
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', 'Colour');
  const swatches = PRESET_COLORS.map(({ value, name }) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'iris-annotate-swatch';
    swatch.setAttribute('role', 'radio');
    swatch.setAttribute('aria-label', name);
    swatch.title = name;
    swatch.dataset.color = value;
    swatch.style.setProperty('--iris-swatch', value);
    swatch.addEventListener('click', () => pick(value));
    grid.appendChild(swatch);
    return swatch;
  });

  const custom = document.createElement('div');
  custom.className = 'iris-color-custom';
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.className = 'iris-color-picker';
  picker.setAttribute('aria-label', 'Any colour');
  picker.title = 'Any colour';
  picker.addEventListener('change', () => pick(picker.value));

  const hexInput = document.createElement('input');
  hexInput.type = 'text';
  hexInput.className = 'iris-annotate-hex';
  hexInput.maxLength = 7;
  hexInput.spellcheck = false;
  hexInput.autocomplete = 'off';
  hexInput.setAttribute('aria-label', 'Colour hex code');
  hexInput.placeholder = '#000000';
  hexInput.addEventListener('change', () => {
    const typed = parseHex(hexInput.value.trim());
    if (typed) pick(typed);
    else hexInput.value = current;
  });
  custom.append(picker, hexInput);
  body.append(grid, custom);

  button.addEventListener('click', () => {
    popover = openNestedModal({
      host: button.closest<HTMLElement>('.pintura-editor') ?? document.body,
      anchor: button,
      title: 'Colour',
      body,
      variant: 'iris-color-popover',
      onClose: () => {
        popover = undefined;
      },
    });
  });

  function set(color: string): void {
    current = expandHex(color);
    hexInput.value = current;
    picker.value = current;
    button.style.setProperty('--iris-swatch', current);
    button.setAttribute('aria-label', `Colour, ${nameOf(current)}`);
    button.title = 'Colour';
    for (const swatch of swatches) {
      swatch.setAttribute('aria-checked', String(swatch.dataset.color === current.toLowerCase()));
    }
  }

  function pick(color: string): void {
    set(color);
    onChange(color);
  }

  set(initial);
  return { button, hexInput, swatches, set, close: () => popover?.close() };
}

function nameOf(color: string): string {
  return PRESET_COLORS.find((preset) => preset.value === color.toLowerCase())?.name ?? color;
}
