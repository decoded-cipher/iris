import {
  type AnnotateState,
  type ChainLink,
  type CropPreset,
  type CropPresetFilter,
  type CropState,
  createStore,
  type EditorEvents,
  type EncodeOptions,
  EventBus,
  encodeSourceImage,
  FILTER_PRESETS,
  type FinetuneState,
  type FlipState,
  type FramePresetId,
  type FrameState,
  findActivePreset,
  History,
  type LoadedImage,
  loadImage,
  type OutputState,
  type RedactState,
  type ResizeState,
  type RotateState,
  runUtilityChain,
  type SessionSnapshot,
  type SourceImage,
  type Store,
  type UndoResult,
  type UtilityContext,
  type UtilityId,
  type UtilityPlugin,
  ViewportController,
} from 'inovus-iris-core';
import {
  attachStageGestures,
  buildUtilityNav,
  type CheatsheetHandle,
  createAnnotatePlugin,
  createCropPlugin,
  createFilterPlugin,
  createFinetunePlugin,
  createFlipPlugin,
  createFramePlugin,
  createRedactPlugin,
  createResizePlugin,
  createRotatePlugin,
  createStickerPlugin,
  type FocusTrapHandle,
  getSiteScope,
  glidePicture,
  type IrisPreferences,
  installFocusTrap,
  loadPreferences,
  mountShell,
  type OutputPopoverHandle,
  openCheatsheet,
  openOutputPopover,
  openPreferencesModal,
  type PreferencesModalHandle,
  pictureOnPage,
  savePreferences,
  setActiveUtilityButton,
  type UtilityNavElements,
  type UtilityNavEntry,
} from 'inovus-iris-ui';
import type {
  EditorEventName,
  EditorEventPayloads,
  EditorInstance,
  EditorOptions,
  FrameOption,
} from './contract.js';
import { DEFAULT_CROP_PRESETS } from './default-presets.js';
import { type ChainEntry, canvasMeasureLine, createFlipPreview } from './flip-placement.js';
import { installKeyboardShortcuts } from './keyboard.js';
import {
  CHAIN_SNAPSHOT_KEY,
  captureSnapshot,
  type PluginSlot,
  pluginStateIsNoOp,
  type SessionState,
} from './session.js';
import {
  bakePending,
  commitPending,
  hasPendingEdits,
  revertSession,
  runEntries,
  tabFor,
} from './session-bake.js';
import { sourceToFile } from './source-image.js';
import { buildHistoryControls, buildZoomControls } from './top-bar.js';

type CropFactoryOptions = {
  presets: readonly CropPreset[];
  presetFilter: CropPresetFilter | undefined;
  panelHost: HTMLElement;
  toolbarHost: HTMLElement;
};

type FrameFactoryOptions = {
  panelHost: HTMLElement;
  labels?: Partial<Record<FramePresetId, string>> | undefined;
};

export interface EditorDependencies {
  sourceToFile(src: string | Blob | File): Promise<File>;
  loadImage(src: string | Blob | File): Promise<LoadedImage>;
  encodeSourceImage(source: SourceImage, options: EncodeOptions): Promise<File>;
  createCropPlugin(options: CropFactoryOptions): UtilityPlugin<CropState>;
  createRotatePlugin(): UtilityPlugin<RotateState>;
  createFlipPlugin(): UtilityPlugin<FlipState>;
  createFinetunePlugin(options: { panelHost: HTMLElement }): UtilityPlugin<FinetuneState>;
  createFilterPlugin(options: { panelHost: HTMLElement }): UtilityPlugin<FinetuneState>;
  createAnnotatePlugin(options: { panelHost: HTMLElement }): UtilityPlugin<AnnotateState>;
  createStickerPlugin(options: {
    panelHost: HTMLElement;
    siteScope: string;
  }): UtilityPlugin<AnnotateState>;
  createRedactPlugin(options: { panelHost: HTMLElement }): UtilityPlugin<RedactState>;
  createResizePlugin(options: { panelHost: HTMLElement }): UtilityPlugin<ResizeState>;
  createFramePlugin(options: FrameFactoryOptions): UtilityPlugin<FrameState>;
  runUtilityChain(links: readonly ChainLink[], source: SourceImage): Promise<SourceImage>;
}

