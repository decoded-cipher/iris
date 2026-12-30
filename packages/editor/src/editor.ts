/** One open editor: loads pictures into its workspace, saves and closes. */

import { EventBus, ViewportController } from 'iris-editor-core';
import {
  attachStageGestures,
  EDITOR_TEXT,
  ERROR_TEXT,
  explain,
  fillIn,
  installFocusTrap,
  mountShell,
  pauseKeys,
} from 'iris-editor-ui';
import { createAsk } from './ask.js';
import { createCloseRequest } from './close-request.js';
import { readCustomTools } from './custom-tools.js';
import { createPlugins, defaultDependencies, type EditorDependencies } from './dependencies.js';
import { acceptPictures } from './incoming.js';
import { installKeyboardShortcuts } from './keyboard.js';
import { applyTheme, readKit } from './look.js';
import type { OpenedPicture } from './open-picture.js';
import { createPictureLoader } from './picture-loader.js';
import { createPopUps } from './pop-ups.js';
import { createPreferences } from './preferences.js';
import { createTaskQueue } from './task-queue.js';
import { buildToolNav } from './tool-nav.js';
import { buildHistoryControls, buildZoomControls } from './top-bar.js';
import type {
  EditorEventPayloads,
  EditorInstance,
  EditorOptions,
  LoadOptions,
  PictureSource,
} from './types.js';
import { createWorkspace } from './workspace.js';

