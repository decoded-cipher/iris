import { icon } from '../icons.js';
import { trackFill } from './field.js';

export interface SliderOptions {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly className?: string;
  /** Spoken in place of the bare number. */
  format?(value: number): string;
  /** `done` is false while the handle is still being dragged. */
  onChange(value: number, done: boolean): void;
}

export interface Slider {
  readonly container: HTMLElement;
  readonly input: HTMLInputElement;
  set(value: number): void;
}

/** A slider between a minus and a plus. */
export function buildSlider(options: SliderOptions): Slider {
  const { min, max, step, label, format = String } = options;
  const container = document.createElement('div');
  container.className = `iris-slider ${options.className ?? ''}`.trim();
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(options.value);
  input.setAttribute('aria-label', label);
  const syncFill = trackFill(input);

  function show(): void {
    input.setAttribute('aria-valuetext', format(input.valueAsNumber));
    syncFill();
  }
  input.addEventListener('input', () => {
    show();
    options.onChange(input.valueAsNumber, false);
  });
  input.addEventListener('change', () => options.onChange(input.valueAsNumber, true));

  function stepButton(name: 'minus' | 'plus', direction: 1 | -1): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-slider-step';
    button.innerHTML = icon(name, { width: 12, height: 12 });
    button.setAttribute('aria-label', `${direction > 0 ? 'More' : 'Less'} ${label.toLowerCase()}`);
    // The slider itself is the keyboard's way.
    button.tabIndex = -1;
    button.addEventListener('click', () => {
      input.valueAsNumber += direction * Math.max(step, (max - min) / 100);
      show();
      options.onChange(input.valueAsNumber, true);
    });
    return button;
  }
  container.append(stepButton('minus', -1), input, stepButton('plus', 1));
  show();
  return {
    container,
    input,
    set(value) {
      input.value = String(value);
      show();
    },
  };
}