const defaultDependencies: EditorDependencies = {
  sourceToFile,
  loadImage,
  encodeSourceImage,
  createCropPlugin,
  createRotatePlugin,
  createFlipPlugin,
  createFinetunePlugin,
  createFilterPlugin,
  createAnnotatePlugin,
  createStickerPlugin,
  createRedactPlugin,
  createResizePlugin,
  createFramePlugin,
  runUtilityChain,
};

// Rotate and flip have no tab of their own: they are edited on the Crop screen.
const NAV_ORDER: readonly UtilityNavEntry[] = [
  { id: 'crop', label: 'Crop', icon: 'crop' },
  { id: 'filter', label: 'Filter', icon: 'filter' },
  { id: 'finetune', label: 'Finetune', icon: 'finetune' },
  { id: 'redact', label: 'Redact', icon: 'redact' },
  { id: 'annotate', label: 'Annotate', icon: 'annotate' },
  { id: 'frame', label: 'Frame', icon: 'frame' },
  { id: 'sticker', label: 'Sticker', icon: 'sticker' },
  { id: 'resize', label: 'Resize', icon: 'resize' },
];

export function openDefaultEditor(
  options: EditorOptions,
  dependencies: EditorDependencies = defaultDependencies,
): EditorInstance {
  const bus = new EventBus<EditorEventPayloads>();
  const editorBus = new EventBus<EditorEvents>();
  const viewportController = new ViewportController();
  const exportLabel = readExportLabel(options);

  const host = document.createElement('div');
  host.dataset.irisHost = '';
  document.body.appendChild(host);

  let exporting = false;
  let restoringFromHistory = false;

  const siteScope = getSiteScope(options.src);
  let preferences: IrisPreferences = loadPreferences(siteScope);
  let prefsSaveTimer: ReturnType<typeof setTimeout> | undefined;
  function schedulePrefsSave(): void {
    if (prefsSaveTimer !== undefined) clearTimeout(prefsSaveTimer);
    prefsSaveTimer = setTimeout(() => {
      prefsSaveTimer = undefined;
      savePreferences(siteScope, preferences);
    }, 250);
  }
  function applyPrefsPatch(patch: Partial<IrisPreferences>): void {
    preferences = { ...preferences, ...patch };
    schedulePrefsSave();
  }

  const outputStore = createStore<OutputState>({
    mimeChoice: preferences.outputMimeChoice,
    quality: preferences.outputQuality,
    stripMetadata: preferences.outputStripMetadata,
  });
  outputStore.subscribe((state) => {
    applyPrefsPatch({
      outputMimeChoice: state.mimeChoice,
      outputQuality: state.quality,
      outputStripMetadata: state.stripMetadata,
    });
  });
  let outputPopover: OutputPopoverHandle | null = null;
  let preferencesModal: PreferencesModalHandle | null = null;
  let cheatsheet: CheatsheetHandle | null = null;

  const session: SessionState = {
    slots: new Map(),
    sourceImage: undefined,
    sourceName: undefined,
    sourceFile: undefined,
    active: undefined,
    statusElement: undefined,
    history: undefined,
    committedChain: [],
    workingImage: undefined,
  };

  const shell = mountShell({
    host,
    exportLabel,
    onExportClick: () => {
      void handleExport();
    },
    onCloseClick: () => {
      attemptClose();
    },
    onOutputSettingsClick: () => {
      toggleOutputPopover();
    },
    onPrefsClick: () => {
      togglePreferencesModal();
    },
  });

  const initialActiveId: UtilityId = readInitialUtility(options);
  const nav = buildUtilityNav(
    NAV_ORDER,
    initialActiveId,
    (id) => {
      runExclusive(() => switchActive(id));
    },
    { panelId: shell.utilMain.id },
  );
  for (const button of nav.buttons.values()) button.disabled = true;
  shell.navTools.appendChild(nav.container);

  const historyControls = buildHistoryControls({
    onRevert: () => runExclusive(doRevert),
    onUndo: () => runExclusive(doUndo),
    onRedo: () => runExclusive(doRedo),
  });
  const zoomControls = buildZoomControls({
    stage: shell.stage,
    viewport: viewportController,
    getImage: () => session.workingImage,
  });
  shell.barStart.appendChild(historyControls.revertButton);
  shell.barCenter.append(historyControls.container, zoomControls.container);
  shell.setTab(initialActiveId);

  shell.exportButton.disabled = true;
  showStatus(shell.stage, 'Loading image…', session);

  // Initial focus lands on the dialog root (tabindex=-1), not the close
  // button. Focusing an interactive button paints a visible focus ring on
  // every open, which sighted users mistake for hover state.
  const focusTrap: FocusTrapHandle = installFocusTrap({
    host: shell.editor,
    initialFocus: shell.editor,
  });
  shell.announce('Image editor opened. Use Tab to navigate.');

  void initialiseSession(
    shell,
    options,
    session,
    dependencies,
    nav,
    initialActiveId,
    editorBus,
    viewportController,
  ).then(
    () => {
      shell.exportButton.disabled = false;
      for (const button of nav.buttons.values()) button.disabled = false;
      removeStatus(session);
      shell.showEntrance();
      glidePicture(shell.stage, viewportController, null);
      refreshHistoryControls();
      zoomControls.refresh();
      seedPluginsFromPreferences(session, preferences, applyPrefsPatch);
      const w = session.sourceImage?.width ?? 0;
      const h = session.sourceImage?.height ?? 0;
      shell.announce(`Image loaded. ${w} by ${h} pixels.`);
    },
    (error) => {
      const message = error instanceof Error ? error.message : 'Failed to load image';
      bus.emit('loaderror', { message, cause: error });
      showStatus(shell.stage, message, session);
      shell.announce(`Failed to load image. ${message}`);
    },
  );

  // Restore-from-history triggers store writes that re-emit `commit`;
  // the flag suppresses those so an undo doesn't double-record itself.
  const unsubscribeCommit = editorBus.on('commit', () => {
    if (restoringFromHistory) return;
    if (!session.history) return;
    session.history.commit(captureSnapshot(session));
    refreshHistoryControls();
  });

  const unsubscribeAnnounce = editorBus.on('announce', ({ message }) => {
    shell.announce(message);
  });

  const removeKeyboard = installKeyboardShortcuts({
    onUndo: () => runExclusive(doUndo),
    onRedo: () => runExclusive(doRedo),
    onEscape: () => requestClose(),
    onCheatsheet: () => toggleCheatsheet(),
  });

  function requestClose(): void {
    if (destroyed) return;
    const hasChanges = session.history?.canUndo() ?? false;
    if (hasChanges) {
      const confirmed = window.confirm('You have unsaved changes. Discard them and close?');
      if (!confirmed) return;
    }
    attemptClose();
  }

  function attemptClose(): boolean {
    const willClose = options.willClose;
    const consent = willClose ? willClose() : true;
    if (!consent) return false;
    cleanup();
    return true;
  }

  // Tab switches and undo/redo run one at a time. Leaving a tab can await a
  // slow bake (sticker images decode first); a second click in that window
  // would otherwise commit the same state and working image twice. A queued
  // task rechecks the active tab itself (`switchActive` returns early).
  let pendingTask: Promise<void> | undefined;
  function runExclusive(task: () => Promise<void>): void {
    const run = (): Promise<void> =>
      task().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Unknown error';
        shell.announce(`Couldn't apply the change. ${message}`);
      });
    // Run straight away when idle so a tab switch with nothing to bake still
    // completes in the click's own task.
    const next = pendingTask ? pendingTask.then(run) : run();
    pendingTask = next;
    void next.finally(() => {
      if (pendingTask === next) pendingTask = undefined;
    });
  }

  async function switchActive(id: UtilityId): Promise<void> {
    if (!session.sourceImage) return;
    if (session.active?.id === id) return;
    const slot = session.slots.get(id);
    if (!slot) return;

    // Fast path: when the leaving plugin has no committable state, the
    // bake-on-switch is a no-op and we can complete the switch in a
    // single task. Awaiting the async helper would yield a microtask
    // even on its early-return path, which lets the browser paint
    // before the new tab's `aria-selected` flips — visible as a brief
    // moment where the old tab is still bold.
    if (hasPendingEdits(session)) {
      await commitPending(session, dependencies.runUtilityChain, editorBus, viewportController);
    }

    const from = pictureOnPage(shell.stage, viewportController);
    session.active?.handle.destroy();
    session.active = undefined;
    setActiveUtilityButton(nav, id, shell.utilMain);
    shell.setTab(id);

    // Different plugins use different intrinsic image dimensions (e.g.
    // rotate uses the rotated bounding box), so a stale pan would point
    // at the wrong region on switch.
    viewportController.resetPan();

    const upstream = session.workingImage ?? session.sourceImage;
    const ctx = mountContext(session, id, upstream, editorBus, viewportController, dependencies);
    const handle = slot.plugin.mount(shell.stage, ctx, slot.store);
    session.active = { id, handle };
    shell.showEntrance();
    glidePicture(shell.stage, viewportController, from);
    zoomControls.refresh();

    if (session.history) {
      session.history.commit(captureSnapshot(session));
      refreshHistoryControls();
    }
  }

  function refreshHistoryControls(): void {
    historyControls.undoButton.disabled = !session.history?.canUndo();
    historyControls.redoButton.disabled = !session.history?.canRedo();
    historyControls.revertButton.disabled =
      session.committedChain.length === 0 && !hasPendingEdits(session);
  }

  async function doRevert(): Promise<void> {
    if (!session.history) return;
    revertSession(session, editorBus, viewportController);
    remountActive();
    session.history.commit(captureSnapshot(session));
    refreshHistoryControls();
    shell.announce('All changes reverted.');
  }

  function remountActive(): void {
    const id = session.active?.id;
    const slot = id && session.slots.get(id);
    if (!id || !slot || !session.workingImage) return;
    const from = pictureOnPage(shell.stage, viewportController);
    session.active?.handle.destroy();
    const ctx = mountContext(
      session,
      id,
      session.workingImage,
      editorBus,
      viewportController,
      dependencies,
    );
    session.active = { id, handle: slot.plugin.mount(shell.stage, ctx, slot.store) };
    glidePicture(shell.stage, viewportController, from);
    zoomControls.refresh();
  }

  async function doUndo(): Promise<void> {
    if (!session.history) return;
    const result = session.history.undo(captureSnapshot(session));
    if (!result) return;
    await applyHistoryResult(result);
  }

  async function doRedo(): Promise<void> {
    if (!session.history) return;
    const result = session.history.redo(captureSnapshot(session));
    if (!result) return;
    await applyHistoryResult(result);
  }

  async function applyHistoryResult(result: UndoResult): Promise<void> {
    const before = captureSnapshot(session);
    restoringFromHistory = true;
    try {
      // Rehydrate the chain first — it determines the working image dims
      // before plugins re-subscribe to fresh state on the new base.
      const restoredChain = result.snapshot.get(CHAIN_SNAPSHOT_KEY) as ChainEntry[] | undefined;
      if (restoredChain !== undefined) {
        session.committedChain = restoredChain.map((entry) => ({ ...entry }));
        if (session.sourceImage) {
          session.workingImage = await runEntries(
            session,
            dependencies.runUtilityChain,
            session.committedChain,
            session.sourceImage,
          );
        }
      }
      for (const [utility, value] of result.snapshot) {
        if (utility === CHAIN_SNAPSHOT_KEY) continue;
        const slot = session.slots.get(utility);
        if (!slot) continue;
        slot.store.update(() => value as object);
      }
    } finally {
      restoringFromHistory = false;
    }
    refreshHistoryControls();
    remountActive();

    const activeId = session.active?.id;
    if (activeId && [...result.changed].some((id) => tabFor(id) === activeId)) return;
    // Skip slots that only had their image size refitted; nothing was edited there.
    const changed = new Set(
      [...result.changed]
        .filter((id) => hadEdits(id, before) || hadEdits(id, result.snapshot))
        .map(tabFor),
    );
    const target = findFirstChangedPlugin(changed);
    if (target && target !== activeId) await switchActive(target);
  }

  function findFirstChangedPlugin(changed: ReadonlySet<UtilityId>): UtilityId | undefined {
    for (const entry of NAV_ORDER) {
      if (changed.has(entry.id)) return entry.id;
    }
    return undefined;
  }

  function toggleOutputPopover(): void {
    if (outputPopover) {
      outputPopover.close();
      return;
    }
    outputPopover = openOutputPopover({
      host: shell.editor,
      anchor: shell.outputSettingsButton,
      store: outputStore,
      canSave: () => !exporting && !shell.exportButton.disabled,
      onSaveAndClose: () => {
        outputPopover?.close();
        void handleExport();
      },
      onClose: () => {
        outputPopover = null;
      },
    });
  }

  function toggleCheatsheet(): void {
    if (cheatsheet) {
      cheatsheet.close();
      return;
    }
    cheatsheet = openCheatsheet({
      host: shell.editor,
      onClose: () => {
        cheatsheet = null;
      },
    });
  }

  function togglePreferencesModal(): void {
    if (preferencesModal) {
      preferencesModal.close();
      return;
    }
    preferencesModal = openPreferencesModal({
      host: shell.editor,
      initial: preferences,
      onChange: (next) => {
        preferences = next;
        outputStore.set({
          mimeChoice: next.outputMimeChoice,
          quality: next.outputQuality,
          stripMetadata: next.outputStripMetadata,
        });
        schedulePrefsSave();
      },
      onClose: () => {
        preferencesModal = null;
      },
    });
  }

  async function handleExport(): Promise<void> {
    if (exporting) return;
    if (!session.sourceImage || session.slots.size === 0) return;
    exporting = true;
    try {
      const pending = await bakePending(session, dependencies.runUtilityChain);
      if (!pending) return;
      const encodeOptions: EncodeOptions = {
        output: outputStore.get(),
        ...(session.sourceName ? { sourceName: session.sourceName } : {}),
        ...(session.sourceFile ? { sourceBlob: session.sourceFile } : {}),
        hideSourceName: pending.chain.some((entry) => entry.id === 'redact'),
      };
      const file = await dependencies.encodeSourceImage(pending.image, encodeOptions);
      bus.emit('process', { dest: file });
      // Announce before cleanup so the live region is still in the DOM
      // when screen readers read it.
      shell.announce('Image saved.');
      // After Save, close unconditionally — willClose vetoes the close
      // button / Escape key, not Save (contract §8.2).
      cleanup();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to export image';
      bus.emit('loaderror', { message, cause: error });
      shell.announce(`Save failed. ${message}`);
    } finally {
      exporting = false;
    }
  }

  const removeStageGestures = attachStageGestures(shell.stage, viewportController);

  let destroyed = false;
  function cleanup(): void {
    if (destroyed) return;
    destroyed = true;
    outputPopover?.close();
    outputPopover = null;
    preferencesModal?.close();
    preferencesModal = null;
    cheatsheet?.close();
    cheatsheet = null;
    if (prefsSaveTimer !== undefined) {
      clearTimeout(prefsSaveTimer);
      prefsSaveTimer = undefined;
      savePreferences(siteScope, preferences);
    }
    session.active?.handle.destroy();
    unsubscribeCommit();
    unsubscribeAnnounce();
    removeKeyboard();
    removeStageGestures();
    zoomControls.destroy();
    viewportController.clear();
    // Release the focus trap before tearing down the shell so the
    // trigger element (Ghost's Edit button) is still focusable when
    // the trap restores focus.
    focusTrap.release();
    shell.destroy();
    host.remove();
    // Emitted once the editor is fully gone: hosts that track an open state
    // (Ghost's React admin) reset it here, and it is the only signal they get
    // when the editor closes itself after Save (contract doc, Teardown).
    bus.emit('destroy', {});
    bus.clear();
    editorBus.clear();
  }

  return {
    on<K extends EditorEventName>(
      event: K,
      listener: (payload: EditorEventPayloads[K]) => void,
    ): void {
      bus.on(event, listener);
    },
    off<K extends EditorEventName>(
      event: K,
      listener: (payload: EditorEventPayloads[K]) => void,
    ): void {
      bus.off(event, listener);
    },
    destroy: cleanup,
  };
}

