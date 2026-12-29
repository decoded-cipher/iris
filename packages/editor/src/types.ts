/** What a page passes to the editor, and what it gets back. */

import type {
  CropPreset,
  CropPresetFilter,
  FontChoice,
  OutputMimeChoice,
  SavedEdits,
} from 'iris-editor-core';
import type {
  ChoiceOptions,
  CustomTool,
  EditorPart,
  EditorText,
  IconName,
  KeyValueStorage,
} from 'iris-editor-ui';

/** An address, or a file. */
export type PictureSource = string | Blob | File;

export interface LoadOptions {
  /**
   * Edits made on this same picture before, from `getEdits` or `process`. They can all be
   * changed again. If they can't be read or are for a picture of another size, it isn't
   * opened at all: without them it could show what they hide.
   */
  edits?: SavedEdits | null | undefined;
}

export interface EditorOptions extends LoadOptions, ChoiceOptions {
  /** The picture to open: the original, if there are `edits`. */
  src: PictureSource;
  /**
   * An element to put the editor in, which it fills; the whole screen by default.
   * It has no Close button there, and stays open after Save. Give the element a height.
   */
  container?: HTMLElement | undefined;
  /** The tools to show, by id and in this order; all of them by default. */
  tools?: readonly string[] | undefined;
  /**
   * Tools of the page's own. They draw on the finished picture, over everything but Resize.
   * Their buttons come last. If `tools` is given too, it needs their ids, and says where they go.
   */
  customTools?: readonly CustomTool[] | undefined;
  /**
   * Parts to leave out; none by default. Without `topBar` the page needs a Save button of its
   * own, which calls `export()`. Undo and redo still work from the keyboard.
   */
  hide?: readonly EditorPart[] | undefined;
  /** The tool to open first; the first of `tools` by default. */
  tool?: string | undefined;
  /**
   * Shapes offered in Crop: width divided by height, or undefined for a free crop, and a label.
   * With an empty label, a free crop has the editor's own word for it.
   */
  cropPresets?: readonly CropPreset[] | undefined;
  /** Offer only wide or only tall shapes. */
  cropPresetFilter?: CropPresetFilter | undefined;
  /**
   * Words to use instead of the English ones: a translation, or a few of your own. All of them
   * are in `iris-editor/english`. Keep the `{names}` in them, which are filled in.
   */
  text?: EditorText | undefined;
  /**
   * Icons to use instead of ours, by name: each an `<svg>` as text. It is put on the page as it
   * is, so it must not come from a user. `currentColor` in it follows the theme.
   */
  icons?: Readonly<Partial<Record<IconName, string>>> | undefined;
  /** Dark by default. `auto` follows the system. */
  theme?: 'dark' | 'light' | 'auto' | undefined;
  /**
   * How pictures are saved. What is given here is no longer in Settings, and the user chooses
   * the rest.
   */
  output?: ExportOptions | undefined;
  /**
   * Preferences and saved stickers are kept in the browser under this name.
   * Editors with the same name share them. The page's origin by default.
   */
  storageScope?: string | undefined;
  /**
   * Take a picture that is dropped on the editor. In Annotate and Sticker it becomes a sticker.
   * In the other tools it is opened in place of the one before, and `load` has the file. The
   * user is asked first if edits would be lost. Off by default.
   */
  drop?: boolean | undefined;
  /** The same for a picture that is pasted. Off by default. */
  paste?: boolean | undefined;
  /** Asked when the user closes a full-screen editor, but not after Save. Returning false keeps it open. */
  willClose?: (() => boolean) | undefined;
  /**
   * Asks the user before something is lost, instead of `window.confirm`. It gets the
   * question and gives the answer, or a promise of it. Until then the editor leaves the keys
   * to the page. A full-screen editor covers the page, so show the question above it.
   */
  confirm?: ((question: string) => boolean | Promise<boolean>) | undefined;
  /** Gets a picture given as an address, instead of `window.fetch`; to add a sign-in header, say. */
  fetch?: ((url: string, init: RequestInit) => Promise<Response>) | undefined;
  /**
   * Where preferences and saved stickers are kept, instead of `localStorage`. Like that, it
   * answers at once, not with a promise. Null keeps nothing once the editor closes.
   */
  storage?: KeyValueStorage | null | undefined;
  /**
   * The fonts to offer for text, the first one by default, instead of the built-in ones. The
   * page loads them, and nothing is asked of the font service. An empty list leaves the
   * system font.
   */
  fonts?: readonly FontChoice[] | undefined;
}

