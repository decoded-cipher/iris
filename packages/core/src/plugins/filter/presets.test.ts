import { describe, expect, it } from 'vitest';
import { DEFAULT_FINETUNE_STATE } from '../finetune/state.js';
import { FILTER_PRESETS, findActivePreset, finetuneStatesEqual } from './presets.js';

describe('FILTER_PRESETS', () => {
  it('starts with the picture as it is', () => {
    expect(FILTER_PRESETS[0]?.id).toBe('none');
    expect(FILTER_PRESETS[0]?.state).toBe(DEFAULT_FINETUNE_STATE);
  });

  it('every preset has a non-empty label', () => {
    for (const preset of FILTER_PRESETS) {
      expect(preset.label.length).toBeGreaterThan(0);
    }
  });

  it('every preset id is unique', () => {
    const ids = FILTER_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every preset state is within the legal slider range', () => {
    for (const preset of FILTER_PRESETS) {
      const { state } = preset;
      for (const value of Object.values(state)) {
        expect(value).toBeGreaterThanOrEqual(-100);
        expect(value).toBeLessThanOrEqual(100);
      }
    }
  });

  it('every named preset is structurally distinct from None', () => {
    for (const preset of FILTER_PRESETS) {
      if (preset.id === 'none') continue;
      expect(finetuneStatesEqual(preset.state, DEFAULT_FINETUNE_STATE)).toBe(false);
    }
  });

  it('every named preset is structurally distinct from every other named preset', () => {
    const named = FILTER_PRESETS.filter((p) => p.id !== 'none');
    for (let i = 0; i < named.length; i++) {
      for (let j = i + 1; j < named.length; j++) {
        const a = named[i];
        const b = named[j];
        if (!a || !b) continue;
        expect(finetuneStatesEqual(a.state, b.state)).toBe(false);
      }
    }
  });
});

describe('finetuneStatesEqual', () => {
  it('is true for the same reference', () => {
    expect(finetuneStatesEqual(DEFAULT_FINETUNE_STATE, DEFAULT_FINETUNE_STATE)).toBe(true);
  });

  it('is true for structurally-equal copies', () => {
    expect(finetuneStatesEqual(DEFAULT_FINETUNE_STATE, { ...DEFAULT_FINETUNE_STATE })).toBe(true);
  });

  it('is false when any single field differs', () => {
    const fields: Array<keyof typeof DEFAULT_FINETUNE_STATE> = [
      'brightness',
      'contrast',
      'saturation',
      'exposure',
      'temperature',
      'gamma',
      'clarity',
      'vignette',
    ];
    for (const field of fields) {
      const mutated = { ...DEFAULT_FINETUNE_STATE, [field]: 1 };
      expect(finetuneStatesEqual(DEFAULT_FINETUNE_STATE, mutated)).toBe(false);
    }
  });
});

describe('findActivePreset', () => {
  it('returns None for the default state', () => {
    expect(findActivePreset(DEFAULT_FINETUNE_STATE)?.id).toBe('none');
  });

  it('returns the matching preset for an exact preset state', () => {
    for (const { id, state } of FILTER_PRESETS) expect(findActivePreset(state)?.id).toBe(id);
  });

  it('returns undefined for a state between presets', () => {
    const nudged = { ...DEFAULT_FINETUNE_STATE, saturation: -99 };
    expect(findActivePreset(nudged)).toBeUndefined();
  });
});