async function initialiseSession(
  shell: ReturnType<typeof mountShell>,
  options: EditorOptions,
  session: SessionState,
  dependencies: EditorDependencies,
  nav: UtilityNavElements,
  initialActiveId: UtilityId,
  editorBus: EventBus<EditorEvents>,
  viewportController: ViewportController,
): Promise<void> {
  const file = await dependencies.sourceToFile(options.src);
  const loaded = await dependencies.loadImage(file);

  const sourceImage: SourceImage = {
    bitmap: loaded.element,
    width: loaded.width,
    height: loaded.height,
    mimeType: file.type || 'image/png',
  };

  const presets = options.cropSelectPresetOptions ?? DEFAULT_CROP_PRESETS;
  const filter = options.cropSelectPresetFilter;

  const cropPlugin = dependencies.createCropPlugin({
    presets,
    presetFilter: filter,
    panelHost: shell.utilMain,
    toolbarHost: shell.utilToolbar,
  });
  const rotatePlugin = dependencies.createRotatePlugin();
  const flipPlugin = dependencies.createFlipPlugin();
  const finetunePlugin = dependencies.createFinetunePlugin({ panelHost: shell.utilMain });
  const filterPlugin = dependencies.createFilterPlugin({ panelHost: shell.utilMain });

  const annotatePlugin = dependencies.createAnnotatePlugin({ panelHost: shell.utilMain });
  const stickerPlugin = dependencies.createStickerPlugin({
    panelHost: shell.utilMain,
    siteScope: getSiteScope(options.src),
  });
  const redactPlugin = dependencies.createRedactPlugin({ panelHost: shell.utilMain });
  const resizePlugin = dependencies.createResizePlugin({ panelHost: shell.utilMain });
  const framePlugin = dependencies.createFramePlugin({
    panelHost: shell.utilMain,
    labels: resolveFrameLabels(options),
  });

  const initCtx = { source: sourceImage, bus: editorBus, viewport: viewportController };

  registerSlot(session, cropPlugin, initCtx);
  registerSlot(session, rotatePlugin, initCtx);
  registerSlot(session, flipPlugin, initCtx);
  registerSlot(session, finetunePlugin, initCtx);
  // Filter shares the finetune slot's store: clicking a preset writes
  // finetune state; dragging a finetune slider deactivates the strip's
  // active indicator (the state no longer matches any preset).
  const finetuneSlotForFilter = session.slots.get('finetune');
  if (finetuneSlotForFilter) {
    session.slots.set('filter', {
      id: 'filter',
      plugin: filterPlugin as UtilityPlugin<object>,
      store: finetuneSlotForFilter.store,
    });
  }
  registerSlot(session, annotatePlugin, initCtx);
  // Stickers are annotate shapes: the Sticker tab edits the annotate slot's
  // store and bakes with the annotate bake, so either tab can commit them.
  const annotateSlotForSticker = session.slots.get('annotate');
  if (annotateSlotForSticker) {
    session.slots.set('sticker', {
      id: 'sticker',
      // Slots are stored type-erased; same cast as the filter slot above.
      plugin: stickerPlugin as UtilityPlugin<object>,
      store: annotateSlotForSticker.store,
    });
  }
  registerSlot(session, redactPlugin, initCtx);
  registerSlot(session, resizePlugin, initCtx);
  registerSlot(session, framePlugin, initCtx);

  session.sourceImage = sourceImage;
  session.sourceName = file.name;
  session.sourceFile = file;
  session.workingImage = sourceImage;
  session.committedChain = [];
  session.history = new History(captureSnapshot(session));

  const initialSlot = session.slots.get(initialActiveId);
  if (!initialSlot) return;
  const ctx = mountContext(
    session,
    initialActiveId,
    sourceImage,
    editorBus,
    viewportController,
    dependencies,
  );
  const handle = initialSlot.plugin.mount(shell.stage, ctx, initialSlot.store);
  session.active = { id: initialActiveId, handle };
  setActiveUtilityButton(nav, initialActiveId, shell.utilMain);
}

