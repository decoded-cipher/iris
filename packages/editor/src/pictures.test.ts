/* @vitest-environment jsdom */
import type { SourceImage, UtilityContext } from 'iris-editor-core';
import { createKit } from 'iris-editor-ui';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPlugins } from './dependencies.js';
import { createPictures, type Pictures } from './pictures.js';
import { makeStubDeps } from './stub-dependencies.js';
import { createTools, type Tools } from './tools.js';

const canvas = (width: number): HTMLCanvasElement =>
  Object.assign(document.createElement('canvas'), { width, height: 6000 });
/** Too large for two of them to be kept. */
const WIDTH = 8000;

describe('the memory of the pictures', () => {
  let tools: Tools;
  let pictures: Pictures;
  let source: SourceImage;
  let made: HTMLCanvasElement[];
  /** Runs before a step is done. */
  let whileBaking: (id: string) => Promise<void> | undefined;

  function open(width: number): void {
    made = [];
    whileBaking = () => undefined;
    const base = makeStubDeps();
    const host = { kit: createKit(), panelHost: document.body };
    const making = (id: string) => async (_state: object, image: SourceImage) => {
      await whileBaking(id);
      // Every step needs the picture before it.
      expect((image.bitmap as HTMLCanvasElement).width).toBe(width);
      const bitmap = canvas(width);
      made.push(bitmap);
      return { ...image, bitmap };
    };
    const deps = makeStubDeps({
      createFinetunePlugin: () => ({
        ...base.createFinetunePlugin(host),
        bake: making('finetune'),
      }),
      createFillPlugin: () => ({ ...base.createFillPlugin(host), bake: making('fill') }),
      createFramePlugin: () => ({ ...base.createFramePlugin(host), bake: making('frame') }),
    });
    const plugins = createPlugins(
      deps,
      { src: '', kit: host.kit, storageScope: '' },
      { panel: document.body, toolbar: document.body },
      { tools: [], onError: () => {} },
    );
    source = { bitmap: canvas(width), width, height: 6000, mimeType: 'image/png' };
    tools = createTools(plugins, { source } as UtilityContext);
    tools.finetune.store.update((state) => ({ ...state, brightness: 10 }));
    tools.fill.store.update(() => ({ color: '#ffffff' }));
    tools.frame.store.update((state) => ({ ...state, presetId: 'solidSharp' }));
    pictures = createPictures(source, tools);
  }
  beforeEach(() => open(WIDTH));

  const isFree = ({ width, height }: HTMLCanvasElement): boolean => width === 0 && height === 0;

  it('is given back for the steps on the way to a large picture', async () => {
    const finished = await pictures.at();
    expect(made.map(isFree)).toEqual([true, true, false]);
    expect(finished.bitmap).toBe(made[2]);
    expect(isFree(source.bitmap as HTMLCanvasElement)).toBe(false);
  });

  it('is kept for steps that are small enough to use again', async () => {
    open(1000);
    await pictures.at();
    expect(made.map(isFree)).toEqual([false, false, false]);
    expect((await pictures.at('fill')).bitmap).toBe(made[0]);
    expect(made).toHaveLength(3);
  });

  it('is kept for the picture a tool shows while a save needs its room', async () => {
    const shown = await pictures.at('fill');
    await pictures.at();
    expect(shown.bitmap).toBe(made[0]);
    expect(made.map(isFree)).toEqual([false, true, false]);
  });

  it('is kept for a picture that another one is being made of', async () => {
    let finishSave: () => void = () => {};
    whileBaking = (id) =>
      id === 'fill'
        ? new Promise((resolve) => {
            finishSave = resolve;
          })
        : undefined;
    const saved = pictures.at();
    await new Promise((resolve) => setTimeout(resolve));
    // Shown from the first step of the save, which then goes on.
    const shown = await pictures.at('fill');
    whileBaking = () => undefined;
    finishSave();
    await saved;
    expect(isFree(shown.bitmap as HTMLCanvasElement)).toBe(false);
  });

  it('is kept when a step changes nothing', async () => {
    Object.assign(tools.frame.plugin, { bake: async (_: object, image: SourceImage) => image });
    const finished = await pictures.at();
    expect(isFree(finished.bitmap as HTMLCanvasElement)).toBe(false);
  });
});
