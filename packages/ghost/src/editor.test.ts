/* @vitest-environment jsdom */
import type {
  AnnotateState,
  CropPreset,
  CropPresetFilter,
  CropState,
  EditorEvents,
  EventBus,
  FillState,
  FinetuneState,
  FlipState,
  FrameState,
  LoadedImage,
  RedactState,
  ResizeState,
  RotateState,
  SourceImage,
  Store,
  UtilityContext,
  UtilityPlugin,
} from 'inovus-iris-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorDependencies } from './dependencies.js';
import { openDefaultEditor } from './editor.js';

const sourceFile = new File([new Uint8Array([137, 80, 78, 71])], 'unedited.png', {
  type: 'image/png',
});

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  document.body.replaceChildren();
});

/**
 * jsdom can't decode images or run a 2D canvas. The two unit tests that
 * round-trip through bake/encode use this stubbed dependency set so we
 * exercise the wiring without depending on those runtimes. The full
 * crop-bake-encode pipeline is verified by the Playwright E2E suite.
 */
function makeStubDeps(overrides: Partial<EditorDependencies> = {}): EditorDependencies {
  const stubLoaded: LoadedImage = {
    element: document.createElement('img'),
    width: 800,
    height: 600,
  };
  const stubCrop: UtilityPlugin<CropState> = {
    id: 'crop',
    init: () => ({
      rect: { x: 0, y: 0, width: 800, height: 600 },
      aspectRatio: undefined,
      activePresetIndex: -1,
      room: false,
      round: false,
      presets: [] as readonly CropPreset[],
      imageSize: { width: 800, height: 600 },
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubRotate: UtilityPlugin<RotateState> = {
    id: 'rotate',
    init: () => ({ quarterTurns: 0, freeAngle: 0 }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFlip: UtilityPlugin<FlipState> = {
    id: 'flip',
    init: () => ({ horizontal: false, vertical: false }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFinetune: UtilityPlugin<FinetuneState> = {
    id: 'finetune',
    init: () => ({
      brightness: 0,
      contrast: 0,
      saturation: 0,
      exposure: 0,
      clarity: 0,
      gamma: 0,
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFilter: UtilityPlugin<FinetuneState> = {
    id: 'filter',
    init: () => ({
      brightness: 0,
      contrast: 0,
      saturation: 0,
      exposure: 0,
      clarity: 0,
      gamma: 0,
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubAnnotate: UtilityPlugin<AnnotateState> = {
    id: 'annotate',
    init: () => ({
      shapes: [],
      selectedId: null,
      activeTool: 'select',
      currentStyle: {
        color: '#000',
        strokeWidth: 4,
        highlightColor: '#ff0',
        fillColor: null,
        fontSize: 32,
        fontFamily: 'system',
        fontWeight: 'normal',
        fontStyle: 'normal',
        textAlign: 'left',
        arrowStart: 'none',
        arrowEnd: 'arrow',
      },
      imageSize: { width: 800, height: 600 },
      nextShapeNumber: 1,
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubSticker: UtilityPlugin<AnnotateState> = {
    ...stubAnnotate,
    id: 'sticker',
  };
  const stubResize: UtilityPlugin<ResizeState> = {
    id: 'resize',
    init: () => ({ scaleX: 1, scaleY: 1, lockAspect: true }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubRedact: UtilityPlugin<RedactState> = {
    id: 'redact',
    init: () => ({
      regions: [],
      nextRegionNumber: 1,
      selectedId: null,
      currentMode: 'pixelate',
      currentColor: '#000000',
      imageSize: { width: 800, height: 600 },
    }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFill: UtilityPlugin<FillState> = {
    id: 'fill',
    init: () => ({ color: null }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  const stubFrame: UtilityPlugin<FrameState> = {
    id: 'frame',
    init: () => ({ presetId: 'none', color: '#000000' }),
    mount: () => ({ destroy: () => {} }),
    bake: async (_state, source: SourceImage) => source,
  };
  return {
    sourceToFile: async (src) =>
      src instanceof File
        ? src
        : src instanceof Blob
          ? new File([src], 'stub.png', { type: 'image/png' })
          : new File([new Uint8Array(0)], 'stub.png', { type: 'image/png' }),
    loadImage: async () => stubLoaded,
    encodeSourceImage: async (_source, options) =>
      new File([new Uint8Array([1, 2, 3])], options.sourceName ?? 'edited.png', {
        type: 'image/png',
      }),
    createCropPlugin: () => stubCrop,
    createRotatePlugin: () => stubRotate,
    createFlipPlugin: () => stubFlip,
    createFinetunePlugin: () => stubFinetune,
    createFilterPlugin: () => stubFilter,
    createAnnotatePlugin: () => stubAnnotate,
    createStickerPlugin: () => stubSticker,
    createRedactPlugin: () => stubRedact,
    createResizePlugin: () => stubResize,
    createFillPlugin: () => stubFill,
    createFramePlugin: () => stubFrame,
    ...overrides,
  };
}

function trackCropGeometry(onMount: (ctx: UtilityContext) => void): UtilityPlugin<CropState> {
  const base = makeStubDeps().createCropPlugin({
    presets: [],
    presetFilter: undefined,
    panelHost: document.body,
    toolbarHost: document.body,
  });
  return {
    ...base,
    mount: (_host, ctx) => {
      onMount(ctx);
      return { destroy: () => {} };
    },
  };
}

const STICKER = {
  id: 's_1',
  kind: 'sticker',
  x: 100,
  y: 60,
  width: 100,
  height: 20,
  src: 'data:image/png;base64,',
  label: 'AI generated',
  rotation: 0,
} as const;

function navButton(id: string): HTMLButtonElement | null {
  return document.querySelector(`.iris-util-nav-button[data-utility-id="${id}"]`);
}

function activeTab(): string | undefined {
  return document.querySelector<HTMLButtonElement>('.iris-util-nav-button[aria-selected="true"]')
    ?.dataset.utilityId;
}

describe('openDefaultEditor (Ghost contract)', () => {
  it('mounts a host with .pintura-editor on the body', () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    expect(document.querySelector('.pintura-editor')).not.toBeNull();
  });

  it('mounts a .iris-root with `landscape has-navigation` data-env tokens', () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    const root = document.querySelector<HTMLElement>('.iris-root');
    expect(root).not.toBeNull();
    const tokens = (root?.getAttribute('data-env') ?? '').split(/\s+/);
    expect(tokens).toContain('landscape');
    expect(tokens).toContain('has-navigation');
  });

  it('renders a close button matching `.PinturaModal button[title="Close"]`', () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    expect(document.querySelector('.PinturaModal button[title="Close"]')).not.toBeNull();
  });

  it('renders the export button with .iris-button-export and uses `locale.labelButtonExport`', () => {
    openDefaultEditor(
      { src: sourceFile, locale: { labelButtonExport: 'Save and close' } },
      makeStubDeps(),
    );
    const button = document.querySelector<HTMLButtonElement>('.iris-button-export');
    expect(button).not.toBeNull();
    expect(button?.textContent).toContain('Save and close');
  });

  it('disables the export button until the image has loaded', async () => {
    let resolveLoad: ((value: LoadedImage) => void) | undefined;
    const loadStarted = new Promise<void>((startResolve) => {
      const deps = makeStubDeps({
        loadImage: () =>
          new Promise<LoadedImage>((resolve) => {
            resolveLoad = resolve;
            startResolve();
          }),
      });
      openDefaultEditor({ src: sourceFile }, deps);
    });
    const button = document.querySelector<HTMLButtonElement>('.iris-button-export');
    expect(button?.disabled).toBe(true);
    await loadStarted;
    resolveLoad?.({ element: document.createElement('img'), width: 100, height: 100 });
    await vi.waitFor(() => {
      expect(button?.disabled).toBe(false);
    });
  });

  it('returns an instance whose .on(process, …) fires with `dest: File` after the export click', async () => {
    const editor = openDefaultEditor({ src: sourceFile }, makeStubDeps());
    const handler = vi.fn();
    editor.on('process', handler);

    await vi.waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>('.iris-button-export');
      expect(btn?.disabled).toBe(false);
    });
    document.querySelector<HTMLButtonElement>('.iris-button-export')?.click();

    await vi.waitFor(() => {
      expect(handler).toHaveBeenCalledOnce();
    });

    const [arg] = handler.mock.calls[0] as [{ dest: File }];
    expect(arg.dest).toBeInstanceOf(File);
    expect(arg.dest.name.length).toBeGreaterThan(0);
  });

  it('emits loaderror when image loading fails', async () => {
    const deps = makeStubDeps({
      loadImage: async () => {
        throw new Error('CORS blocked');
      },
    });
    const editor = openDefaultEditor({ src: 'https://cdn/example.jpg' }, deps);
    const handler = vi.fn();
    editor.on('loaderror', handler);

    await vi.waitFor(() => {
      expect(handler).toHaveBeenCalledOnce();
    });
    expect(handler.mock.calls[0]?.[0]).toMatchObject({ message: 'CORS blocked' });
  });

  it('honours willClose() === false to keep the editor open on close click', () => {
    const willClose = vi.fn(() => false);
    openDefaultEditor({ src: sourceFile, willClose }, makeStubDeps());
    document.querySelector<HTMLButtonElement>('.PinturaModal button[title="Close"]')?.click();
    expect(willClose).toHaveBeenCalled();
    expect(document.querySelector('.pintura-editor')).not.toBeNull();
  });

  it('removes the editor from the DOM when willClose() returns true', () => {
    openDefaultEditor({ src: sourceFile, willClose: () => true }, makeStubDeps());
    document.querySelector<HTMLButtonElement>('.PinturaModal button[title="Close"]')?.click();
    expect(document.querySelector('.pintura-editor')).toBeNull();
  });

  it('cleans up automatically after the process event fires, regardless of willClose', async () => {
    // Ghost's willClose() returns false except after the Close button is
    // clicked. After Save, we close unconditionally — willClose vetoes
    // ESC, not Save (the Save behaviour Ghost expects).
    const willClose = vi.fn(() => false);
    const editor = openDefaultEditor({ src: sourceFile, willClose }, makeStubDeps());
    editor.on('process', () => {});
    await vi.waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>('.iris-button-export');
      expect(btn?.disabled).toBe(false);
    });
    document.querySelector<HTMLButtonElement>('.iris-button-export')?.click();
    await vi.waitFor(() => {
      expect(document.querySelector('.pintura-editor')).toBeNull();
    });
  });

  it('emits destroy once the editor has closed itself after Save', async () => {
    // The only signal a host tracking open-state gets when Save closes the
    // editor: Save bypasses willClose, so without this event such a host
    // stays "open" forever and never re-enables its own save button.
    const editor = openDefaultEditor({ src: sourceFile, willClose: () => false }, makeStubDeps());
    const handler = vi.fn();
    editor.on('destroy', handler);

    await vi.waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>('.iris-button-export');
      expect(btn?.disabled).toBe(false);
    });
    document.querySelector<HTMLButtonElement>('.iris-button-export')?.click();

    await vi.waitFor(() => {
      expect(handler).toHaveBeenCalledOnce();
    });
  });

  it('exposes destroy(), which removes the editor from the DOM and emits destroy', () => {
    const editor = openDefaultEditor({ src: sourceFile }, makeStubDeps());
    const handler = vi.fn();
    editor.on('destroy', handler);

    expect(typeof editor.destroy).toBe('function');
    editor.destroy();

    expect(document.querySelector('.pintura-editor')).toBeNull();
    expect(handler).toHaveBeenCalledOnce();
  });

  it('does not let willClose veto destroy()', () => {
    // willClose guards user dismissal. A host calling destroy() on unmount
    // must not be refusable, or the modal leaks into the next route.
    const willClose = vi.fn(() => false);
    const editor = openDefaultEditor({ src: sourceFile, willClose }, makeStubDeps());

    editor.destroy();

    expect(willClose).not.toHaveBeenCalled();
    expect(document.querySelector('.pintura-editor')).toBeNull();
  });

  it('treats destroy() after the editor already closed itself as a no-op', () => {
    const editor = openDefaultEditor({ src: sourceFile, willClose: () => true }, makeStubDeps());
    const handler = vi.fn();
    editor.on('destroy', handler);
    document.querySelector<HTMLButtonElement>('.PinturaModal button[title="Close"]')?.click();
    expect(handler).toHaveBeenCalledOnce();

    expect(() => editor.destroy()).not.toThrow();
    expect(handler).toHaveBeenCalledOnce();
  });

  it('passes the cropSelectPresetOptions and filter through to the crop plugin', async () => {
    const createCropPlugin = vi.fn((opts) => ({
      id: 'crop' as const,
      init: () => ({
        rect: { x: 0, y: 0, width: 100, height: 100 },
        aspectRatio: undefined,
        activePresetIndex: -1,
        room: false,
        round: false,
        presets: opts.presets,
        imageSize: { width: 100, height: 100 },
      }),
      mount: () => ({ destroy: () => {} }),
      bake: async (_state: CropState, src: SourceImage) => src,
    }));
    const deps = makeStubDeps({ createCropPlugin });
    const presets: readonly CropPreset[] = [
      [undefined, 'Custom'],
      [1, 'Square'],
    ];
    const filter: CropPresetFilter = 'landscape';
    openDefaultEditor(
      { src: sourceFile, cropSelectPresetOptions: presets, cropSelectPresetFilter: filter },
      deps,
    );
    await vi.waitFor(() => {
      expect(createCropPlugin).toHaveBeenCalled();
    });
    expect(createCropPlugin.mock.calls[0]?.[0]).toMatchObject({
      presets,
      presetFilter: filter,
    });
  });

  it('opens dark and solid unless the host asks for another look', () => {
    const look = () => ({ ...document.querySelector<HTMLElement>('.pintura-editor')?.dataset });
    const editor = openDefaultEditor({ src: sourceFile }, makeStubDeps());
    expect(look()).toMatchObject({ theme: 'dark', background: 'solid' });
    editor.destroy();
    openDefaultEditor({ src: sourceFile, theme: 'light', background: 'glass' }, makeStubDeps());
    expect(look()).toMatchObject({ theme: 'light', background: 'glass' });
  });

  it('tolerates extra unknown option keys without crashing', () => {
    expect(() =>
      openDefaultEditor(
        {
          src: sourceFile,
          enableTransparencyGrid: true,
          util: 'crop',
          utils: ['crop', 'filter', 'finetune', 'redact', 'annotate', 'trim', 'frame', 'resize'],
          cropSelectPresetFilter: 'landscape',
          cropSelectPresetOptions: [
            [undefined, 'Custom'],
            [1, 'Square'],
          ],
          previewPad: true,
          somethingGhostMightAddLater: 'hello',
        } as never,
        makeStubDeps(),
      ),
    ).not.toThrow();
  });

  it('renders the tool rail in order, with crop open by default', async () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    const buttons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.iris-util-nav-button'),
    );
    // No rotate or flip: they are on the Crop screen. No trim: that is for video.
    expect(buttons.map((b) => b.dataset.utilityId)).toEqual([
      'crop',
      'filter',
      'finetune',
      'redact',
      'annotate',
      'frame',
      'fill',
      'sticker',
      'resize',
    ]);
    expect(activeTab()).toBe('crop');
  });

  it.each([
    [['resize', 'filter', 'nonsense'], 'resize', ['filter', 'resize'], 'resize'],
    [['filter', 'resize'], 'crop', ['filter', 'resize'], 'filter'],
  ])('shows only the tools in %j', (tools, util, shown, open) => {
    openDefaultEditor({ src: sourceFile, tools, util }, makeStubDeps());
    const buttons = [...document.querySelectorAll<HTMLElement>('.iris-util-nav-button')];
    expect(buttons.map((button) => button.dataset.utilityId)).toEqual(shown);
    expect(activeTab()).toBe(open);
  });

  it.each([[[]], [['nonsense']]])('shows every tool when none in %j is known', (tools) => {
    openDefaultEditor({ src: sourceFile, tools }, makeStubDeps());
    expect(document.querySelectorAll('.iris-util-nav-button')).toHaveLength(9);
    expect(activeTab()).toBe('crop');
  });

  it('mounts the requested utility when its nav button is clicked', async () => {
    const redactMount = vi.fn(() => ({ destroy: vi.fn() }));
    const base = makeStubDeps().createRedactPlugin({ panelHost: document.body });
    const deps = makeStubDeps({
      createRedactPlugin: () => ({
        ...base,
        mount: redactMount,
      }),
    });
    openDefaultEditor({ src: sourceFile }, deps);

    await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>(
        '.iris-util-nav-button[data-utility-id="redact"]',
      );
      expect(button?.disabled).toBe(false);
    });

    const redactButton = document.querySelector<HTMLButtonElement>(
      '.iris-util-nav-button[data-utility-id="redact"]',
    );
    redactButton?.click();

    await vi.waitFor(() => {
      expect(redactMount).toHaveBeenCalledOnce();
    });
    const active = document.querySelector<HTMLButtonElement>(
      '.iris-util-nav-button[aria-selected="true"]',
    );
    expect(active?.dataset.utilityId).toBe('redact');
  });

  it('saves every edit in a fixed order, whatever order they were made in', async () => {
    // Each stub bake adds its name to the picture's type, so the type tells the order.
    let order = '';
    const base = makeStubDeps();
    const host = { panelHost: document.body };
    const stores: {
      frame?: Store<FrameState>;
      redact?: Store<RedactState>;
      finetune?: Store<FinetuneState>;
      flip?: Store<FlipState> | undefined;
    } = {};
    const track = <T extends object>(
      plugin: UtilityPlugin<T>,
      onMount: (ctx: UtilityContext, store: Store<T>) => void,
    ): UtilityPlugin<T> => ({
      ...plugin,
      mount: (_host, ctx, store) => {
        onMount(ctx, store);
        return { destroy: () => {} };
      },
      bake: async (_state, source) => ({ ...source, mimeType: `${source.mimeType} ${plugin.id}` }),
    });
    const editor = openDefaultEditor(
      { src: sourceFile },
      makeStubDeps({
        encodeSourceImage: async (picture) => {
          order = picture.mimeType;
          return sourceFile;
        },
        createCropPlugin: (options) =>
          track(base.createCropPlugin(options), (ctx) => {
            stores.flip = ctx.geometry?.flip;
          }),
        createFlipPlugin: () => track(base.createFlipPlugin(), () => {}),
        createFramePlugin: () =>
          track(base.createFramePlugin(host), (_ctx, store) => {
            stores.frame = store;
          }),
        createRedactPlugin: () =>
          track(base.createRedactPlugin(host), (_ctx, store) => {
            stores.redact = store;
          }),
        createFinetunePlugin: () =>
          track(base.createFinetunePlugin(host), (_ctx, store) => {
            stores.finetune = store;
          }),
      }),
    );
    const saved = vi.fn();
    editor.on('process', saved);

    await vi.waitFor(() => expect(stores.flip).toBeDefined());
    stores.flip?.set({ horizontal: true });
    navButton('frame')?.click();
    await vi.waitFor(() => expect(stores.frame).toBeDefined());
    stores.frame?.set({ presetId: 'hook' });
    navButton('redact')?.click();
    await vi.waitFor(() => expect(stores.redact).toBeDefined());
    stores.redact?.set({
      regions: [{ id: 'r', x: 1, y: 1, width: 9, height: 9, mode: 'solid', color: '#000000' }],
    });
    navButton('finetune')?.click();
    await vi.waitFor(() => expect(stores.finetune).toBeDefined());
    stores.finetune?.set({ brightness: 20 });
    document.querySelector<HTMLButtonElement>('.iris-button-export')?.click();
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(order).toBe('image/png flip finetune redact frame');
  });

  it('keeps Filter and Finetune apart, and shows each what the other does', async () => {
    const contexts: Partial<Record<string, UtilityContext>> = {};
    const stores: Partial<Record<string, Store<FinetuneState>>> = {};
    const base = makeStubDeps().createFinetunePlugin({ panelHost: document.body });
    const track = (id: 'filter' | 'finetune'): UtilityPlugin<FinetuneState> => ({
      ...base,
      id,
      mount: (_host, ctx, store) => {
        contexts[id] = ctx;
        stores[id] = store;
        return { destroy: () => {} };
      },
    });
    openDefaultEditor(
      { src: sourceFile, util: 'filter' },
      makeStubDeps({
        createFilterPlugin: () => track('filter'),
        createFinetunePlugin: () => track('finetune'),
      }),
    );
    await vi.waitFor(() => expect(stores.filter).toBeDefined());
    stores.filter?.set({ saturation: 40 });
    navButton('finetune')?.click();
    await vi.waitFor(() => expect(stores.finetune).toBeDefined());
    expect(stores.finetune?.get().saturation).toBe(0);
    expect(contexts.finetune?.tones?.before).toEqual([expect.objectContaining({ saturation: 40 })]);
  });

  it('keeps drawings editable after leaving, and moves them with a crop', async () => {
    let drawings: Store<AnnotateState> | undefined;
    let crop: Store<CropState> | undefined;
    const base = makeStubDeps();
    openDefaultEditor(
      { src: sourceFile, util: 'annotate' },
      makeStubDeps({
        createAnnotatePlugin: (options) => ({
          ...base.createAnnotatePlugin(options),
          mount: (_host, _ctx, store) => {
            drawings = store;
            return { destroy: () => {} };
          },
        }),
        createCropPlugin: (options) => ({
          ...base.createCropPlugin(options),
          mount: (_host, _ctx, store) => {
            crop = store;
            return { destroy: () => {} };
          },
        }),
      }),
    );
    await vi.waitFor(() => expect(drawings).toBeDefined());
    drawings?.set({ shapes: [STICKER], selectedId: STICKER.id });
    navButton('crop')?.click();
    await vi.waitFor(() => expect(crop).toBeDefined());
    crop?.set({ rect: { x: 50, y: 20, width: 400, height: 300 } });
    navButton('annotate')?.click();
    await vi.waitFor(() => expect(activeTab()).toBe('annotate'));
    expect(drawings?.get()).toMatchObject({
      shapes: [{ id: STICKER.id, x: STICKER.x - 50, y: STICKER.y - 20 }],
      selectedId: null,
      imageSize: { width: 400, height: 300 },
    });

    // The crop is one step, and undoing it moves the drawing back.
    document.querySelector<HTMLButtonElement>('.iris-history-undo')?.click();
    await vi.waitFor(() => expect(activeTab()).toBe('crop'));
    expect(drawings?.get().shapes).toEqual([STICKER]);
  });

  it('bakes once when two tabs are clicked while it runs, and keeps the shape', async () => {
    let store: Store<AnnotateState> | undefined;
    let releaseBake: () => void = () => {};
    let bakes = 0;
    const base = makeStubDeps().createAnnotatePlugin({ panelHost: document.body });
    openDefaultEditor(
      { src: sourceFile, util: 'sticker' },
      makeStubDeps({
        createStickerPlugin: () => ({
          ...base,
          id: 'sticker',
          mount: (_host, _ctx, shared) => {
            store = shared;
            return { destroy: () => {} };
          },
        }),
        createAnnotatePlugin: () => ({
          ...base,
          bake: (_state, source: SourceImage) => {
            bakes += 1;
            return new Promise((resolve) => {
              releaseBake = () => resolve({ ...source });
            });
          },
        }),
      }),
    );
    await vi.waitFor(() => expect(store).toBeDefined());
    store?.set({ shapes: [STICKER] });
    navButton('resize')?.click();
    navButton('crop')?.click();
    releaseBake();
    await vi.waitFor(() => expect(activeTab()).toBe('crop'));
    expect(bakes).toBe(1);
    expect(store?.get().shapes).toEqual([STICKER]);
  });

  it('says so when a save fails, and stays open', async () => {
    openDefaultEditor(
      { src: sourceFile },
      makeStubDeps({
        encodeSourceImage: async () => {
          throw new Error('Out of memory');
        },
      }),
    );
    const save = document.querySelector<HTMLButtonElement>('.iris-button-export');
    await vi.waitFor(() => expect(save?.disabled).toBe(false));
    save?.click();
    expect(save?.textContent).toContain('Saving');
    await vi.waitFor(() =>
      expect(document.querySelector('[role="alert"]')?.textContent).toContain('Out of memory'),
    );
    expect(save?.getAttribute('aria-disabled')).toBe('false');
    expect(save?.textContent).toContain('Save and close');
  });

  it('never delivers a picture after it was closed mid-save', async () => {
    let finish: (file: File) => void = () => {};
    const editor = openDefaultEditor(
      { src: sourceFile },
      makeStubDeps({
        encodeSourceImage: () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      }),
    );
    const saved = vi.fn();
    editor.on('process', saved);
    const save = document.querySelector<HTMLButtonElement>('.iris-button-export');
    await vi.waitFor(() => expect(save?.disabled).toBe(false));
    save?.click();
    await new Promise((resolve) => setTimeout(resolve, 40));
    editor.destroy();
    finish(sourceFile);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(saved).not.toHaveBeenCalled();
  });

  it('asks before Close throws edits away, and before telling Ghost', async () => {
    let geometry: UtilityContext['geometry'];
    const willClose = vi.fn(() => true);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    openDefaultEditor(
      { src: sourceFile, willClose },
      makeStubDeps({
        createCropPlugin: () =>
          trackCropGeometry((ctx) => {
            geometry = ctx.geometry;
          }),
      }),
    );
    await vi.waitFor(() => expect(geometry).toBeDefined());
    geometry?.rotate.set({ quarterTurns: 1 });
    const closeButton = document.querySelector<HTMLButtonElement>('.iris-button-close');
    closeButton?.click();
    expect(confirm).toHaveBeenCalledOnce();
    expect(willClose).not.toHaveBeenCalled();
    expect(document.querySelector('.pintura-editor')).not.toBeNull();
    confirm.mockReturnValue(true);
    closeButton?.click();
    expect(document.querySelector('.pintura-editor')).toBeNull();
    confirm.mockRestore();
  });

  it('honours `util`, and opens Crop for rotate and flip', async () => {
    openDefaultEditor({ src: sourceFile, util: 'filter' }, makeStubDeps());
    expect(activeTab()).toBe('filter');
    document.body.replaceChildren();
    openDefaultEditor({ src: sourceFile, util: 'rotate' }, makeStubDeps());
    expect(activeTab()).toBe('crop');
  });

  it('reverts every change, and undo brings them back', async () => {
    let geometry: UtilityContext['geometry'];
    let bus: EventBus<EditorEvents> | undefined;
    const base = makeStubDeps().createCropPlugin({
      presets: [],
      presetFilter: undefined,
      panelHost: document.body,
      toolbarHost: document.body,
    });
    openDefaultEditor(
      { src: sourceFile },
      makeStubDeps({
        createCropPlugin: () => ({
          ...base,
          mount: (_host, ctx) => {
            geometry = ctx.geometry;
            bus = ctx.bus;
            return { destroy: () => {} };
          },
        }),
      }),
    );
    await vi.waitFor(() => expect(geometry).toBeDefined());
    const revert = document.querySelector<HTMLButtonElement>('.iris-history-revert');
    expect(revert?.disabled).toBe(true);
    geometry?.rotate.set({ quarterTurns: 1 });
    bus?.emit('commit', { utility: 'crop' });
    expect(revert?.disabled).toBe(false);
    revert?.click();
    await vi.waitFor(() => expect(geometry?.rotate.get().quarterTurns).toBe(0));
    document.querySelector<HTMLButtonElement>('.iris-history-undo')?.click();
    await vi.waitFor(() => expect(geometry?.rotate.get().quarterTurns).toBe(1));
  });

  it('renders disabled undo and redo buttons before the first commit', async () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    await vi.waitFor(() => {
      const undo = document.querySelector<HTMLButtonElement>('.iris-history-undo');
      expect(undo).not.toBeNull();
      expect(undo?.disabled).toBe(true);
    });
    expect(document.querySelector<HTMLButtonElement>('.iris-history-redo')?.disabled).toBe(true);
  });

  it('captures plugin commits and undoes them via the editor history', async () => {
    const captured: { storeRef?: Store<RotateState> | undefined; busRef?: EventBus<EditorEvents> } =
      {};
    const trackCrop = trackCropGeometry((ctx) => {
      captured.storeRef = ctx.geometry?.rotate;
      captured.busRef = ctx.bus;
    });
    const deps = makeStubDeps({ createCropPlugin: () => trackCrop });
    openDefaultEditor({ src: sourceFile, util: 'crop' }, deps);

    await vi.waitFor(() => {
      expect(captured.storeRef).toBeDefined();
    });
    const store = captured.storeRef;
    const bus = captured.busRef;
    if (!store || !bus) throw new Error('plugin mount did not capture store/bus');

    // Simulate a plugin doing a commit boundary: write state, emit
    // `commit` for that utility. The editor coordinator should capture
    // the snapshot.
    store.set({ quarterTurns: 1 });
    bus.emit('commit', { utility: 'rotate' });

    await vi.waitFor(() => {
      expect(document.querySelector<HTMLButtonElement>('.iris-history-undo')?.disabled).toBe(false);
    });

    document.querySelector<HTMLButtonElement>('.iris-history-undo')?.click();

    await vi.waitFor(() => {
      expect(store.get().quarterTurns).toBe(0);
    });
    expect(document.querySelector<HTMLButtonElement>('.iris-history-redo')?.disabled).toBe(false);

    document.querySelector<HTMLButtonElement>('.iris-history-redo')?.click();

    await vi.waitFor(() => {
      expect(store.get().quarterTurns).toBe(1);
    });
  });

  it('auto-switches to the affected utility when undo crosses tabs', async () => {
    const captured: { rotateStore?: Store<RotateState> | undefined; bus?: EventBus<EditorEvents> } =
      {};
    const trackCrop = trackCropGeometry((ctx) => {
      captured.rotateStore = ctx.geometry?.rotate;
      captured.bus = ctx.bus;
    });
    const deps = makeStubDeps({ createCropPlugin: () => trackCrop });
    openDefaultEditor({ src: sourceFile, util: 'crop' }, deps);
    await vi.waitFor(() => {
      expect(captured.rotateStore).toBeDefined();
    });

    const rotateStore = captured.rotateStore;
    const bus = captured.bus;
    if (!rotateStore || !bus) throw new Error('rotate plugin did not capture store/bus');
    rotateStore.set({ quarterTurns: 2 });
    bus.emit('commit', { utility: 'rotate' });

    navButton('filter')?.click();
    await vi.waitFor(() => expect(activeTab()).toBe('filter'));

    // Switching tabs is no step of its own: one undo takes the turn back, on its own screen.
    document.querySelector<HTMLButtonElement>('.iris-history-undo')?.click();
    await vi.waitFor(() => expect(activeTab()).toBe('crop'));
    expect(rotateStore.get().quarterTurns).toBe(0);
  });

  it('keyboard shortcut Ctrl+Z triggers undo', async () => {
    const captured: { store?: Store<RotateState> | undefined; bus?: EventBus<EditorEvents> } = {};
    const trackCrop = trackCropGeometry((ctx) => {
      captured.store = ctx.geometry?.rotate;
      captured.bus = ctx.bus;
    });
    openDefaultEditor(
      { src: sourceFile, util: 'crop' },
      makeStubDeps({ createCropPlugin: () => trackCrop }),
    );
    await vi.waitFor(() => {
      expect(captured.store).toBeDefined();
    });

    const store = captured.store;
    const bus = captured.bus;
    if (!store || !bus) throw new Error('rotate plugin did not capture store/bus');
    store.set({ quarterTurns: 1 });
    bus.emit('commit', { utility: 'rotate' });

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }),
    );

    await vi.waitFor(() => {
      expect(store.get().quarterTurns).toBe(0);
    });
  });
});