function registerSlot<TState extends object>(
  session: SessionState,
  plugin: UtilityPlugin<TState>,
  ctx: {
    source: SourceImage;
    bus: EventBus<EditorEvents>;
    viewport: ViewportController;
  },
): void {
  const initial = plugin.init(ctx);
  const store = createStore<TState>(initial);
  session.slots.set(plugin.id, { id: plugin.id, plugin, store } as PluginSlot<object>);
}

/** Context for mounting tab `id`. Crop also gets the flip and rotate stores and a flip preview. */
function mountContext(
  session: SessionState,
  id: UtilityId,
  source: SourceImage,
  editorBus: EventBus<EditorEvents>,
  viewportController: ViewportController,
  dependencies: EditorDependencies,
): UtilityContext {
  const ctx = { source, bus: editorBus, viewport: viewportController };
  const flip = session.slots.get('flip');
  const rotate = session.slots.get('rotate');
  if (id !== 'crop' || !session.sourceImage || !flip || !rotate) return ctx;
  const previewCommit = createFlipPreview(
    session.committedChain,
    session.sourceImage,
    (entries, image) => runEntries(session, dependencies.runUtilityChain, entries, image),
    canvasMeasureLine(),
  );
  return {
    ...ctx,
    previewCommit,
    geometry: {
      // Slots are stored type-erased; each id only ever holds its own state.
      flip: flip.store as Store<FlipState>,
      rotate: rotate.store as Store<RotateState>,
    },
  };
}

