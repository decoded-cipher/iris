/** The open picture: its tools on screen, its history, and the file made of it. */

import {
  type EditorEvents,
  EventBus,
  type SavedEdits,
  type Size,
  type SourceImage,
  shrinkToFit,
  type UtilityHandle,
  type ViewportController,
} from 'iris-editor-core';
import {
  EDITOR_TEXT,
  glidePicture,
  type Kit,
  pictureOnPage,
  type ShellHandle,
} from 'iris-editor-ui';
import { createCropPicture } from './crop-picture.js';
import type { EditorDependencies } from './dependencies.js';
import type { OpenedPicture } from './open-picture.js';
import { createPictures, type Pictures } from './pictures.js';
import type { EditorPreferences } from './preferences.js';
import { applyEdits, packEdits } from './saved-edits.js';
import type { ScreenId } from './screens.js';
import {
  createSession,
  currentPlacements,
  followPicture,
  resetSession,
  restoreSnapshot,
  type Session,
  takeSnapshot,
} from './session.js';
import { contextFor } from './tool-context.js';
import type { ToolScreens } from './tool-screens.js';
import {
  createTools,
  hasEdits,
  type ToolPlugins,
  type Tools,
  toolOf,
  usedOwnTools,
} from './tools.js';
import type { ChangeEvent, ExportOptions } from './types.js';

interface Opened extends Session {
  readonly pictures: Pictures;
  readonly cropPicture: () => SourceImage;
  readonly hadEdits: boolean;
}

export interface WorkspaceOptions {
  readonly kit: Kit;
  readonly shell: ShellHandle;
  readonly viewport: ViewportController;
  readonly plugins: ToolPlugins;
  readonly screens: ToolScreens;
  readonly preferences: EditorPreferences;
  /** What the page decides about the file. */
  readonly output: ExportOptions | undefined;
  readonly encode: EditorDependencies['encodeSourceImage'];
  readonly prepareSaving: EditorDependencies['prepareSaving'];
  readonly firstScreen: ScreenId;
  /** The screen that shows a tool. */
  screenOf(tool: string): ScreenId;
  /** Mark this screen as the open one, before its tool is put in it. */
  onScreen(id: ScreenId): void;
  /** Something the bar's buttons show may have changed. */
  onRefresh(): void;
  onChange(change: ChangeEvent): void;
}

export interface Workspace {
  readonly isOpen: boolean;
  /** What the page and the bar's buttons can know of the edits. */
  readonly state: ChangeEvent;
  /** Whether there is work in it that wasn't there when the picture opened. */
  readonly hasNewEdits: boolean;
  /** Adds a picture the user brought to this one, if the open tool can. */
  readonly takePicture: UtilityHandle['takePicture'];
  /** Size of the picture on the stage, in its own pixels. */
  shownSize(): Size | undefined;
  /** Start over with this picture, on the tool that is open. */
  open(picture: OpenedPicture): Promise<void>;
  switchTo(id: ScreenId): Promise<void>;
  stepHistory(direction: 'undo' | 'redo'): Promise<void>;
  revert(): Promise<void>;
  getEdits(): SavedEdits;
  makeFile(options?: ExportOptions): Promise<File>;
  destroy(): void;
}

