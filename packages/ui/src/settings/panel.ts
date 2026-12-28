/** The Settings panel under the gear: how pictures are saved and what the editor remembers. */

import {
  canEncodeMime,
  DEFAULT_OUTPUT_STATE,
  type OutputMimeChoice,
  type OutputState,
  type Store,
  setOutputMime,
  setOutputQuality,
  setStripMetadata,
} from 'inovus-iris-core';
import { buildDropdown } from '../dom/dropdown.js';
import { trackFill } from '../dom/field.js';
import { openNestedModal } from '../dom/nested-modal.js';
import { DEFAULT_PREFERENCES } from '../preferences/storage.js';

export interface OpenSettingsOptions {
  readonly host: HTMLElement;
  readonly anchor: HTMLElement;
  readonly output: Store<OutputState>;
  readonly rememberDrawingStyle: boolean;
  onRememberDrawingStyle(remember: boolean): void;
  readonly glassBackground: boolean;
  /** `undefined` goes back to what the host asked for. Returns what is shown now. */
  onGlassBackground(glass: boolean | undefined): boolean;
  onClose(): void;
}

export interface SettingsHandle {
  close(): void;
}

const FORMATS: ReadonlyArray<{
  readonly value: OutputMimeChoice;
  readonly label: string;
  readonly hint: string;
}> = [
  { value: 'auto', label: 'Same as original', hint: 'Keeps the format of the picture you opened.' },
  { value: 'image/webp', label: 'WebP', hint: 'Small files. Good for most pictures.' },
  { value: 'image/avif', label: 'AVIF', hint: 'The smallest files, but slower to save.' },
  { value: 'image/jpeg', label: 'JPEG', hint: 'Works everywhere. Clear areas turn white.' },
  { value: 'image/png', label: 'PNG', hint: 'Full quality and larger files. Keeps clear areas.' },
];

export function openSettings(options: OpenSettingsOptions): SettingsHandle {
  const { host, anchor, output } = options;

  const format = buildDropdown({
    label: 'Format',
    className: 'iris-settings-format',
    items: FORMATS,
    value: output.get().mimeChoice,
    onChange: (choice) => output.update((state) => setOutputMime(state, choice)),
  });
  const hint = document.createElement('p');
  hint.className = 'iris-settings-hint';
  hint.setAttribute('aria-live', 'polite');

  const quality = document.createElement('input');
  quality.type = 'range';
  quality.className = 'iris-settings-quality';
  quality.min = '50';
  quality.max = '100';
  quality.addEventListener('input', () => {
    output.update((state) => setOutputQuality(state, quality.valueAsNumber / 100));
  });
  const syncQualityFill = trackFill(quality);
  const readout = document.createElement('span');
  readout.className = 'iris-settings-readout';
  readout.setAttribute('aria-hidden', 'true');

  const metadata = toggle('Remove location and camera details', (checked) => {
    output.update((state) => setStripMetadata(state, checked));
  });
  const metadataHint = document.createElement('p');
  metadataHint.className = 'iris-settings-hint';
  metadataHint.setAttribute('aria-live', 'polite');

  const remember = toggle('Remember my drawing colour and width', (checked) =>
    options.onRememberDrawingStyle(checked),
  );
  remember.input.checked = options.rememberDrawingStyle;

  const glass = toggle('Glass background', (checked) => options.onGlassBackground(checked));
  glass.input.checked = options.glassBackground;

  const reset = button('Reset', 'iris-settings-reset', () => {
    output.update(() => DEFAULT_OUTPUT_STATE);
    remember.input.checked = DEFAULT_PREFERENCES.rememberAnnotationStyle;
    options.onRememberDrawingStyle(remember.input.checked);
    glass.input.checked = options.onGlassBackground(undefined);
  });
  const done = button('Done', 'iris-settings-done', () => handle.close());
  const footer = document.createElement('footer');
  footer.className = 'iris-settings-footer';
  footer.append(reset, done);

  const body = document.createElement('div');
  body.className = 'iris-settings';
  body.append(
    row('Format', format.button),
    hint,
    row('Quality', quality, readout),
    metadata.row,
    metadataHint,
    remember.row,
    glass.row,
    footer,
  );

  function sync(state: OutputState): void {
    format.set(state.mimeChoice);
    hint.textContent = FORMATS.find(({ value }) => value === state.mimeChoice)?.hint ?? '';
    const percent = Math.round(state.quality * 100);
    quality.value = String(percent);
    // PNG is always full quality.
    quality.disabled = state.mimeChoice === 'image/png';
    syncQualityFill();
    readout.textContent = quality.disabled ? '' : String(percent);
    metadata.input.checked = state.stripMetadata;
    metadataHint.textContent = state.stripMetadata
      ? ''
      : 'Kept only when a JPEG is saved as a JPEG.';
  }
  sync(output.get());
  const unsubscribe = output.subscribe(sync);

  anchor.setAttribute('aria-expanded', 'true');
  const handle = openNestedModal({
    host,
    anchor,
    title: 'Settings',
    body,
    variant: 'iris-settings-popover',
    showCloseButton: false,
    onClose: () => {
      anchor.setAttribute('aria-expanded', 'false');
      unsubscribe();
      options.onClose();
    },
  });

  for (const { value } of FORMATS) {
    if (value === 'auto') continue;
    void canEncodeMime(value).then((supported) => {
      if (!supported) format.disable(value, 'Not in this browser');
    });
  }

  return handle;
}

function row(label: string, ...controls: HTMLElement[]): HTMLLabelElement {
  const element = document.createElement('label');
  element.className = 'iris-settings-row';
  const text = document.createElement('span');
  text.className = 'iris-settings-label';
  text.textContent = label;
  element.append(text, ...controls);
  return element;
}

function toggle(
  label: string,
  onChange: (checked: boolean) => void,
): { readonly row: HTMLLabelElement; readonly input: HTMLInputElement } {
  const element = document.createElement('label');
  element.className = 'iris-settings-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('role', 'switch');
  input.addEventListener('change', () => onChange(input.checked));
  const text = document.createElement('span');
  text.textContent = label;
  element.append(text, input);
  return { row: element, input };
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
}
