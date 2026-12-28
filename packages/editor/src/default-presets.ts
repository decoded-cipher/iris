import type { CropPreset } from 'iris-editor-core';

/** The shapes Crop offers when the page names none. */
export const DEFAULT_CROP_PRESETS: readonly CropPreset[] = [
  [undefined, 'Custom'],
  [1, '1:1'],
  [2, '2:1'],
  [1.5, '3:2'],
  [4 / 3, '4:3'],
  [1.25, '5:4'],
  [1.6, '16:10'],
  [16 / 9, '16:9'],
  [0.5, '1:2'],
  [2 / 3, '2:3'],
  [0.75, '3:4'],
  [0.8, '4:5'],
  [10 / 16, '10:16'],
  [9 / 16, '9:16'],
];
