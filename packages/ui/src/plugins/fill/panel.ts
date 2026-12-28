/** The strip of colours on the Fill screen. */

import { PALETTE } from '../../dom/color-button.js';
import { revealIn } from '../../dom/reveal.js';

export interface FillPanel {
  readonly container: HTMLDivElement;
  setColor(color: string | null): void;
  /** Scroll the chosen colour into view. */
  revealActive(): void;
}

export interface FillPanelOptions {
  readonly color: string | null;
  /** Whether a colour would show anywhere in this picture. */
  readonly isUseful: boolean;
  onChange(color: string | null): void;
}

export function buildFillPanel({ color, isUseful, onChange }: FillPanelOptions): FillPanel {
  const container = document.createElement('div');
  container.className = 'iris-fill-panel';

  const strip = document.createElement('div');
  strip.className = 'iris-fill-strip iris-strip';
  const choices = document.createElement('div');
  choices.className = 'iris-fill-choices';
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', 'Fill color');
  choices.setAttribute(
    'aria-description',
    isUseful
      ? 'Shows behind the see-through parts of the picture'
      : 'This picture has no see-through parts to fill',
  );

  const swatches = new Map<string | null, HTMLButtonElement>();
  for (const { value, name } of PALETTE) {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'iris-fill-swatch';
    swatch.dataset.color = value ?? 'none';
    swatch.setAttribute('role', 'radio');
    swatch.setAttribute('aria-label', name);
    swatch.title = name;
    if (value) swatch.style.setProperty('--iris-swatch', value);
    swatch.addEventListener('click', () => onChange(value));
    swatches.set(value, swatch);
    choices.appendChild(swatch);
  }

  const custom = document.createElement('label');
  custom.className = 'iris-fill-swatch iris-fill-custom';
  custom.title = 'Any other color';
  const input = document.createElement('input');
  input.type = 'color';
  input.setAttribute('aria-label', 'Any other color');
  input.addEventListener('change', () => onChange(input.value));
  custom.appendChild(input);

  strip.append(choices, custom);
  container.append(strip);

  function setColor(next: string | null): void {
    for (const [value, swatch] of swatches) {
      swatch.setAttribute('aria-checked', String(value === next));
    }
    const isCustom = next !== null && !swatches.has(next);
    custom.classList.toggle('is-active', isCustom);
    if (next) input.value = next;
  }
  setColor(color);

  function revealActive(): void {
    const active = strip.querySelector<HTMLElement>('[aria-checked="true"], .is-active');
    if (active) revealIn(strip, active, 'auto');
  }

  return { container, setColor, revealActive };
}
