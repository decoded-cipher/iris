/* @vitest-environment jsdom */

import type { SavedEdits, SourceImage, UtilityContext } from 'iris-editor-core';
import { createKit } from 'iris-editor-ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorDependencies } from './dependencies.js';
import { openEditor } from './editor.js';
import { applyEdits, packEdits } from './saved-edits.js';
import { createSession, type Session } from './session.js';
import { makeStubDeps, sourceFile } from './stub-dependencies.js';
import type { ToolPlugins, Tools } from './tools.js';
import { createTools } from './tools.js';
import type { EditorInstance, EditorOptions } from './types.js';

const PICTURE = { width: 800, height: 600 };
const source: SourceImage = {
  bitmap: document.createElement('canvas'),
  ...PICTURE,
  mimeType: 'image/png',
};
const NOTE = {
  kind: 'emoji',
  x: 10,
  y: 20,
  emoji: '🎄',
  size: 40,
  rotation: 0,
} as const;
const BLOCK = { x: 1, y: 2, width: 30, height: 40, mode: 'solid', color: '#000000' } as const;
const EDITS: SavedEdits = {
  version: 1,
  picture: PICTURE,
  rotate: { quarterTurns: 1, freeAngle: 0 },
  crop: { x: 100, y: 50, width: 400, height: 300 },
  redact: [BLOCK],
  annotate: [NOTE, { ...NOTE, x: 50 }],
  resize: { scaleX: 0.5, scaleY: 0.25, lockAspect: false },
};

function startSession(edits?: SavedEdits): Session {
  const deps = makeStubDeps();
  const host = { kit: createKit(), panelHost: document.body };
  const plugins = {
    crop: deps.createCropPlugin({
      ...host,
      presets: [],
      presetFilter: undefined,
      toolbarHost: document.body,
    }),
    rotate: deps.createRotatePlugin(),
    flip: deps.createFlipPlugin(),
    filter: deps.createFilterPlugin(host),
    finetune: deps.createFinetunePlugin(host),
    redact: deps.createRedactPlugin(host),
    fill: deps.createFillPlugin(host),
    frame: deps.createFramePlugin(host),
    annotate: deps.createAnnotatePlugin(host),
    sticker: deps.createStickerPlugin({ ...host, storageScope: 'x' }),
    custom: [],
    resize: deps.createResizePlugin(host),
  } satisfies ToolPlugins;
  const tools: Tools = createTools(plugins, { source } as UtilityContext);
  if (edits) applyEdits(source, tools, edits);
  return createSession(source, sourceFile, tools);
}

describe('the edits as data', () => {
  it('hold only what was used', () => {
    expect(packEdits(startSession())).toEqual({ version: 1, picture: PICTURE });
  });

  it('come back as they were', () => {
    const session = startSession(EDITS);
    expect(packEdits(session)).toEqual(EDITS);
    expect(session.history.canUndo()).toBe(false);
    expect(session.tools.crop.store.get().imageSize).toEqual({ width: 600, height: 800 });
  });

  it('keep the shape a crop is held to, and the room around it', () => {
    const crop = { x: 0, y: 0, ...PICTURE, ratio: 4 / 3, room: true };
    const edits: SavedEdits = { version: 1, picture: PICTURE, crop };
    expect(packEdits(startSession(edits)).crop).toEqual(crop);
  });

  it('keep a crop inside the picture', () => {
    const crop = { x: 700, y: -50, width: 400, height: 300 };
    const { rect } = startSession({ version: 1, picture: PICTURE, crop }).tools.crop.store.get();
    expect(rect).toEqual({ x: 400, y: 0, width: 400, height: 300 });
  });

  it('leave no room for two drawings with the same id', () => {
    const { annotate, redact } = startSession(EDITS).tools;
    const { shapes, nextShapeNumber } = annotate.store.get();
    expect(shapes.map(({ id }) => id)).toEqual(['s_1', 's_2']);
    expect(nextShapeNumber).toBe(3);
    expect(redact.store.get().nextRegionNumber).toBe(2);
  });

  it('are a copy', () => {
    const session = startSession(EDITS);
    const packed = packEdits(session);
    session.tools.annotate.store.set({ shapes: [] });
    expect(packed.annotate).toHaveLength(2);
  });
});

/** jsdom has no canvas to show redactions on. */
const { redact: _, ...UNHIDDEN } = EDITS;