export type EditorEventName = keyof EditorEventPayloads;

export interface ProcessEvent {
  /** The edited image. In a `container` the editor stays open, so each Save sends one. */
  dest: File;
  /** What `getEdits` gives, for the picture in `dest`. */
  edits: SavedEdits;
}

/** A picture is open and can be edited: the first one, and each one after `load`. */
export interface LoadEvent {
  width: number;
  height: number;
  /** The picture itself, if the user brought it with `drop` or `paste`. */
  file?: File | undefined;
}

/** An edit was made, undone, redone or reset. */
export interface ChangeEvent {
  hasEdits: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

export interface EditorErrorEvent {
  message: string;
  cause?: unknown;
}

/** The editor has closed. Carries no data. */
export type DestroyEvent = Record<string, never>;

export type EditorEventPayloads = {
  load: LoadEvent;
  change: ChangeEvent;
  process: ProcessEvent;
  /** The picture couldn't be opened. The one before it, if any, stays. */
  loaderror: EditorErrorEvent;
  /** Save failed. The editor has told the user, and stays open. */
  saveerror: EditorErrorEvent;
  destroy: DestroyEvent;
};

/** How to export. What is left out follows `output`, and then the user's choice in Settings. */
export interface ExportOptions {
  /** `auto` keeps the picture's own format. A format the browser can't make becomes another one. */
  format?: OutputMimeChoice | undefined;
  /** 0 to 1, for every format but PNG. */
  quality?: number | undefined;
  /**
   * Leave out the camera's details and the place. They can only be kept from JPEG to JPEG, and
   * never when something is redacted.
   */
  stripMetadata?: boolean | undefined;
  /**
   * The largest size, in pixels. A larger picture is made smaller to fit, and keeps its shape.
   * That is no edit: `getEdits` doesn't have it, and Resize still shows the size before.
   */
  maxWidth?: number | undefined;
  maxHeight?: number | undefined;
}

/** Calls wait for the picture to open and for each other, so they run in the order made. */
export interface EditorInstance {
  /** The editor's outermost element, for a page's own class names or variables. */
  readonly element: HTMLElement;
  on<K extends EditorEventName>(
    event: K,
    listener: (payload: EditorEventPayloads[K]) => void,
  ): void;
  off<K extends EditorEventName>(
    event: K,
    listener: (payload: EditorEventPayloads[K]) => void,
  ): void;
  readonly hasEdits: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /**
   * Open another picture and drop the edits, without asking. The old one stays until the new
   * one is ready, or for good if that fails; then this rejects and `loaderror` is emitted.
   * A later `load` takes the place of one that is still going.
   */
  load(src: PictureSource, options?: LoadOptions): Promise<void>;
  /**
   * The edited picture, without closing the editor or emitting `process`. Rejects when
   * it can't be made, no picture is open, or the editor closes first. A text being written
   * is in it; a number still being typed is not.
   */
  export(options?: ExportOptions): Promise<File>;
  /**
   * The edits as they are now, to open again later with the same original picture: plain data
   * that can be kept as JSON, without the picture. Rejects when no picture is open.
   */
  getEdits(): Promise<SavedEdits>;
  /** Undo, redo and reset do what the buttons do. With nothing to do, or once closed, they do nothing. */
  undo(): Promise<void>;
  redo(): Promise<void>;
  /** Drop every edit. This can be undone. */
  reset(): Promise<void>;
  /**
   * Close the editor and remove it from the page, emitting `destroy`. Unlike the
   * Close button it never asks `willClose`: a page that is going away can't be
   * refused. Does nothing once the editor has closed.
   */
  destroy(): void;
}