export function openEditor(
  options: EditorOptions,
  dependencies: EditorDependencies = defaultDependencies,
): EditorInstance {
  // First, as these throw for a mistake.
  const customTools = readCustomTools(options);
  const kit = readKit(options);
  const words = kit.text(EDITOR_TEXT);
  const errors = kit.text(ERROR_TEXT);
  const bus = new EventBus<EditorEventPayloads>();
  const maxFit = kit.choices.upscale ? undefined : 1;
  const viewport = new ViewportController(undefined, maxFit);
  const storageScope = options.storageScope ?? window.location.origin;
  const preferences = createPreferences(storageScope, options.storage);

  let saving = false;
  let destroyed = false;
  /** The picture being opened because the user dropped or pasted it. */
  let brought: File | undefined;

  const host = document.createElement('div');
  const isEmbedded = Boolean(options.container);
  (options.container ?? document.body).appendChild(host);
  const shell = mountShell({
    host,
    kit,
    isEmbedded,
    onExportClick: startSaving,
    onCloseClick: () => requestClose('button'),
    onSettingsClick: () => popUps.toggleSettings(),
  });

  const popUps = createPopUps({ kit, shell, preferences, output: options.output });

  const queue = createTaskQueue();
  /** Do it once everything asked for before is done, unless the editor closes first. */
  const run = (task: () => Promise<void>): Promise<void> => queue(unlessClosed(task));
  const unlessClosed = (task: () => Promise<void>) => async (): Promise<void> => {
    if (!destroyed) await task();
  };
  /** The same for a press of the user, who is told when it fails. */
  const act = (task: () => Promise<void>): void => {
    run(task).catch((error: unknown) => {
      if (!destroyed) shell.warn(fillIn(errors.notDone, { problem: explain(error, kit) }));
    });
  };

  const plugins = createPlugins(
    dependencies,
    { ...options, kit, storageScope },
    { panel: shell.utilMain, toolbar: shell.utilToolbar },
    {
      tools: customTools,
      onError({ label }, error) {
        if (!destroyed) {
          shell.warn(fillIn(errors.ownTool, { name: label, problem: explain(error, kit) }));
        }
        // For whoever made it: the console shows where it happened.
        reportError(error);
      },
    },
  );
  const nav = buildToolNav(
    shell,
    plugins,
    { ...options, kit },
    {
      pick: (id) => act(() => workspace.switchTo(id)),
      error(error) {
        if (!destroyed) shell.warn(explain(error, kit));
      },
    },
  );
  const undo = (): void => act(() => workspace.stepHistory('undo'));
  const redo = (): void => act(() => workspace.stepHistory('redo'));
  const historyControls = buildHistoryControls(kit, {
    onRevert: () => act(() => workspace.revert()),
    onUndo: undo,
    onRedo: redo,
  });
  const zoomControls = buildZoomControls(kit, {
    stage: shell.stage,
    viewport,
    getImage: () => workspace.shownSize(),
  });
  shell.barStart.appendChild(historyControls.revertButton);
  shell.barCenter.append(historyControls.container, zoomControls.container);
  const status = document.createElement('div');
  status.className = 'iris-stage-status';
  status.setAttribute('role', 'status');

  const workspace = createWorkspace({
    kit,
    shell,
    viewport,
    preferences,
    output: options.output,
    plugins,
    screens: nav.screens,
    encode: dependencies.encodeSourceImage,
    prepareSaving: dependencies.prepareSaving,
    firstScreen: nav.first,
    screenOf: nav.screenOf,
    onScreen: nav.show,
    onRefresh() {
      const { hasEdits, canUndo, canRedo } = workspace.state;
      historyControls.undoButton.disabled = !canUndo;
      historyControls.redoButton.disabled = !canRedo;
      historyControls.revertButton.disabled = !hasEdits;
      zoomControls.refresh();
    },
    onChange: (change) => bus.emit('change', change),
  });

  // Focus goes to the dialog itself: on a button it would look like a hover.
  const focusTrap = isEmbedded
    ? undefined
    : installFocusTrap({ host: shell.editor, initialFocus: shell.editor });
  if (!isEmbedded) shell.announce(words.opened);

  const ask = createAsk({
    confirm: options.confirm,
    makeWay() {
      const resumeKeys = pauseKeys(shell.editor);
      // It hides the rest of the page from screen readers.
      const isModal = shell.editor.getAttribute('aria-modal') === 'true';
      shell.editor.removeAttribute('aria-modal');
      return () => {
        resumeKeys();
        if (isModal) shell.editor.setAttribute('aria-modal', 'true');
      };
    },
  });
  const requestClose = createCloseRequest({
    ask,
    willClose: options.willClose,
    question() {
      if (saving) return words.askToCloseWhileSaving;
      return workspace.hasNewEdits ? words.askToClose : undefined;
    },
    isClosed: () => destroyed,
    close,
  });

  const unsubscribers = [
    applyTheme(shell.editor, options.theme),
    installKeyboardShortcuts({
      editor: shell.editor,
      onUndo: undo,
      onRedo: redo,
      onEscape: isEmbedded ? undefined : () => requestClose('escape'),
      onCheatsheet: () => popUps.toggleCheatsheet(),
    }),
    attachStageGestures(shell.stage, viewport),
    acceptPictures({
      editor: shell.editor,
      drop: options.drop,
      paste: options.paste,
      onPicture: takePicture,
    }),
  ];

  const loader = createPictureLoader({
    dependencies,
    fetch: options.fetch,
    hasOwnFonts: Array.isArray(options.fonts),
    customTools: plugins.custom,
    queue,
    prepare: () => nav.screens.get(nav.first),
    show: showPicture,
    onError: reportLoadError,
  });
  void load(options.src, options);

  function load(src: PictureSource, { edits }: LoadOptions = {}): Promise<void> {
    if (destroyed) return refused();
    if (!workspace.isOpen) showStatus(words.loading);
    return loader.load(src, edits);
  }

  function takePicture(file: File, at?: { clientX: number; clientY: number }): void {
    if (saving) return;
    if (workspace.takePicture) {
      act(async () => workspace.takePicture?.(file, at));
      return;
    }
    ask.about(workspace.hasNewEdits ? words.askToReplace : undefined, () => {
      brought = file;
      const forget = (): void => {
        if (brought === file) brought = undefined;
      };
      // The user is told when it can't be opened.
      load(file).then(forget, forget);
    });
  }

  async function showPicture(picture: OpenedPicture, src: PictureSource): Promise<void> {
    const { width, height } = picture.source;
    await workspace.open(picture);
    if (destroyed) throw closedError();
    status.remove();
    setReady(true);
    shell.announce(fillIn(words.loaded, { width, height }));
    bus.emit('load', { width, height, ...(src === brought && { file: brought }) });
  }

  function reportLoadError(error: unknown): void {
    const message = explain(error, kit);
    const text = fillIn(errors.notOpened, { problem: message });
    if (workspace.isOpen) {
      shell.warn(text);
    } else {
      showStatus(message);
      shell.announce(text);
    }
    // Last, as the page may load another picture or close the editor.
    bus.emit('loaderror', { message, cause: error });
  }

  /** In place of a picture. */
  function showStatus(text: string): void {
    status.textContent = text;
    shell.stage.appendChild(status);
    setReady(false);
  }

  function setReady(isReady: boolean): void {
    shell.exportButton.disabled = !isReady;
    nav.setReady(isReady);
  }

  /** After the picture being loaded now. At once if there is none, to stay ahead of a later one. */
  async function afterLoad<T>(task: () => Promise<T>): Promise<T> {
    const loading = loader.settled();
    if (loading) await loading;
    return queue(task);
  }

  function startSaving(): void {
    if (saving || !workspace.isOpen) return;
    saving = true;
    popUps.closeSettings();
    shell.setSaving(true);
    act(save);
  }

  async function save(): Promise<void> {
    try {
      // Let "Saving…" show before the heavy work starts.
      await new Promise((resolve) => setTimeout(resolve, 20));
      // Together, as the tools stay in use while the file is made.
      const edits = workspace.getEdits();
      const file = await workspace.makeFile();
      if (destroyed) return;
      bus.emit('process', { dest: file, edits });
      // Before closing, while the live region still exists.
      shell.announce(words.saved);
      // `willClose` can refuse Close and Escape, not Save.
      if (!isEmbedded) close();
    } catch (error) {
      if (destroyed) return;
      const message = explain(error, kit);
      bus.emit('saveerror', { message, cause: error });
      shell.warn(fillIn(errors.notSaved, { problem: message }));
    } finally {
      saving = false;
      if (!destroyed) shell.setSaving(false);
    }
  }

  function close(): void {
    if (destroyed) return;
    destroyed = true;
    loader.stop(closedError());
    popUps.close();
    preferences.flush();
    workspace.destroy();
    for (const unsubscribe of unsubscribers) unsubscribe();
    zoomControls.destroy();
    nav.destroy();
    viewport.clear();
    // While the button that opened the editor can still take focus back.
    focusTrap?.release();
    shell.destroy();
    host.remove();
    // The only signal a host gets when the editor closes itself after Save.
    bus.emit('destroy', {});
    bus.clear();
  }

  return {
    element: shell.editor,
    on: (event, listener) => {
      bus.on(event, listener);
    },
    off: (event, listener) => bus.off(event, listener),
    get hasEdits() {
      return workspace.state.hasEdits;
    },
    get canUndo() {
      return workspace.state.canUndo;
    },
    get canRedo() {
      return workspace.state.canRedo;
    },
    load,
    export: (wanted) =>
      afterLoad(async () => {
        if (destroyed) throw closedError();
        const file = await workspace.makeFile(wanted);
        if (destroyed) throw closedError();
        return file;
      }),
    getEdits: () =>
      afterLoad(async () => {
        if (destroyed) throw closedError();
        return workspace.getEdits();
      }),
    undo: () => afterLoad(unlessClosed(() => workspace.stepHistory('undo'))),
    redo: () => afterLoad(unlessClosed(() => workspace.stepHistory('redo'))),
    reset: () => afterLoad(unlessClosed(() => workspace.revert())),
    destroy: close,
  };
}

/** For a call on a closed editor. A page that ignores the answer gets no error for it. */
function refused(): Promise<never> {
  const answer = Promise.reject(closedError());
  answer.catch(() => {});
  return answer;
}

function closedError(): Error {
  return new DOMException('The editor was closed.', 'AbortError');
}