export function createWorkspace(options: WorkspaceOptions): Workspace {
  const { shell, viewport, preferences } = options;
  const bus = new EventBus<EditorEvents>();
  let session: Opened | undefined;
  let active: { readonly id: ScreenId; readonly handle: UtilityHandle } | undefined;
  let closingTool = false;
  let changed = false;
  let destroyed = false;

  // Closing a tool can finish an open text box; `closeTool` records that itself.
  bus.on('commit', ({ merge }) => {
    if (!closingTool) record(merge);
  });
  bus.on('announce', ({ message }) => shell.announce(message));

  /**
   * Show a tool, or show the open one again after its state changed. `restored`:
   * the state just came out of the history, so closing the old tool must not edit it.
   */
  async function openTool(id: ScreenId, restored = false): Promise<void> {
    if (!session) return;
    const screen = options.screens.get(id);
    const mount = screen instanceof Promise ? await screen : screen;
    if (destroyed) return;
    // The open tool still works while the picture bakes, so take what is current at the end.
    let picture = getReady(session.tools) ?? pictureFor(session, id);
    while (picture instanceof Promise) {
      await picture;
      if (destroyed) return;
      picture = getReady(session.tools) ?? pictureFor(session, id);
    }
    const isNew = active?.id !== id;
    const from = active ? pictureOnPage(shell.stage, viewport) : null;
    closeTool(restored);
    options.onScreen(id);
    // The next picture can have another shape, so the old position means nothing.
    if (isNew) viewport.resetPan();
    const tool = toolOf(session.tools, id);
    const context = contextFor(session, id, picture, { bus, viewport });
    active = { id, handle: mount(shell.stage, context, tool.store) };
    if (isNew) shell.showEntrance();
    glidePicture(shell.stage, viewport, from);
    options.onRefresh();
  }

  function closeTool(restored: boolean): void {
    if (!active || !session) return;
    const { id } = active;
    dropTool();
    if (restored) return;
    const tool = toolOf(session.tools, id);
    if (tool.tidy) tool.store.update(tool.tidy);
    record(undefined, id);
  }

  function dropTool(): void {
    closingTool = true;
    active?.handle.destroy();
    closingTool = false;
    active = undefined;
  }

  /** What the page's own tools draw is on every screen, so it is waited for. A failure isn't one here. */
  function getReady(tools: Tools): Promise<unknown> | undefined {
    const waiting = usedOwnTools(tools).flatMap(
      ({ plugin, store }) => plugin.prepare(store.get()) ?? [],
    );
    return waiting.length > 0 ? Promise.allSettled(waiting) : undefined;
  }

  /** What a tool works on, or without one the finished picture. */
  function pictureFor(of: Opened, id?: ScreenId): SourceImage | Promise<SourceImage> {
    followPicture(of);
    return id === 'crop' ? of.cropPicture() : of.pictures.at(id);
  }

  /** Add an undo step if anything changed. */
  function record(merge?: string, tool = active?.id): void {
    if (!session) return;
    followPicture(session);
    if (session.history.commit(takeSnapshot(session), { tool, merge })) noteChange();
    options.onRefresh();
  }

  /** Take in a number still being typed, as a press on a button does. */
  function finishTyping(): void {
    const field = document.activeElement;
    if (field instanceof HTMLInputElement && shell.editor.contains(field)) field.blur();
  }

  /** Tell the page, once for all that happens in one go. Later, as it may close the editor. */
  function noteChange(): void {
    if (changed) return;
    changed = true;
    // Before it is needed: by then the connection can be gone, or the page's files replaced.
    options.prepareSaving();
    queueMicrotask(() => {
      changed = false;
      if (!destroyed) options.onChange(readState());
    });
  }

  function readState(): ChangeEvent {
    return {
      hasEdits: session !== undefined && hasEdits(session.tools),
      canUndo: session?.history.canUndo() ?? false,
      canRedo: session?.history.canRedo() ?? false,
    };
  }

  return {
    get isOpen() {
      return session !== undefined;
    },
    get state() {
      return readState();
    },
    get hasNewEdits() {
      if (!session || !(session.hadEdits || hasEdits(session.tools))) return false;
      return session.history.isChanged(takeSnapshot(session));
    },
    get takePicture() {
      return active?.handle.takePicture;
    },
    shownSize() {
      if (!session) return undefined;
      const { picture, framed } = currentPlacements(session.source, session.tools);
      return active?.id === 'crop' ? picture.size : framed.size;
    },
    async open({ source, file, edits }) {
      const screen = active?.id ?? options.firstScreen;
      // Not `closeTool`, which would record an edit of the picture that goes.
      dropTool();
      session?.pictures.clear();
      const tools = createTools(options.plugins, { source, bus, viewport });
      preferences.rememberDrawingStyle(tools.annotate.store);
      if (edits) applyEdits(source, tools, edits);
      const opened = createSession(source, file, tools);
      session = Object.assign(opened, {
        pictures: createPictures(source, tools),
        cropPicture: createCropPicture(opened),
        hadEdits: hasEdits(tools),
      });
      viewport.resetToFit();
      await openTool(screen);
    },
    async switchTo(id) {
      if (active?.id !== id) await openTool(id);
    },
    async stepHistory(direction) {
      if (!session) return;
      finishTyping();
      record();
      const step = session.history[direction](takeSnapshot(session));
      if (!step) return;
      restoreSnapshot(session, step.snapshot);
      noteChange();
      const screen = step.tool ? options.screenOf(step.tool) : active?.id;
      await openTool(screen ?? options.firstScreen, true);
    },
    async revert() {
      if (!session || !active) return;
      finishTyping();
      // A text still being written is no step yet, and undo has to bring it back.
      record();
      if (!hasEdits(session.tools)) return;
      resetSession(session, { source: session.source, bus, viewport });
      record();
      await openTool(active.id);
      shell.announce(options.kit.text(EDITOR_TEXT).reverted);
    },
    getEdits() {
      if (!session) throw noPicture();
      return packEdits(session);
    },
    async makeFile(wanted = {}) {
      if (!session) throw noPicture();
      const { tools, file } = session;
      const { format, quality, stripMetadata, maxWidth, maxHeight } = withDefaults(
        wanted,
        options.output,
      );
      const chosen = preferences.output.get();
      // Read before the work starts: the tools stay in use meanwhile.
      const redacted = tools.redact.store.get().regions.length > 0;
      const picture = await pictureFor(session);
      return options.encode(shrinkToFit(picture, maxWidth, maxHeight), {
        output: {
          mimeChoice: format ?? chosen.mimeChoice,
          quality: quality ?? chosen.quality,
          stripMetadata: stripMetadata ?? chosen.stripMetadata,
        },
        sourceName: file.name,
        sourceBlob: file,
        redacted,
      });
    },
    destroy() {
      destroyed = true;
      dropTool();
      bus.clear();
      session?.pictures.clear();
    },
  };
}

/** What is left out, or undefined, in the first comes from the second. */
function withDefaults(first: ExportOptions, second: ExportOptions = {}): ExportOptions {
  const given = Object.entries(first).filter(([, value]) => value !== undefined);
  return { ...second, ...Object.fromEntries(given) };
}

const noPicture = (): Error => new Error('No picture is open.');
