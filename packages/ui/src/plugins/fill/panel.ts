/** The strip of colours on the Fill screen. */

import { revealIn } from '../../dom/reveal.js';
import { PRESET_COLORS } from '../annotate/color-button.js';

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

  const hint = document.createElement('p');
  hint.className = 'iris-panel-hint';
  hint.textContent = isUseful
    ? 'Pick a colour for the see-through parts'
    : 'This picture has no see-through parts to fill';

  const strip = document.createElement('div');
  strip.className = 'iris-fill-strip';
  const choices = document.createElement('div');
  choices.className = 'iris-fill-choices';
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', 'Fill colour');

  const swatches = new Map<string | null, HTMLButtonElement>();
  for (const { value, name } of [{ value: null, name: 'No colour' }, ...PRESET_COLORS]) {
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
  custom.title = 'Any other colour';
  const input = document.createElement('input');
  input.type = 'color';
  input.setAttribute('aria-label', 'Any other colour');
  input.addEventListener('change', () => onChange(input.value));
  custom.appendChild(input);

  strip.append(choices, custom);
  container.append(hint, strip);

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
