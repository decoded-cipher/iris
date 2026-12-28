/** The strip of colours on the Fill screen. */

import { PALETTE } from '../../dom/color-button.js';
import { revealIn } from '../../dom/reveal.js';
import { COLOR_NAMES } from '../../dom/text.js';
import type { Kit } from '../../kit.js';
import { FILL_TEXT } from './text.js';

export interface FillPanel {
  readonly container: HTMLDivElement;
  setColor(color: string | null): void;
  /** Scroll the chosen colour into view. */
  revealActive(): void;
}

export interface FillPanelOptions {
  readonly kit: Kit;
  readonly color: string | null;
  /** Whether a colour would show anywhere in this picture. */
  readonly isUseful: boolean;
  onChange(color: string | null): void;
}

export function buildFillPanel({ kit, color, isUseful, onChange }: FillPanelOptions): FillPanel {
  const text = kit.text(FILL_TEXT);
  const names = kit.text(COLOR_NAMES);
  const container = document.createElement('div');
  container.className = 'iris-fill-panel';

  const strip = document.createElement('div');
  strip.className = 'iris-fill-strip iris-strip';
  const choices = document.createElement('div');
  choices.className = 'iris-fill-choices';
  choices.setAttribute('role', 'radiogroup');
  choices.setAttribute('aria-label', text.color);
  choices.setAttribute('aria-description', isUseful ? text.hint : text.notNeeded);

  const swatches = new Map<string | null, HTMLButtonElement>();
  for (const { value, name } of PALETTE) {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'iris-fill-swatch';
    swatch.dataset.color = value ?? 'none';
    swatch.setAttribute('role', 'radio');
    swatch.setAttribute('aria-label', names[name]);
    swatch.title = names[name];
    if (value) swatch.style.setProperty('--iris-swatch', value);
    swatch.addEventListener('click', () => onChange(value));
    swatches.set(value, swatch);
    choices.appendChild(swatch);
  }

  const custom = document.createElement('label');
  custom.className = 'iris-fill-swatch iris-fill-custom';
  custom.title = text.otherColor;
  const input = document.createElement('input');
  input.type = 'color';
  input.setAttribute('aria-label', text.otherColor);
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