describe('an editor opened with edits', () => {
  let editors: EditorInstance[] = [];
  beforeEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
  });
  afterEach(() => {
    for (const editor of editors) editor.destroy();
    editors = [];
    vi.restoreAllMocks();
  });

  async function open(
    options: Partial<EditorOptions> = {},
    dependencies: Partial<EditorDependencies> = {},
  ): Promise<{ editor: EditorInstance; turn(quarterTurns: 0 | 1 | 2 | 3): void }> {
    let ctx: UtilityContext | undefined;
    const base = makeStubDeps(dependencies);
    const host = { kit: createKit(), panelHost: document.body, toolbarHost: document.body };
    const crop = base.createCropPlugin({ ...host, presets: [], presetFilter: undefined });
    const mount = (_host: HTMLElement, context: UtilityContext) => {
      ctx = context;
      return { destroy: () => {} };
    };
    const editor = openEditor(
      { src: sourceFile, ...options },
      { ...base, createCropPlugin: () => ({ ...crop, load: async () => mount }) },
    );
    editors.push(editor);
    await new Promise((resolve) => {
      editor.on('load', resolve);
      editor.on('loaderror', resolve);
    });
    return {
      editor,
      turn(quarterTurns) {
        ctx?.geometry?.rotate.set({ quarterTurns });
        ctx?.bus.emit('commit', { utility: 'crop' });
      },
    };
  }

  it('has them, with nothing to undo', async () => {
    const { editor } = await open({ edits: UNHIDDEN });
    expect(editor).toMatchObject({ hasEdits: true, canUndo: false });
    expect(await editor.getEdits()).toEqual(UNHIDDEN);
    await editor.reset();
    expect(await editor.getEdits()).toEqual({ version: 1, picture: PICTURE });
    await editor.undo();
    expect(await editor.getEdits()).toEqual(UNHIDDEN);
  });

  it('has none for null, and none of the picture before', async () => {
    const { editor } = await open({ edits: null });
    expect(editor.hasEdits).toBe(false);
    await editor.load(sourceFile, { edits: UNHIDDEN });
    expect(editor.hasEdits).toBe(true);
    await editor.load(sourceFile);
    expect(editor.hasEdits).toBe(false);
  });

  it('keeps the picture it had when they are wrong or for another size', async () => {
    const sourceToFile = vi.fn(async () => sourceFile);
    const { editor, turn } = await open({}, { sourceToFile });
    const onError = vi.fn();
    editor.on('loaderror', onError);
    turn(1);
    const wrong = { ...UNHIDDEN, resize: 'half' } as unknown as SavedEdits;
    await expect(editor.load('a.png', { edits: wrong })).rejects.toThrow('resize is wrong');
    expect(sourceToFile).toHaveBeenCalledOnce();
    const other = { ...UNHIDDEN, picture: { width: 80, height: 60 } };
    await expect(editor.load('a.png', { edits: other })).rejects.toThrow(
      'for 80 × 60 pixels, not 800 × 600',
    );
    expect(onError).toHaveBeenCalledTimes(2);
    expect(await editor.getEdits()).toMatchObject({ rotate: { quarterTurns: 1 } });
  });

  it('asks before Close only when there is new work to lose', async () => {
    const confirm = vi.fn(() => false);
    const { turn } = await open({ edits: UNHIDDEN, confirm });
    const close = document.querySelector<HTMLElement>('.iris-button-close');
    turn(0);
    close?.click();
    expect(confirm).toHaveBeenCalledOnce();
    turn(1);
    close?.click();
    expect(confirm).toHaveBeenCalledOnce();
    expect(document.querySelector('.iris-editor')).toBeNull();
  });

  it('gives them with the saved picture, as they were when Save began', async () => {
    let finish: ((file: File) => void) | undefined;
    const encodeSourceImage = vi.fn(
      () =>
        new Promise<File>((resolve) => {
          finish = resolve;
        }),
    );
    const { editor, turn } = await open({ edits: UNHIDDEN }, { encodeSourceImage });
    const onProcess = vi.fn();
    editor.on('process', onProcess);
    document.querySelector<HTMLElement>('.iris-button-export')?.click();
    await vi.waitFor(() => expect(encodeSourceImage).toHaveBeenCalled());
    turn(2);
    finish?.(sourceFile);
    await vi.waitFor(() => expect(onProcess).toHaveBeenCalled());
    expect(onProcess).toHaveBeenCalledWith({ dest: sourceFile, edits: UNHIDDEN });
  });

  it('gives no edits without a picture, or once closed', async () => {
    const sourceToFile = async (): Promise<File> => Promise.reject(new Error('Not found'));
    const { editor } = await open({}, { sourceToFile });
    await expect(editor.getEdits()).rejects.toThrow('No picture is open');
    editor.destroy();
    await expect(editor.getEdits()).rejects.toThrow('closed');
  });
});
