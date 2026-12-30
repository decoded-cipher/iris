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
} from 'iris-editor-core';
import { buildDropdown } from '../dom/dropdown.js';
import { trackFill } from '../dom/field.js';
import { openNestedModal } from '../dom/nested-modal.js';
import { buildToggle } from '../dom/toggle.js';
import type { Kit } from '../kit.js';
import { DEFAULT_PREFERENCES } from '../preferences/storage.js';
import { SETTINGS_TEXT } from './text.js';

export interface OpenSettingsOptions {
  readonly kit: Kit;
  readonly host: HTMLElement;
  readonly anchor: HTMLElement;
  readonly output: Store<OutputState>;
  /** What the page decides itself. The user isn't asked for it. */
  readonly decided?:
    | {
        readonly format?: OutputMimeChoice | undefined;
        readonly quality?: number | undefined;
        readonly stripMetadata?: boolean | undefined;
      }
    | undefined;
  readonly rememberDrawingStyle: boolean;
  onRememberDrawingStyle(remember: boolean): void;
  onClose(): void;
}

export interface SettingsHandle {
  close(): void;
}

const FORMATS: ReadonlyArray<{
  readonly value: OutputMimeChoice;
  /** The same in every language. */
  readonly label?: string;
  readonly hint: 'autoHint' | 'webpHint' | 'avifHint' | 'jpegHint' | 'pngHint';
}> = [
  { value: 'auto', hint: 'autoHint' },
  { value: 'image/webp', label: 'WebP', hint: 'webpHint' },
  { value: 'image/avif', label: 'AVIF', hint: 'avifHint' },
  { value: 'image/jpeg', label: 'JPEG', hint: 'jpegHint' },
  { value: 'image/png', label: 'PNG', hint: 'pngHint' },
];

export function openSettings(options: OpenSettingsOptions): SettingsHandle {
  const { kit, host, anchor, output, decided = {} } = options;
  const text = kit.text(SETTINGS_TEXT);

  const format = buildDropdown({
    kit,
    label: text.format,
    className: 'iris-settings-format',
    items: FORMATS.map(({ value, label = text.auto }) => ({ value, label })),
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

  const metadata = buildToggle(text.stripMetadata, (checked) => {
    output.update((state) => setStripMetadata(state, checked));
  });
  const metadataHint = document.createElement('p');
  metadataHint.className = 'iris-settings-hint';
  metadataHint.setAttribute('aria-live', 'polite');

  const remember = buildToggle(text.rememberStyle, (checked) =>
    options.onRememberDrawingStyle(checked),
  );
  remember.input.checked = options.rememberDrawingStyle;

  const reset = button(text.reset, 'iris-settings-reset', () => {
    output.update(() => DEFAULT_OUTPUT_STATE);
    remember.input.checked = DEFAULT_PREFERENCES.rememberAnnotationStyle;
    options.onRememberDrawingStyle(remember.input.checked);
  });
  const done = button(text.done, 'iris-settings-done', () => handle.close());
  const footer = document.createElement('footer');
  footer.className = 'iris-settings-footer';
  footer.append(reset, done);

  const body = document.createElement('div');
  body.className = 'iris-settings';
  // Quality means nothing to a PNG, and the details can only be kept in a JPEG.
  const asksQuality = decided.quality === undefined && decided.format !== 'image/png';
  const asksMetadata =
    decided.stripMetadata === undefined &&
    [undefined, 'auto', 'image/jpeg'].includes(decided.format);
  body.append(
    ...(decided.format === undefined ? [row(text.format, format.button), hint] : []),
    ...(asksQuality ? [row(text.quality, quality, readout)] : []),
    ...(asksMetadata ? [metadata.row, metadataHint] : []),
    remember.row,
    footer,
  );

  function sync(state: OutputState): void {
    format.set(state.mimeChoice);
    const chosen = FORMATS.find(({ value }) => value === state.mimeChoice);
    hint.textContent = chosen ? text[chosen.hint] : '';
    const percent = Math.round(state.quality * 100);
    quality.value = String(percent);
    // PNG is always full quality.
    quality.disabled = (decided.format ?? state.mimeChoice) === 'image/png';
    syncQualityFill();
    readout.textContent = quality.disabled ? '' : String(percent);
    metadata.input.checked = state.stripMetadata;
    metadataHint.textContent = state.stripMetadata ? '' : text.metadataHint;
  }
  sync(output.get());
  const unsubscribe = output.subscribe(sync);

  anchor.setAttribute('aria-expanded', 'true');
  const handle = openNestedModal({
    kit,
    host,
    anchor,
    title: text.title,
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
    canEncodeMime(value).then(
      (supported) => {
        if (!supported) format.disable(value, text.notSupported);
      },
      // Not known without the code for saving. Saving takes another format if it has to.
      () => {},
    );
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

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  element.addEventListener('click', onClick);
  return element;
}
