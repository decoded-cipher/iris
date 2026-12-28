/** What a page passes to the editor, and what it gets back. */

import type { CropPreset, CropPresetFilter, FramePresetId } from 'iris-editor-core';

export interface EditorOptions {
  /** The picture: an address, or a file. */
  src: string | Blob | File;
  /**
   * An element to put the editor in, which it fills; the whole screen by default.
   * It has no Close button there, and stays open after Save. Give the element a height.
   */
  container?: HTMLElement | undefined;
  /** The tools to show, by id; all of them by default. */
  tools?: readonly string[] | undefined;
  /** The tool to open first. */
  tool?: string | undefined;
  /** Shapes offered in Crop: width divided by height, or undefined for a free crop, and a label. */
  cropPresets?: readonly CropPreset[] | undefined;
  /** Offer only wide or only tall shapes. */
  cropPresetFilter?: CropPresetFilter | undefined;
  /** Names for the frames, by id. */
  frameLabels?: Partial<Record<FramePresetId, string>> | undefined;
  /** The Save button's text. */
  saveLabel?: string | undefined;
  /** Dark by default. */
  theme?: 'dark' | 'light' | undefined;
  /** Glass lets the picture glow behind the controls. Settings can override it. */
  background?: 'solid' | 'glass' | undefined;
  /**
   * Preferences and saved stickers are kept in the browser under this name.
   * Editors with the same name share them. The page's origin by default.
   */
  storageScope?: string | undefined;
  /** Asked when the user closes a full-screen editor, but not after Save. Returning false keeps it open. */
  willClose?: (() => boolean) | undefined;
}

export type EditorEventName = 'process' | 'loaderror' | 'destroy';

export interface ProcessEvent {
  /** The edited image. In a `container` the editor stays open, so each Save sends one. */
  dest: File;
}

export interface LoadErrorEvent {
  message: string;
  cause?: unknown;
}

/** The editor has closed. Carries no data. */
export type DestroyEvent = Record<string, never>;

export type EditorEventPayloads = {
  process: ProcessEvent;
  loaderror: LoadErrorEvent;
  destroy: DestroyEvent;
};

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
  /**
   * Close the editor and remove it from the page, emitting `destroy`. Unlike the
   * Close button it never asks `willClose`: a page that is going away can't be
   * refused. Does nothing once the editor has closed.
   */
  destroy(): void;
}
