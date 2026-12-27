/* @vitest-environment jsdom */
import type {
  AnnotateState,
  ChainLink,
  CropPreset,
  CropPresetFilter,
  CropState,
  EditorEvents,
  EventBus,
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
} from '@magicpages/kalotyp-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditorDependencies } from './editor.js';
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
        fillColor: null,
        fontSize: 32,
        fontFamily: 'system',
        fontWeight: 'normal',
        fontStyle: 'normal',
        textAlign: 'left',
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
    createFramePlugin: () => stubFrame,
    runUtilityChain: async (links: readonly ChainLink[], source: SourceImage) => {
      let current = source;
      for (const link of links) current = await link.plugin.bake(link.state, current);
      return current;
    },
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

function activeTab(): string | undefined {
  return document.querySelector<HTMLButtonElement>('.kalotyp-util-nav-button[aria-selected="true"]')
    ?.dataset.utilityId;
}

describe('openDefaultEditor (Ghost contract)', () => {
  it('mounts a host with .pintura-editor on the body', () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    expect(document.querySelector('.pintura-editor')).not.toBeNull();
  });

  it('mounts a .kalotyp-root with `landscape has-navigation` data-env tokens', () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    const root = document.querySelector<HTMLElement>('.kalotyp-root');
    expect(root).not.toBeNull();
    const tokens = (root?.getAttribute('data-env') ?? '').split(/\s+/);
    expect(tokens).toContain('landscape');
    expect(tokens).toContain('has-navigation');
  });

  it('renders a close button matching `.PinturaModal button[title="Close"]`', () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    expect(document.querySelector('.PinturaModal button[title="Close"]')).not.toBeNull();
  });

  it('renders the export button with .kalotyp-button-export and uses `locale.labelButtonExport`', () => {
    openDefaultEditor(
      { src: sourceFile, locale: { labelButtonExport: 'Save and close' } },
      makeStubDeps(),
    );
    const button = document.querySelector<HTMLButtonElement>('.kalotyp-button-export');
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
    const button = document.querySelector<HTMLButtonElement>('.kalotyp-button-export');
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
      const btn = document.querySelector<HTMLButtonElement>('.kalotyp-button-export');
      expect(btn?.disabled).toBe(false);
    });
    document.querySelector<HTMLButtonElement>('.kalotyp-button-export')?.click();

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
    // ESC, not Save (contract §8.2 + the Save UX Ghost expects).
    const willClose = vi.fn(() => false);
    const editor = openDefaultEditor({ src: sourceFile, willClose }, makeStubDeps());
    editor.on('process', () => {});
    await vi.waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>('.kalotyp-button-export');
      expect(btn?.disabled).toBe(false);
    });
    document.querySelector<HTMLButtonElement>('.kalotyp-button-export')?.click();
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
      const btn = document.querySelector<HTMLButtonElement>('.kalotyp-button-export');
      expect(btn?.disabled).toBe(false);
    });
    document.querySelector<HTMLButtonElement>('.kalotyp-button-export')?.click();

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
      document.querySelectorAll<HTMLButtonElement>('.kalotyp-util-nav-button'),
    );
    // No rotate or flip: they are on the Crop screen. No trim: that is for video.
    expect(buttons.map((b) => b.dataset.utilityId)).toEqual([
      'crop',
      'filter',
      'finetune',
      'redact',
      'annotate',
      'frame',
      'sticker',
      'resize',
    ]);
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
        '.kalotyp-util-nav-button[data-utility-id="redact"]',
      );
      expect(button?.disabled).toBe(false);
    });

    const redactButton = document.querySelector<HTMLButtonElement>(
      '.kalotyp-util-nav-button[data-utility-id="redact"]',
    );
    redactButton?.click();

    await vi.waitFor(() => {
      expect(redactMount).toHaveBeenCalledOnce();
    });
    const active = document.querySelector<HTMLButtonElement>(
      '.kalotyp-util-nav-button[aria-selected="true"]',
    );
    expect(active?.dataset.utilityId).toBe('redact');
  });

  it('save bakes the active plugin on top of the committed chain', async () => {
    // Bake-on-switch destructive-edit model: each tab switch with
    // dirty state bakes the leaving plugin into the working image
    // and appends it to the user-action chain. On Save, the chain
    // is already baked into the working image; only the active
    // plugin's bake (if dirty) runs on top. With no edits and no
    // tab switches, only the initial active plugin (`crop`) would
    // bake if its state were dirty — and crop's initial state is a
    // no-op, so nothing bakes at all.
    const order: string[] = [];
    const recordingPlugin = <
      Id extends
        | 'crop'
        | 'rotate'
        | 'flip'
        | 'finetune'
        | 'filter'
        | 'annotate'
        | 'sticker'
        | 'redact'
        | 'resize'
        | 'frame',
    >(
      id: Id,
    ): UtilityPlugin<object> => ({
      id,
      init: () => ({}),
      mount: () => ({ destroy: () => {} }),
      bake: async (_state, source: SourceImage) => {
        order.push(id);
        return source;
      },
    });
    const deps = makeStubDeps({
      createCropPlugin: () => recordingPlugin('crop') as UtilityPlugin<CropState>,
      createRotatePlugin: () => recordingPlugin('rotate') as UtilityPlugin<RotateState>,
      createFlipPlugin: () => recordingPlugin('flip') as UtilityPlugin<FlipState>,
      createFinetunePlugin: () => recordingPlugin('finetune') as UtilityPlugin<FinetuneState>,
      createFilterPlugin: () => recordingPlugin('filter') as UtilityPlugin<FinetuneState>,
      createAnnotatePlugin: () => recordingPlugin('annotate') as UtilityPlugin<AnnotateState>,
      createStickerPlugin: () => recordingPlugin('sticker') as UtilityPlugin<AnnotateState>,
      createRedactPlugin: () => recordingPlugin('redact') as UtilityPlugin<RedactState>,
      createResizePlugin: () => recordingPlugin('resize') as UtilityPlugin<ResizeState>,
      createFramePlugin: () => recordingPlugin('frame') as UtilityPlugin<FrameState>,
    });
    openDefaultEditor({ src: sourceFile }, deps);

    await vi.waitFor(() => {
      const btn = document.querySelector<HTMLButtonElement>('.kalotyp-button-export');
      expect(btn?.disabled).toBe(false);
    });
    order.length = 0;
    document.querySelector<HTMLButtonElement>('.kalotyp-button-export')?.click();

    // Active plugin has `{}` state, which `pluginStateIsNoOp`
    // treats as "non-no-op" via its defensive false-default for
    // unrecognised shapes. The Crop screen edits flip, rotate and
    // crop, so each bakes exactly once, in that order.
    await vi.waitFor(() => {
      expect(order).toEqual(['flip', 'rotate', 'crop']);
    });
  });

  it('filter and finetune share the same store so a click on Filter updates Finetune sliders', async () => {
    const captured: {
      filterStore?: Store<FinetuneState>;
      finetuneStore?: Store<FinetuneState>;
      filterBus?: EventBus<EditorEvents>;
    } = {};
    const trackingFilter: UtilityPlugin<FinetuneState> = {
      id: 'filter',
      init: () => ({
        brightness: 0,
        contrast: 0,
        saturation: 0,
        exposure: 0,
        clarity: 0,
        gamma: 0,
      }),
      mount: (_host, ctx, store) => {
        captured.filterStore = store;
        captured.filterBus = ctx.bus;
        return { destroy: () => {} };
      },
      bake: async (_state, source: SourceImage) => source,
    };
    const trackingFinetune: UtilityPlugin<FinetuneState> = {
      id: 'finetune',
      init: () => ({
        brightness: 0,
        contrast: 0,
        saturation: 0,
        exposure: 0,
        clarity: 0,
        gamma: 0,
      }),
      mount: (_host, _ctx, store) => {
        captured.finetuneStore = store;
        return { destroy: () => {} };
      },
      bake: async (_state, source: SourceImage) => source,
    };
    const deps = makeStubDeps({
      createFinetunePlugin: () => trackingFinetune,
      createFilterPlugin: () => trackingFilter,
    });
    openDefaultEditor({ src: sourceFile, util: 'filter' }, deps);

    await vi.waitFor(() => {
      expect(captured.filterStore).toBeDefined();
    });

    // Switch to finetune so its mount captures the store reference.
    document
      .querySelector<HTMLButtonElement>('.kalotyp-util-nav-button[data-utility-id="finetune"]')
      ?.click();
    await vi.waitFor(() => {
      expect(captured.finetuneStore).toBeDefined();
    });

    const filterStore = captured.filterStore;
    const finetuneStore = captured.finetuneStore;
    if (!filterStore || !finetuneStore) throw new Error('plugin mounts did not capture stores');

    expect(filterStore).toBe(finetuneStore);

    // Writing through the filter store updates the finetune store —
    // because they're the same object.
    filterStore.update(() => ({
      brightness: 5,
      contrast: 10,
      saturation: 40,
      exposure: 0,
      clarity: 5,
      gamma: 0,
    }));
    expect(finetuneStore.get().saturation).toBe(40);
  });

  it('the Sticker tab edits the annotate store and commits through its own bake', async () => {
    const captured: { stickerStore?: Store<AnnotateState>; annotateStore?: Store<AnnotateState> } =
      {};
    const baked: Array<{ id: string; shapeCount: number }> = [];
    const recording = (
      id: 'annotate' | 'sticker',
      key: 'annotateStore' | 'stickerStore',
    ): UtilityPlugin<AnnotateState> => {
      const base = makeStubDeps().createAnnotatePlugin({ panelHost: document.body });
      return {
        ...base,
        id,
        mount: (_host, _ctx, store) => {
          captured[key] = store;
          return { destroy: () => {} };
        },
        bake: async (state, source: SourceImage) => {
          baked.push({ id, shapeCount: state.shapes.length });
          return source;
        },
      };
    };
    const deps = makeStubDeps({
      createAnnotatePlugin: () => recording('annotate', 'annotateStore'),
      createStickerPlugin: () => recording('sticker', 'stickerStore'),
    });
    openDefaultEditor({ src: sourceFile, util: 'sticker' }, deps);
    await vi.waitFor(() => expect(captured.stickerStore).toBeDefined());
    const stickerStore = captured.stickerStore;
    if (!stickerStore) throw new Error('sticker mount did not capture its store');

    stickerStore.update((current) => ({
      ...current,
      shapes: [
        {
          id: 's_1',
          kind: 'sticker',
          x: 10,
          y: 10,
          width: 100,
          height: 20,
          src: 'data:image/png;base64,',
          label: 'AI generated',
          rotation: 0,
        },
      ],
    }));

    // Leaving the tab commits the sticker through the sticker slot's bake…
    document
      .querySelector<HTMLButtonElement>('.kalotyp-util-nav-button[data-utility-id="annotate"]')
      ?.click();
    await vi.waitFor(() => expect(captured.annotateStore).toBeDefined());
    expect(baked).toEqual([{ id: 'sticker', shapeCount: 1 }]);
    // …and Annotate mounts on the same, now reset, store.
    expect(captured.annotateStore).toBe(stickerStore);
    expect(stickerStore.get().shapes).toEqual([]);
  });

  it('commits a slow bake once when the user clicks two tabs while it runs', async () => {
    let stickerStore: Store<AnnotateState> | undefined;
    let releaseBake: () => void = () => {};
    let bakes = 0;
    const base = makeStubDeps().createAnnotatePlugin({ panelHost: document.body });
    const slowSticker: UtilityPlugin<AnnotateState> = {
      ...base,
      id: 'sticker',
      mount: (_host, _ctx, store) => {
        stickerStore = store;
        return { destroy: () => {} };
      },
      bake: (_state, source: SourceImage) => {
        bakes += 1;
        return new Promise((resolve) => {
          releaseBake = () => resolve(source);
        });
      },
    };
    openDefaultEditor(
      { src: sourceFile, util: 'sticker' },
      makeStubDeps({ createStickerPlugin: () => slowSticker }),
    );
    await vi.waitFor(() => expect(stickerStore).toBeDefined());
    stickerStore?.update((current) => ({
      ...current,
      shapes: [
        {
          id: 's_1',
          kind: 'sticker',
          x: 10,
          y: 10,
          width: 100,
          height: 20,
          src: 'data:image/png;base64,',
          label: 'AI generated',
          rotation: 0,
        },
      ],
    }));

    const navButton = (id: string) =>
      document.querySelector<HTMLButtonElement>(
        `.kalotyp-util-nav-button[data-utility-id="${id}"]`,
      );
    navButton('annotate')?.click();
    navButton('crop')?.click();
    releaseBake();

    await vi.waitFor(() => expect(navButton('crop')?.getAttribute('aria-selected')).toBe('true'));
    expect(bakes).toBe(1);
  });

  it('honours `util`, and opens Crop for rotate and flip', async () => {
    openDefaultEditor({ src: sourceFile, util: 'filter' }, makeStubDeps());
    expect(activeTab()).toBe('filter');
    document.body.replaceChildren();
    openDefaultEditor({ src: sourceFile, util: 'rotate' }, makeStubDeps());
    expect(activeTab()).toBe('crop');
  });

  it('saves a filter picked and saved without leaving the Filter tab', async () => {
    const bake = vi.fn(async (_state: FinetuneState, source: SourceImage) => source);
    let store: Store<FinetuneState> | undefined;
    const base = makeStubDeps().createFinetunePlugin({ panelHost: document.body });
    const editor = openDefaultEditor(
      { src: sourceFile, util: 'filter' },
      makeStubDeps({
        createFinetunePlugin: () => ({ ...base, bake }),
        createFilterPlugin: () => ({
          ...base,
          id: 'filter',
          mount: (_host, _ctx, s) => {
            store = s;
            return { destroy: () => {} };
          },
        }),
      }),
    );
    const saved = vi.fn();
    editor.on('process', saved);
    await vi.waitFor(() => expect(store).toBeDefined());
    store?.set({ saturation: -100 });
    document.querySelector<HTMLButtonElement>('.kalotyp-button-export')?.click();
    await vi.waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(bake).toHaveBeenCalledOnce();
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
    const revert = document.querySelector<HTMLButtonElement>('.kalotyp-history-revert');
    expect(revert?.disabled).toBe(true);
    geometry?.rotate.set({ quarterTurns: 1 });
    bus?.emit('commit', { utility: 'crop' });
    expect(revert?.disabled).toBe(false);
    revert?.click();
    await vi.waitFor(() => expect(geometry?.rotate.get().quarterTurns).toBe(0));
    document.querySelector<HTMLButtonElement>('.kalotyp-history-undo')?.click();
    await vi.waitFor(() => expect(geometry?.rotate.get().quarterTurns).toBe(1));
  });

  it('renders disabled undo and redo buttons before the first commit', async () => {
    openDefaultEditor({ src: sourceFile }, makeStubDeps());
    await vi.waitFor(() => {
      const undo = document.querySelector<HTMLButtonElement>('.kalotyp-history-undo');
      expect(undo).not.toBeNull();
      expect(undo?.disabled).toBe(true);
    });
    expect(document.querySelector<HTMLButtonElement>('.kalotyp-history-redo')?.disabled).toBe(true);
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
      expect(document.querySelector<HTMLButtonElement>('.kalotyp-history-undo')?.disabled).toBe(
        false,
      );
    });

    document.querySelector<HTMLButtonElement>('.kalotyp-history-undo')?.click();

    await vi.waitFor(() => {
      expect(store.get().quarterTurns).toBe(0);
    });
    expect(document.querySelector<HTMLButtonElement>('.kalotyp-history-redo')?.disabled).toBe(
      false,
    );

    document.querySelector<HTMLButtonElement>('.kalotyp-history-redo')?.click();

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

    // Switch the user to the filter tab. Bake-on-switch commits the
    // rotate edit into the chain and resets rotate's store; that
    // also captures a history snapshot, so the rotate edit and the
    // tab switch are two distinct undo steps in the new model.
    document
      .querySelector<HTMLButtonElement>('.kalotyp-util-nav-button[data-utility-id="filter"]')
      ?.click();
    await vi.waitFor(() => {
      const active = document.querySelector<HTMLButtonElement>(
        '.kalotyp-util-nav-button[aria-selected="true"]',
      );
      expect(active?.dataset.utilityId).toBe('filter');
    });

    // First undo: revert the tab-switch commit. Crop, where
    // rotate is edited, becomes active because rotate's state is
    // what changed (its store is restored to q:2).
    document.querySelector<HTMLButtonElement>('.kalotyp-history-undo')?.click();

    await vi.waitFor(() => {
      const active = document.querySelector<HTMLButtonElement>(
        '.kalotyp-util-nav-button[aria-selected="true"]',
      );
      expect(active?.dataset.utilityId).toBe('crop');
    });
    expect(rotateStore.get().quarterTurns).toBe(2);

    // Second undo: revert the rotate edit itself.
    document.querySelector<HTMLButtonElement>('.kalotyp-history-undo')?.click();
    await vi.waitFor(() => {
      expect(rotateStore.get().quarterTurns).toBe(0);
    });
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
