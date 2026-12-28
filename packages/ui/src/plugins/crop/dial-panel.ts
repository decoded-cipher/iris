import { FREE_ANGLE_MAX, FREE_ANGLE_MIN, FREE_ANGLE_STEP } from 'iris-editor-core';
import { buildChoiceRow } from '../../dom/build-choice-row.js';
import { buildDial } from '../../dom/build-dial.js';
import type { Kit } from '../../kit.js';
import { CROP_TEXT } from './text.js';

type Mode = 'rotation' | 'scale';

export interface CropDialPanel {
  readonly container: HTMLDivElement;
  sync(values: { angle: number; scale: number }): void;
}

/** Rotation and Scale dials, one shown at a time. */
export function buildCropDialPanel(options: {
  kit: Kit;
  angle: number;
  scale: number;
  onAngle(degrees: number): void;
  onScale(percent: number): void;
  onCommit(): void;
}): CropDialPanel {
  const text = options.kit.text(CROP_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-crop-panel';

  const rotation = buildDial({
    label: text.rotation,
    min: FREE_ANGLE_MIN,
    max: FREE_ANGLE_MAX,
    step: FREE_ANGLE_STEP,
    tick: 3,
    value: options.angle,
    format: (value) => `${Math.round(value * 10) / 10}°`,
    onInput: options.onAngle,
    onCommit: options.onCommit,
  });
  const scale = buildDial({
    label: text.scale,
    min: 0,
    max: 100,
    step: 1,
    tick: 2,
    value: Math.round(options.scale),
    format: (value) => `${Math.round(value)}%`,
    onInput: options.onScale,
    onCommit: options.onCommit,
  });

  function show(mode: Mode): void {
    rotation.container.hidden = mode !== 'rotation';
    scale.container.hidden = mode !== 'scale';
    choices.setActive(mode);
  }
  const choices = buildChoiceRow<Mode>({
    label: text.dial,
    choices: [
      { id: 'rotation', label: text.rotation },
      { id: 'scale', label: text.scale },
    ],
    active: 'rotation',
    onSelect: show,
  });
  show('rotation');
  container.append(rotation.container, scale.container, choices.container);

  return {
    container,
    sync(values) {
      rotation.setValue(values.angle);
      scale.setValue(Math.round(values.scale));
    },
  };
}