function hadEdits(id: UtilityId, snapshot: SessionSnapshot): boolean {
  const state = snapshot.get(id);
  return id !== CHAIN_SNAPSHOT_KEY && typeof state === 'object' && state !== null
    ? !pluginStateIsNoOp(id, state)
    : false;
}

function readInitialUtility(options: EditorOptions): UtilityId {
  const raw = options.util;
  if (typeof raw !== 'string') return 'crop';
  for (const entry of NAV_ORDER) {
    if (entry.id === raw) return entry.id;
  }
  // Includes 'rotate' and 'flip', which live on the Crop screen.
  return 'crop';
}

function showStatus(stageHost: HTMLElement, message: string, session: SessionState): void {
  removeStatus(session);
  const status = document.createElement('div');
  status.className = 'iris-stage-status';
  status.setAttribute('role', 'status');
  status.textContent = message;
  stageHost.appendChild(status);
  session.statusElement = status;
}

function removeStatus(session: SessionState): void {
  session.statusElement?.remove();
  session.statusElement = undefined;
}

function readExportLabel(options: EditorOptions): string {
  const fromLocale = options.locale?.labelButtonExport;
  return typeof fromLocale === 'string' && fromLocale.length > 0 ? fromLocale : 'Save and close';
}

function seedPluginsFromPreferences(
  session: SessionState,
  preferences: IrisPreferences,
  applyPrefsPatch: (patch: Partial<IrisPreferences>) => void,
): void {
  if (preferences.rememberAnnotationStyle) {
    const slot = session.slots.get('annotate');
    if (slot) {
      const annotateStore = slot.store as Store<AnnotateState>;
      annotateStore.update((current) => ({
        ...current,
        currentStyle: {
          ...current.currentStyle,
          color: preferences.lastAnnotationColor,
          strokeWidth: preferences.lastAnnotationStrokeWidth,
        },
      }));
      annotateStore.subscribe((state) => {
        applyPrefsPatch({
          lastAnnotationColor: state.currentStyle.color,
          lastAnnotationStrokeWidth: state.currentStyle.strokeWidth,
        });
      });
    }
  }

  if (preferences.rememberFilter && preferences.lastFilterPresetId !== null) {
    // Filter shares the finetune slot's store. Setting finetune state
    // makes the filter strip pick up the active preset via
    // `findActivePreset` on its next paint.
    const finetuneSlot = session.slots.get('finetune');
    const preset = FILTER_PRESETS.find((p) => p.id === preferences.lastFilterPresetId);
    if (finetuneSlot && preset) {
      const finetuneStore = finetuneSlot.store as Store<FinetuneState>;
      finetuneStore.update(() => preset.state);
    }
  }
  if (preferences.rememberFilter) {
    const finetuneSlot = session.slots.get('finetune');
    if (finetuneSlot) {
      const finetuneStore = finetuneSlot.store as Store<FinetuneState>;
      finetuneStore.subscribe((state) => {
        const active = findActivePreset(state);
        applyPrefsPatch({ lastFilterPresetId: active?.id ?? null });
      });
    }
  }

  if (preferences.rememberFrame) {
    const slot = session.slots.get('frame');
    if (slot) {
      const frameStore = slot.store as Store<FrameState>;
      if (preferences.lastFramePresetId) {
        frameStore.update(() => ({
          presetId: preferences.lastFramePresetId as FrameState['presetId'],
          color: preferences.lastFrameColor,
        }));
      }
      frameStore.subscribe((state) => {
        applyPrefsPatch({
          lastFramePresetId: state.presetId,
          lastFrameColor: state.color,
        });
      });
    }
  }
}

function resolveFrameLabels(
  options: EditorOptions,
): Partial<Record<FramePresetId, string>> | undefined {
  const frameOptions = options.frameOptions;
  if (!Array.isArray(frameOptions)) return undefined;
  const locale = (options.locale ?? {}) as Record<string, string>;
  const labels: Partial<Record<FramePresetId, string>> = {};
  for (const entry of frameOptions as ReadonlyArray<FrameOption>) {
    if (!Array.isArray(entry)) continue;
    const [styleId, labelFn] = entry;
    const presetId: FramePresetId = styleId === undefined ? 'none' : styleId;
    try {
      const label = labelFn(locale);
      if (typeof label === 'string' && label.length > 0) {
        labels[presetId] = label;
      }
    } catch {
      // Locale callback threw: skip and fall back to the default.
    }
  }
  return Object.keys(labels).length === 0 ? undefined : labels;
}
