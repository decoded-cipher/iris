/** One-click looks: each is a set of finetune adjustments. */
import {
  DEFAULT_FINETUNE_STATE,
  FINETUNE_ADJUSTMENTS,
  type FinetuneState,
} from '../finetune/state.js';

export type FilterPresetId =
  | 'none'
  | 'chrome'
  | 'fade'
  | 'cold'
  | 'warm'
  | 'pastel'
  | 'mono'
  | 'noir'
  | 'stark'
  | 'wash'
  | 'sepia'
  | 'rust'
  | 'blues'
  | 'color';

export interface FilterPreset {
  readonly id: FilterPresetId;
  readonly label: string;
  readonly state: FinetuneState;
}

const tone = (changes: Partial<FinetuneState>): FinetuneState => ({
  ...DEFAULT_FINETUNE_STATE,
  ...changes,
});

/** The presets in display order; each group is shown as one joined strip. */
export const FILTER_PRESET_GROUPS: readonly (readonly FilterPreset[])[] = [
  [{ id: 'none', label: 'Default', state: DEFAULT_FINETUNE_STATE }],
  [
    { id: 'chrome', label: 'Chrome', state: tone({ contrast: 12, saturation: 35 }) },
    { id: 'fade', label: 'Fade', state: tone({ brightness: 4, contrast: -20, saturation: -15 }) },
    { id: 'cold', label: 'Cold', state: tone({ saturation: 10, temperature: -45 }) },
    { id: 'warm', label: 'Warm', state: tone({ saturation: 5, temperature: 45 }) },
    {
      id: 'pastel',
      label: 'Pastel',
      state: tone({ brightness: 12, contrast: -15, saturation: -20, exposure: 25 }),
    },
  ],
  [
    { id: 'mono', label: 'Mono', state: tone({ saturation: -100 }) },
    { id: 'noir', label: 'Noir', state: tone({ contrast: 30, saturation: -100, exposure: -20 }) },
    { id: 'stark', label: 'Stark', state: tone({ contrast: 45, saturation: -100, exposure: 30 }) },
    { id: 'wash', label: 'Wash', state: tone({ brightness: 8, contrast: -40, saturation: -100 }) },
  ],
  [
    { id: 'sepia', label: 'Sepia', state: tone({ saturation: -100, temperature: 65 }) },
    {
      id: 'rust',
      label: 'Rust',
      state: tone({ brightness: 3, contrast: -10, saturation: -60, temperature: 80 }),
    },
    {
      id: 'blues',
      label: 'Blues',
      state: tone({ contrast: -5, saturation: -70, temperature: -40 }),
    },
    {
      id: 'color',
      label: 'Color',
      state: tone({ contrast: 15, saturation: -35, temperature: 30 }),
    },
  ],
];

export const FILTER_PRESETS: readonly FilterPreset[] = FILTER_PRESET_GROUPS.flat();

export function finetuneStatesEqual(a: FinetuneState, b: FinetuneState): boolean {
  return FINETUNE_ADJUSTMENTS.every(({ key }) => a[key] === b[key]);
}

/** Preset whose state matches `state` exactly, or `undefined` if between presets. */
export function findActivePreset(state: FinetuneState): FilterPreset | undefined {
  return FILTER_PRESETS.find((preset) => finetuneStatesEqual(preset.state, state));
}
