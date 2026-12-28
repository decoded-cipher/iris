/** One open editor: loads the picture, moves between tools, saves and closes. */

import {
  type EditorEvents,
  EventBus,
  MAX_PICTURE_PIXELS,
  MAX_PICTURE_SIDE,
  type SourceImage,
  type UtilityContext,
  type UtilityHandle,
  ViewportController,
} from 'iris-editor-core';
import {
  attachStageGestures,
  buildBackdrop,
  buildUtilityNav,
  type CheatsheetHandle,
  glidePicture,
  installFocusTrap,
  mountShell,
  openCheatsheet,
  openSettings,
  pictureOnPage,
  type SettingsHandle,
  setActiveUtilityButton,
} from 'iris-editor-ui';
import { createCropPicture } from './crop-picture.js';
import { createPlugins, defaultDependencies, type EditorDependencies } from './dependencies.js';
import { installKeyboardShortcuts } from './keyboard.js';
import { laterEdits } from './later-edits.js';
import { createPictures, type Pictures, type Stage } from './pictures.js';
import { createPreferences } from './preferences.js';
import { readScreens, type ScreenId, screenFor } from './screens.js';
import {
  createSession,
  currentPlacements,
  followPicture,
  resetSession,
  restoreSnapshot,
  type Session,
  takeSnapshot,
  tidyTool,
} from './session.js';
import { createTaskQueue } from './task-queue.js';
import { createTools, hasEdits, type Tool } from './tools.js';
import { buildHistoryControls, buildZoomControls } from './top-bar.js';
import type { EditorEventPayloads, EditorInstance, EditorOptions } from './types.js';

interface Opened extends Session {
  readonly pictures: Pictures;
  readonly cropPicture: () => SourceImage;
}

