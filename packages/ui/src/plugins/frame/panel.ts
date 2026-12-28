/** The Frame screen's controls: a strip of frames, and the settings of the chosen one above it. */

import {
  FRAME_PRESETS,
  type FramePresetId,
  type FrameSettings,
  type FrameState,
  findFramePreset,
  frameSettingsOf,
} from 'iris-editor-core';
import { buildColorButton } from '../../dom/color-button.js';
import { buildField } from '../../dom/field.js';
import { buildNumberButton, type NumberButton } from '../../dom/number-button.js';
import { revealIn } from '../../dom/reveal.js';
import { coversEdge, frameThumb } from './thumb.js';

export interface FramePanelOptions {
  readonly initial: FrameState;
  /** Names to show instead of the presets' own, by id. */
  readonly labels?: Partial<Record<FramePresetId, string>> | undefined;
  onPreset(id: FramePresetId): void;
  /** `done` is false while a slider is still being dragged. */
  onColor(color: string, done: boolean): void;
  onSetting(setting: keyof FrameSettings, value: number, done: boolean): void;
}

export interface FramePanel {
  readonly container: HTMLElement;
  show(state: FrameState): void;
  /** Scroll the chosen frame into view. */
  revealActive(): void;
  destroy(): void;
}

const percent = (value: number): string => `${value}%`;

/** In the order they are shown. `name` is spoken where the caption alone is not clear. */
const SETTINGS: ReadonlyArray<{
  readonly id: keyof FrameSettings;
  readonly caption: string;
  readonly name: string;
  readonly min: number;
  readonly max: number;
  format(value: number): string;
}> = [
  { id: 'size', caption: 'size', name: 'Size', min: 1, max: 100, format: percent },
  { id: 'offset', caption: 'offset', name: 'Offset', min: 0, max: 100, format: percent },
  { id: 'spacing', caption: 'offset', name: 'Line offset', min: 0, max: 100, format: percent },
  { id: 'radius', caption: 'radius', name: 'Radius', min: 0, max: 100, format: percent },
  { id: 'amount', caption: 'amount', name: 'Amount', min: 1, max: 6, format: String },
];

export function buildFramePanel(options: FramePanelOptions): FramePanel {
  const { initial, labels } = options;
  const container = document.createElement('div');
  container.className = 'iris-frame-panel';

  const controls = document.createElement('div');
  controls.className = 'iris-panel-controls iris-strip';
  const color = buildColorButton<string>({
    label: 'Frame color',
    value: initial.color,
    seeThrough: false,
    onChange: options.onColor,
  });
  const colorField = buildField('color', color.button);
  controls.append(colorField);
  const settings = SETTINGS.map(({ id, caption, name, min, max, format }) => {
    const control: NumberButton = buildNumberButton({
      label: name,
      min,
      max,
      step: 1,
      value: frameSettingsOf(initial)[id],
      format,
      onChange: (value, done) => options.onSetting(id, value, done),
    });
    control.button.dataset.setting = id;
    const field = buildField(caption, control.button);
    controls.append(field);
    return { id, control, field };
  });

  const strip = document.createElement('div');
  strip.className = 'iris-frame-strip iris-strip';
  strip.setAttribute('role', 'radiogroup');
  strip.setAttribute('aria-label', 'Frames');
  const thumbs = FRAME_PRESETS.map(({ id, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-frame-thumb';
    button.dataset.presetId = id;
    if (coversEdge(id)) button.dataset.solid = '';
    button.setAttribute('role', 'radio');
    button.innerHTML = frameThumb(id);
    const text = document.createElement('span');
    text.textContent = labels?.[id] ?? label;
    button.append(text);
    button.addEventListener('click', () => options.onPreset(id));
    strip.append(button);
    return { id, button };
  });
  container.append(controls, strip);

  function closePopovers(): void {
    color.close();
    for (const { control } of settings) control.close();
  }

  let shown: FramePresetId | undefined;
  function show(state: FrameState): void {
    const preset = findFramePreset(state.presetId);
    if (shown !== state.presetId) {
      closePopovers();
      shown = state.presetId;
      for (const { id, button } of thumbs) {
        button.setAttribute('aria-checked', String(id === state.presetId));
      }
      // Not `hidden`: its place stays, so the picture keeps its size.
      controls.inert = !preset?.acceptsColor;
      for (const { id, field } of settings) field.hidden = preset?.settings[id] === undefined;
    }
    color.set(state.color);
    const values = frameSettingsOf(state);
    for (const { id, control } of settings) control.set(values[id]);
  }
  show(initial);

  return {
    container,
    show,
    revealActive() {
      const active = strip.querySelector<HTMLElement>('[aria-checked="true"]');
      if (active) revealIn(strip, active, 'auto');
    },
    destroy() {
      closePopovers();
      container.remove();
    },
  };
}
