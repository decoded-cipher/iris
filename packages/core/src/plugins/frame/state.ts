/** The first six are the ids Ghost uses, so its adapter needs no translation table. */
export type FramePresetId =
  | 'none'
  | 'solidSharp'
  | 'solidRound'
  | 'lineSingle'
  | 'hook'
  | 'polaroid'
  | 'zebra'
  | 'lumber'
  | 'inset'
  | 'plus';

/** What can be changed about a frame besides its colour. */
export interface FrameSettings {
  /** Thickness, in percent. */
  readonly size: number;
  /** From the edge of the picture to the lines, or to where they start for `plus`. */
  readonly offset: number;
  /** Between the lines of `zebra`; from the corner to where the lines of `inset` start. */
  readonly spacing: number;
  /** Of the corners: 100 is as round as they get. */
  readonly radius: number;
  /** How many lines. */
  readonly amount: number;
}

export interface FramePreset {
  readonly id: FramePresetId;
  /** UI label. A page can pass its own. */
  readonly label: string;
  /** Whether the frame has a colour. */
  readonly acceptsColor: boolean;
  /** The settings this frame has, with their starting values. */
  readonly settings: Partial<FrameSettings>;
}

/** Labels are the English defaults. */
export const FRAME_PRESETS: readonly FramePreset[] = [
  { id: 'none', label: 'None', acceptsColor: false, settings: {} },
  { id: 'solidSharp', label: 'Mat', acceptsColor: true, settings: { size: 25 } },
  { id: 'solidRound', label: 'Bevel', acceptsColor: true, settings: { size: 25 } },
  {
    id: 'lineSingle',
    label: 'Line',
    acceptsColor: true,
    settings: { size: 3, offset: 25, radius: 0 },
  },
  {
    id: 'zebra',
    label: 'Zebra',
    acceptsColor: true,
    settings: { size: 3, offset: 25, spacing: 13, radius: 0, amount: 2 },
  },
  { id: 'lumber', label: 'Lumber', acceptsColor: true, settings: { size: 3, offset: 25 } },
  {
    id: 'inset',
    label: 'Inset',
    acceptsColor: true,
    settings: { size: 3, offset: 25, spacing: 50 },
  },
  { id: 'plus', label: 'Plus', acceptsColor: true, settings: { size: 3, offset: 15 } },
  { id: 'hook', label: 'Hook', acceptsColor: true, settings: { size: 3, offset: 25 } },
  { id: 'polaroid', label: 'Polaroid', acceptsColor: true, settings: {} },
];

export const FRAME_PRESET_IDS: readonly FramePresetId[] = FRAME_PRESETS.map(({ id }) => id);

/** A setting that is left out has the frame's starting value. */
export interface FrameState extends Partial<FrameSettings> {
  readonly presetId: FramePresetId;
  /** CSS hex colour. Used by every preset whose `acceptsColor` is true. */
  readonly color: string;
}

export const DEFAULT_FRAME_STATE: FrameState = { presetId: 'none', color: '#ffffff' };

export function initialFrameState(): FrameState {
  return DEFAULT_FRAME_STATE;
}

export function isFrameNoOp(state: FrameState): boolean {
  return state.presetId === 'none';
}

/** Switch frames. The colour stays; the settings start again, as each frame has its own. */
export function setFramePreset(state: FrameState, presetId: FramePresetId): FrameState {
  return state.presetId === presetId ? state : { presetId, color: state.color };
}

export function setFrameColor(state: FrameState, color: string): FrameState {
  if (state.color === color) return state;
  return { ...state, color };
}

export function setFrameSetting(
  state: FrameState,
  setting: keyof FrameSettings,
  value: number,
): FrameState {
  return state[setting] === value ? state : { ...state, [setting]: value };
}

export function findFramePreset(id: FramePresetId): FramePreset | undefined {
  return FRAME_PRESETS.find((p) => p.id === id);
}

/** The value of every setting; 0 for the ones a frame doesn't have. */
export function frameSettingsOf(state: FrameState): FrameSettings {
  const {
    size = 0,
    offset = 0,
    spacing = 0,
    radius = 0,
    amount = 0,
  } = {
    ...findFramePreset(state.presetId)?.settings,
    ...state,
  };
  return { size, offset, spacing, radius, amount };
}
