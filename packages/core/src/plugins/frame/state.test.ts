import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FRAME_STATE,
  FRAME_PRESET_IDS,
  FRAME_PRESETS,
  findFramePreset,
  frameSettingsOf,
  initialFrameState,
  isFrameNoOp,
  setFrameColor,
  setFramePreset,
  setFrameSetting,
} from './state.js';

describe('frame state', () => {
  it('initial state is no-op (presetId === none)', () => {
    const state = initialFrameState();
    expect(state).toEqual(DEFAULT_FRAME_STATE);
    expect(isFrameNoOp(state)).toBe(true);
  });

  it('offers every id once, the six of Ghost among them', () => {
    expect(new Set(FRAME_PRESET_IDS).size).toBe(FRAME_PRESETS.length);
    expect(FRAME_PRESET_IDS).toEqual(
      expect.arrayContaining([
        'none',
        'solidSharp',
        'solidRound',
        'lineSingle',
        'hook',
        'polaroid',
      ]),
    );
  });

  it('every preset has a label, acceptsColor and colour flag', () => {
    for (const preset of FRAME_PRESETS) {
      expect(typeof preset.label).toBe('string');
      expect(preset.label.length).toBeGreaterThan(0);
      expect(typeof preset.acceptsColor).toBe('boolean');
    }
  });

  it('"none" is the only preset that does not accept colour customisation', () => {
    expect(FRAME_PRESETS.filter((p) => !p.acceptsColor).map((p) => p.id)).toEqual(['none']);
  });

  it('keeps the colour but not the settings when the frame changes', () => {
    let state = setFramePreset(initialFrameState(), 'solidSharp');
    state = setFrameSetting(setFrameColor(state, '#ff0000'), 'size', 60);
    expect(frameSettingsOf(state).size).toBe(60);
    state = setFramePreset(state, 'lineSingle');
    expect(state.color).toBe('#ff0000');
    expect(frameSettingsOf(state)).toMatchObject({ size: 3, offset: 25 });
  });

  it('setFramePreset on the same preset returns the same reference', () => {
    const state = initialFrameState();
    expect(setFramePreset(state, state.presetId)).toBe(state);
  });

  it('setFrameColor on the same colour returns the same reference', () => {
    const state = initialFrameState();
    expect(setFrameColor(state, state.color)).toBe(state);
  });

  it('findFramePreset returns the matching preset or undefined', () => {
    expect(findFramePreset('polaroid')?.id).toBe('polaroid');
    // @ts-expect-error — testing the undefined branch
    expect(findFramePreset('not-a-preset')).toBeUndefined();
  });

  it('isFrameNoOp is true only for "none"', () => {
    expect(isFrameNoOp({ presetId: 'none', color: '#000000' })).toBe(true);
    expect(isFrameNoOp({ presetId: 'solidSharp', color: '#000000' })).toBe(false);
    expect(isFrameNoOp({ presetId: 'polaroid', color: '#ffffff' })).toBe(false);
  });
});
