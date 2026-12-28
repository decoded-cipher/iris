import { FREE_ANGLE_MAX, FREE_ANGLE_MIN, FREE_ANGLE_STEP, type Size } from 'iris-editor-core';
import { buildChoiceRow } from '../../dom/build-choice-row.js';
import { buildDial } from '../../dom/build-dial.js';
import { stackControls } from '../../dom/stack-controls.js';
import type { Kit } from '../../kit.js';
import { CROP_TEXT } from './text.js';

const MODES = ['rotation', 'scale'] as const;
type Mode = (typeof MODES)[number];

export interface CropDialPanel {
  readonly container: HTMLDivElement;
  sync(values: { angle: number; scale: number; size: Size }): void;
}

/**
 * Rotation and Scale dials, one shown at a time, and the size of the crop. The page can leave
 * out any of them.
 */
export function buildCropDialPanel(options: {
  kit: Kit;
  angle: number;
  scale: number;
  size: Size;
  onAngle(degrees: number): void;
  onScale(percent: number): void;
  onCommit(): void;
}): CropDialPanel {
  const { kit } = options;
  const text = kit.text(CROP_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-crop-panel';

  const rotation = buildDial({
    label: text.rotation,
    min: FREE_ANGLE_MIN,
    max: FREE_ANGLE_MAX,
    step: FREE_ANGLE_STEP,
    tick: FREE_ANGLE_MAX / 20,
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
    tick: 2.5,
    value: Math.round(options.scale),
    format: (value) => `${Math.round(value)}%`,
    onInput: options.onScale,
    onCommit: options.onCommit,
  });

  const dials = { rotation: rotation.container, scale: scale.container };
  const modes = MODES.filter((mode) => !kit.hides(mode));
  const shown = modes.map((mode) => dials[mode]);
  if (modes.length <= 1) container.append(...shown);
  else {
    const show = (active: Mode): void => {
      for (const mode of modes) dials[mode].hidden = mode !== active;
      choices.setActive(active);
    };
    const choices = buildChoiceRow<Mode>({
      label: text.dial,
      choices: modes.map((id) => ({ id, label: text[id] })),
      active: 'rotation',
      onSelect: show,
    });
    show('rotation');
    stackControls(kit, container, shown, choices.container);
  }

  const size = document.createElement('div');
  size.className = 'iris-crop-size';
  const showSize = ({ width, height }: Size): void => {
    size.textContent = `${Math.round(width)} × ${Math.round(height)}`;
  };
  showSize(options.size);
  if (kit.choices.crop.size) container.append(size);

  return {
    container,
    sync(values) {
      rotation.setValue(values.angle);
      scale.setValue(Math.round(values.scale));
      showSize(values.size);
    },
  };
}
