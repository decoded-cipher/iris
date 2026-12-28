import { describe, expect, it } from 'vitest';
import {
  addRegion,
  createCenteredRegion,
  DEFAULT_REDACT_COLOR,
  DEFAULT_REDACT_MODE,
  deleteRegion,
  duplicateRegion,
  findRegion,
  initialRedactState,
  mintRegionId,
  normaliseRegionExtent,
  REDACT_MODES,
  type RedactRegion,
  replaceRegion,
  selectedRegionOf,
  selectRegion,
  setCurrentColor,
  setCurrentMode,
  setRegionColor,
  setRegionMode,
} from './state.js';

const IMAGE = { width: 800, height: 600 } as const;

function makeRegion(overrides: Partial<RedactRegion> = {}): RedactRegion {
  return {
    id: 'r_1',
    x: 100,
    y: 100,
    width: 200,
    height: 150,
    mode: DEFAULT_REDACT_MODE,
    color: DEFAULT_REDACT_COLOR,
    ...overrides,
  };
}

describe('redact state', () => {
  it('initial state has no regions and the default mode/colour', () => {
    const state = initialRedactState({ imageSize: IMAGE });
    expect(state.regions).toEqual([]);
    expect(state.selectedId).toBeNull();
    expect(state.currentMode).toBe(DEFAULT_REDACT_MODE);
    expect(state.currentColor).toBe(DEFAULT_REDACT_COLOR);
    expect(state.imageSize).toEqual(IMAGE);
    expect(state.nextRegionNumber).toBe(1);
  });

  it('mintRegionId yields unique base-36 ids and increments the counter', () => {
    let state = initialRedactState({ imageSize: IMAGE });
    const a = mintRegionId(state);
    state = { ...state, nextRegionNumber: a.nextRegionNumber };
    const b = mintRegionId(state);
    expect(a.id).toBe('r_1');
    expect(b.id).toBe('r_2');
    expect(b.nextRegionNumber).toBe(3);
  });

  it('addRegion appends the region and selects it', () => {
    const state = initialRedactState({ imageSize: IMAGE });
    const region = makeRegion();
    const next = addRegion(state, region);
    expect(next.regions).toEqual([region]);
    expect(next.selectedId).toBe(region.id);
  });

  it('replaceRegion swaps an existing region in place; missing ids no-op', () => {
    const a = makeRegion();
    let state = addRegion(initialRedactState({ imageSize: IMAGE }), a);
    const updated = { ...a, x: 50 };
    state = replaceRegion(state, updated);
    expect(state.regions[0]?.x).toBe(50);
    const noop = replaceRegion(state, makeRegion({ id: 'r_unknown' }));
    expect(noop).toBe(state);
  });

  it('deleteRegion removes the region and clears selection if it pointed at the gone region', () => {
    const a = makeRegion({ id: 'r_1' });
    const b = makeRegion({ id: 'r_2' });
    let state = addRegion(initialRedactState({ imageSize: IMAGE }), a);
    state = addRegion(state, b);
    state = selectRegion(state, 'r_1');
    state = deleteRegion(state, 'r_1');
    expect(state.regions.map((r) => r.id)).toEqual(['r_2']);
    expect(state.selectedId).toBeNull();
  });

  it('setCurrentMode and setCurrentColor are no-ops when value matches', () => {
    const state = initialRedactState({ imageSize: IMAGE });
    expect(setCurrentMode(state, state.currentMode)).toBe(state);
    expect(setCurrentColor(state, state.currentColor)).toBe(state);
    const updated = setCurrentMode(state, 'solid');
    expect(updated.currentMode).toBe('solid');
  });

  it('setRegionMode updates the matched region; unknown id no-ops', () => {
    const region = makeRegion({ mode: 'pixelate' });
    let state = addRegion(initialRedactState({ imageSize: IMAGE }), region);
    state = setRegionMode(state, region.id, 'solid');
    expect(state.regions[0]?.mode).toBe('solid');
    const noop = setRegionMode(state, 'r_unknown', 'blur');
    expect(noop).toBe(state);
    const same = setRegionMode(state, region.id, 'solid');
    expect(same).toBe(state);
  });

  it('setRegionColor updates the matched region', () => {
    const region = makeRegion({ color: '#000000' });
    let state = addRegion(initialRedactState({ imageSize: IMAGE }), region);
    state = setRegionColor(state, region.id, '#ffffff');
    expect(state.regions[0]?.color).toBe('#ffffff');
  });

  it('findRegion / selectedRegionOf return undefined / null when nothing is selected', () => {
    const state = initialRedactState({ imageSize: IMAGE });
    expect(findRegion(state, null)).toBeUndefined();
    expect(selectedRegionOf(state)).toBeNull();
  });

  it('normaliseRegionExtent flips negative-extent rects', () => {
    expect(normaliseRegionExtent({ x: 100, y: 100, width: -50, height: -40 })).toEqual({
      x: 50,
      y: 60,
      width: 50,
      height: 40,
    });
    expect(normaliseRegionExtent({ x: 0, y: 0, width: 10, height: 10 })).toEqual({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    });
  });

  it('createCenteredRegion picks a 25%-of-shorter-edge box centred on the image', () => {
    const region = createCenteredRegion({
      imageSize: IMAGE,
      mode: 'pixelate',
      color: '#000000',
      id: 'r_1',
    });
    expect(region.width).toBe(150);
    expect(region.height).toBe(150);
    expect(region.x).toBe(325);
    expect(region.y).toBe(225);
    expect(region.mode).toBe('pixelate');
  });

  it('createCenteredRegion floors at 80px on tiny images', () => {
    const region = createCenteredRegion({
      imageSize: { width: 200, height: 200 },
      mode: 'pixelate',
      color: '#000000',
      id: 'r_1',
    });
    expect(region.width).toBe(80);
    expect(region.height).toBe(80);
  });

  it('REDACT_MODES enumerates exactly the three modes', () => {
    expect([...REDACT_MODES]).toEqual(['pixelate', 'blur', 'solid']);
  });
});

describe('duplicateRegion', () => {
  it('adds a selected copy to the side, with its own id', () => {
    const first = createCenteredRegion({
      imageSize: { width: 400, height: 400 },
      mode: 'blur',
      color: '#000000',
      id: 'r_1',
    });
    const state = addRegion(
      { ...initialRedactState({ imageSize: { width: 400, height: 400 } }), nextRegionNumber: 2 },
      { ...first, rotation: 20 },
    );
    const next = duplicateRegion(state, 'r_1', 16);
    expect(next.regions).toHaveLength(2);
    expect(next.regions[1]).toMatchObject({ x: first.x + 16, rotation: 20, mode: 'blur' });
    expect(next.selectedId).toBe(next.regions[1]?.id);
    expect(next.selectedId).not.toBe('r_1');
    expect(duplicateRegion(state, 'gone', 16)).toBe(state);
  });
});
