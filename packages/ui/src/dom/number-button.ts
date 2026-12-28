import { fillIn, type Kit } from '../kit.js';
import { type NestedModalHandle, openNestedModal } from './nested-modal.js';
import { buildSlider } from './slider.js';
import { CONTROL_TEXT } from './text.js';

export interface NumberButtonOptions {
  readonly kit: Kit;
  readonly label: string;
  /** Shown before the number, inside the button. */
  readonly prefix?: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  format(value: number): string;
  /** `done` is false while the slider is still being dragged. */
  onChange(value: number, done: boolean): void;
}

export interface NumberButton {
  readonly button: HTMLButtonElement;
  set(value: number): void;
  close(): void;
}

/** A number that opens a small slider. */
export function buildNumberButton(options: NumberButtonOptions): NumberButton {
  const { kit, label, format } = options;
  const { nameAndValue } = kit.text(CONTROL_TEXT);
  let popover: NestedModalHandle | undefined;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'iris-number-button';
  button.setAttribute('aria-haspopup', 'dialog');
  const shown = document.createElement('span');
  if (options.prefix) {
    const prefix = document.createElement('small');
    prefix.textContent = options.prefix;
    button.append(prefix);
  }
  button.append(shown);

  function show(value: number): void {
    shown.textContent = format(value);
    button.dataset.value = String(value);
    button.setAttribute('aria-label', fillIn(nameAndValue, { name: label, value: format(value) }));
  }
  const slider = buildSlider({
    kit,
    label,
    min: options.min,
    max: options.max,
    step: options.step,
    value: options.value,
    format,
    onChange(value, done) {
      show(value);
      options.onChange(value, done);
    },
  });
  show(options.value);

  button.addEventListener('click', () => {
    popover = openNestedModal({
      kit,
      host: button.closest<HTMLElement>('.iris-editor') ?? document.body,
      anchor: button,
      title: label,
      body: slider.container,
      variant: 'iris-number-popover',
      showCloseButton: false,
      onClose: () => {
        popover = undefined;
      },
    });
    slider.input.focus({ preventScroll: true });
  });
  return {
    button,
    set(value) {
      show(value);
      slider.set(value);
    },
    close: () => popover?.close(),
  };
}
