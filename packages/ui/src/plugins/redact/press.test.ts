import { createStore, initialRedactState, type RedactState, type Store } from 'iris-editor-core';
import { beforeEach, expect, it, vi } from 'vitest';
import { buildRedactPress } from './press.js';

let store: Store<RedactState>;
let commit: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  store = createStore(initialRedactState({ imageSize: { width: 400, height: 300 } }));
  commit = vi.fn<() => void>();
});

function press(from: [number, number], to: [number, number] = from): void {
  const at = ([clientX, clientY]: [number, number]) =>
    new MouseEvent('pointerdown', { clientX, clientY }) as PointerEvent;
  const drag = buildRedactPress({
    store,
    commit,
    getScale: () => 1,
    toImageSpace: ({ clientX, clientY }) => ({ x: clientX, y: clientY }),
  })(at(from));
  if (to !== from) drag.onMove(at(to));
  drag.onCommit();
}

it('places an area on a click, and the next click beside it only lets go', () => {
  press([50, 60]);
  expect(store.get().regions).toMatchObject([{ x: 50, y: 60, width: 80, height: 48 }]);
  expect(store.get().selectedId).toBe(store.get().regions[0]?.id);
  press([300, 250]);
  expect(store.get().regions).toHaveLength(1);
  expect(store.get().selectedId).toBeNull();
  press([300, 250]);
  expect(store.get().regions).toHaveLength(2);
  expect(commit).toHaveBeenCalledTimes(2);
});

it('draws on a drag in any direction', () => {
  press([200, 200], [150, 120]);
  expect(store.get().regions).toMatchObject([{ x: 150, y: 120, width: 50, height: 80 }]);
});

it('selects an area without a step to undo, and moves it with one', () => {
  press([50, 60]);
  press([300, 250]);
  press([90, 80]);
  expect(store.get().selectedId).toBe(store.get().regions[0]?.id);
  expect(commit).toHaveBeenCalledTimes(1);
  press([90, 80], [110, 90]);
  expect(store.get().regions).toMatchObject([{ x: 70, y: 70 }]);
  expect(commit).toHaveBeenCalledTimes(2);
});