export function openEditor(
  options: EditorOptions,
  dependencies: EditorDependencies = defaultDependencies,
): EditorInstance {
  const bus = new EventBus<EditorEventPayloads>();
  const toolBus = new EventBus<EditorEvents>();
  const viewport = new ViewportController();
  const storageScope = options.storageScope ?? window.location.origin;
  const preferences = createPreferences(storageScope);

  let session: Opened | undefined;
  let active: { readonly id: ScreenId; readonly handle: UtilityHandle } | undefined;
  let saving = false;
  let destroyed = false;
  let closingTool = false;
  let settings: SettingsHandle | undefined;
  let cheatsheet: CheatsheetHandle | undefined;

  const host = document.createElement('div');
  const isEmbedded = Boolean(options.container);
  (options.container ?? document.body).appendChild(host);
  const shell = mountShell({
    host,
    isEmbedded,
    exportLabel: options.saveLabel || 'Done',
    onExportClick: startSaving,
    onCloseClick: () => requestClose('button'),
    onSettingsClick: toggleSettings,
  });

  shell.editor.dataset.theme = options.theme === 'light' ? 'light' : 'dark';
  showBackground();

  const queue = createTaskQueue((error) => {
    if (!destroyed) shell.warn(`That didn’t work. ${messageOf(error)}`);
  });
  /** Do it once everything asked for before is done, unless the editor closes first. */
  const run = (task: () => Promise<void>): void =>
    queue(async () => {
      if (!destroyed) await task();
    });

  const screens = readScreens(options);
  const firstScreen = screenFor(options.tool, screens);
  const nav = buildUtilityNav(
    screens,
    firstScreen,
    (id) => run(async () => switchTo(screenFor(id, screens))),
    { panelId: shell.utilMain.id },
  );
  for (const button of nav.buttons.values()) button.disabled = true;
  shell.navTools.appendChild(nav.container);
  const historyControls = buildHistoryControls({
    onRevert: () => run(revert),
    onUndo: () => run(() => stepHistory('undo')),
    onRedo: () => run(() => stepHistory('redo')),
  });
  const zoomControls = buildZoomControls({
    stage: shell.stage,
    viewport,
    getImage: shownSize,
  });
  shell.barStart.appendChild(historyControls.revertButton);
  shell.barCenter.append(historyControls.container, zoomControls.container);
  shell.setTab(firstScreen);
  shell.exportButton.disabled = true;
  const status = document.createElement('div');
  status.className = 'iris-stage-status';
  status.setAttribute('role', 'status');
  status.textContent = 'Loading image…';
  shell.stage.appendChild(status);

  // Focus goes to the dialog itself: on a button it would look like a hover.
  const focusTrap = isEmbedded
    ? undefined
    : installFocusTrap({ host: shell.editor, initialFocus: shell.editor });
  if (!isEmbedded) shell.announce('Image editor opened. Use Tab to navigate.');

  const unsubscribers = [
    // Closing a tool can finish an open text box; `closeTool` records that itself.
    toolBus.on('commit', ({ merge }) => {
      if (!closingTool) record(merge);
    }),
    toolBus.on('announce', ({ message }) => shell.announce(message)),
    installKeyboardShortcuts({
      editor: shell.editor,
      onUndo: () => run(() => stepHistory('undo')),
      onRedo: () => run(() => stepHistory('redo')),
      onEscape: isEmbedded ? undefined : () => requestClose('escape'),
      onCheatsheet: toggleCheatsheet,
    }),
    attachStageGestures(shell.stage, viewport),
  ];

  void load().catch((error: unknown) => {
    if (destroyed) return;
    const message = messageOf(error);
    bus.emit('loaderror', { message, cause: error });
    status.textContent = message;
    shell.announce(`The picture couldn’t be opened. ${message}`);
  });

  async function load(): Promise<void> {
    const file = await dependencies.sourceToFile(options.src);
    const { element, width, height } = await dependencies.loadImage(file);
    if (destroyed) return;
    if (Math.max(width, height) > MAX_PICTURE_SIDE || width * height > MAX_PICTURE_PIXELS) {
      throw new Error(`It is too large to edit here (${width} × ${height} pixels).`);
    }
    const source = { bitmap: element, width, height, mimeType: file.type || 'image/png' };
    shell.modal.prepend(buildBackdrop(element, width, height));
    const plugins = createPlugins(
      dependencies,
      { ...options, storageScope },
      {
        panel: shell.utilMain,
        toolbar: shell.utilToolbar,
      },
    );
    const tools = createTools(plugins, { source, bus: toolBus, viewport });
    preferences.rememberDrawingStyle(tools.annotate.store);
    const opened = createSession(source, file, tools);
    session = Object.assign(opened, {
      pictures: createPictures(source, tools),
      cropPicture: createCropPicture(opened),
    });
    await openTool(firstScreen);
    if (destroyed) return;
    status.remove();
    shell.exportButton.disabled = false;
    for (const button of nav.buttons.values()) button.disabled = false;
    shell.announce(`Image loaded. ${width} by ${height} pixels.`);
  }

  async function switchTo(id: ScreenId): Promise<void> {
    if (active?.id !== id) await openTool(id);
  }

  /**
   * Show a tool, or show the open one again after its state changed. `restored`:
   * the state just came out of the history, so closing the old tool must not edit it.
   */
  async function openTool(id: ScreenId, restored = false): Promise<void> {
    if (!session) return;
    // The open tool still works while the picture bakes, so take what is current at the end.
    let picture = pictureFor(session, id);
    while (picture instanceof Promise) {
      await picture;
      if (destroyed) return;
      picture = pictureFor(session, id);
    }
    const isNew = active?.id !== id;
    const from = active ? pictureOnPage(shell.stage, viewport) : null;
    closeTool(restored);
    setActiveUtilityButton(nav, id, shell.utilMain);
    shell.setTab(id);
    // The next picture can have another shape, so the old position means nothing.
    if (isNew) viewport.resetPan();
    const tool = session.tools[id] as Tool<object>;
    const handle = tool.plugin.mount(shell.stage, contextFor(session, id, picture), tool.store);
    active = { id, handle };
    if (isNew) shell.showEntrance();
    glidePicture(shell.stage, viewport, from);
    refreshControls();
  }

  function closeTool(restored: boolean): void {
    if (!active || !session) return;
    closingTool = true;
    active.handle.destroy();
    closingTool = false;
    if (!restored) {
      tidyTool(session.tools, active.id);
      record();
    }
    active = undefined;
  }

  function pictureFor(of: Opened, id: ScreenId | 'saved'): SourceImage | Promise<SourceImage> {
    followPicture(of);
    return id === 'crop' ? of.cropPicture() : of.pictures.at(id satisfies Stage);
  }

  function contextFor(of: Opened, id: ScreenId, source: SourceImage): UtilityContext {
    const { fill, filter, finetune, flip, rotate } = of.tools;
    const later = laterEdits(of, id);
    return {
      source,
      bus: toolBus,
      viewport,
      ...(later ? { later } : {}),
      ...(id === 'crop'
        ? { geometry: { flip: flip.store, rotate: rotate.store, fill: fill.store } }
        : {}),
      ...(id === 'filter' ? { tones: { before: [], after: [finetune.store.get()] } } : {}),
      ...(id === 'finetune' ? { tones: { before: [filter.store.get()], after: [] } } : {}),
    };
  }

  /** Add an undo step if anything changed. */
  function record(merge?: string): void {
    if (!session) return;
    followPicture(session);
    session.history.commit(takeSnapshot(session), { tool: active?.id, merge });
    refreshControls();
  }

  async function stepHistory(direction: 'undo' | 'redo'): Promise<void> {
    if (!session) return;
    record();
    const step = session.history[direction](takeSnapshot(session));
    if (!step) return;
    restoreSnapshot(session, step.snapshot);
    await openTool(step.tool ? screenFor(step.tool, screens) : (active?.id ?? firstScreen), true);
  }

  async function revert(): Promise<void> {
    if (!session || !active) return;
    resetSession(session, { source: session.source, bus: toolBus, viewport });
    record();
    await openTool(active.id);
    shell.announce('All changes reverted.');
  }

  function refreshControls(): void {
    if (!session) return;
    historyControls.undoButton.disabled = !session.history.canUndo();
    historyControls.redoButton.disabled = !session.history.canRedo();
    historyControls.revertButton.disabled = !hasEdits(session.tools);
    zoomControls.refresh();
  }

  function shownSize(): { width: number; height: number } | undefined {
    if (!session) return undefined;
    const { picture, framed } = currentPlacements(session.source, session.tools);
    return active?.id === 'crop' ? picture.size : framed.size;
  }

  function startSaving(): void {
    if (saving || !session) return;
    saving = true;
    settings?.close();
    shell.setSaving(true);
    run(save);
  }

  async function save(): Promise<void> {
    if (!session) return;
    try {
      // Let "Saving…" show before the heavy work starts.
      await new Promise((resolve) => setTimeout(resolve, 20));
      const picture = await pictureFor(session, 'saved');
      const file = await dependencies.encodeSourceImage(picture, {
        output: preferences.output.get(),
        sourceName: session.file.name,
        sourceBlob: session.file,
        hideSourceName: session.tools.redact.store.get().regions.length > 0,
      });
      if (destroyed) return;
      bus.emit('process', { dest: file });
      // Before closing, while the live region still exists.
      shell.announce('Image saved.');
      // `willClose` can refuse Close and Escape, not Save.
      if (!isEmbedded) close();
    } catch (error) {
      if (destroyed) return;
      const message = messageOf(error);
      bus.emit('loaderror', { message, cause: error });
      shell.warn(`The picture wasn’t saved. ${message}`);
    } finally {
      saving = false;
      if (!destroyed) shell.setSaving(false);
    }
  }

  function requestClose(by: 'button' | 'escape'): void {
    if (destroyed) return;
    const isAllowed = (): boolean => options.willClose?.() ?? true;
    const isConfirmed = (): boolean => {
      if (saving) return window.confirm('The picture is still being saved. Close without saving?');
      if (!session || !hasEdits(session.tools)) return true;
      return window.confirm('Close without saving your changes?');
    };
    // A page may refuse Escape without a word, so ask it first. After a click on
    // Close it may tidy up on its side, so ask the user first.
    const agreed = by === 'escape' ? isAllowed() && isConfirmed() : isConfirmed() && isAllowed();
    if (agreed) close();
  }

  function showBackground(): boolean {
    const isGlass = preferences.get().glassBackground ?? options.background !== 'solid';
    shell.editor.dataset.background = isGlass ? 'glass' : 'solid';
    return isGlass;
  }

  function toggleSettings(): void {
    if (settings) {
      settings.close();
      return;
    }
    settings = openSettings({
      host: shell.editor,
      anchor: shell.settingsButton,
      output: preferences.output,
      rememberDrawingStyle: preferences.get().rememberAnnotationStyle,
      onRememberDrawingStyle: (remember) =>
        preferences.update({ rememberAnnotationStyle: remember }),
      glassBackground: shell.editor.dataset.background === 'glass',
      onGlassBackground: (glassBackground) => {
        preferences.update({ glassBackground });
        return showBackground();
      },
      onClose: () => {
        settings = undefined;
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
        cheatsheet = undefined;
      },
    });
  }

  function close(): void {
    if (destroyed) return;
    destroyed = true;
    closingTool = true;
    settings?.close();
    cheatsheet?.close();
    preferences.flush();
    active?.handle.destroy();
    for (const unsubscribe of unsubscribers) unsubscribe();
    zoomControls.destroy();
    viewport.clear();
    session?.pictures.clear();
    // While the button that opened the editor can still take focus back.
    focusTrap?.release();
    shell.destroy();
    host.remove();
    // The only signal a host gets when the editor closes itself after Save.
    bus.emit('destroy', {});
    bus.clear();
    toolBus.clear();
  }

  return {
    element: shell.editor,
    on: (event, listener) => {
      bus.on(event, listener);
    },
    off: (event, listener) => bus.off(event, listener),
    destroy: close,
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
