import type { Size } from 'iris-editor-core';

/** A tool of the page's own: something it draws on the picture, with its own controls. */
export interface CustomTool<TState extends object = object> {
  /** Small letters, digits and dashes. Saved edits carry it, so don't change it later. */
  readonly id: string;
  /** Its name beside the other tools. */
  readonly label: string;
  /** An `<svg>` as text. `currentColor` in it follows the theme. */
  readonly icon: string;
  /**
   * What it starts with, and as long as it is like this nothing is drawn. Only plain data,
   * which can be kept as JSON: it is undone and saved like every other edit.
   */
  readonly state: TState;
  /**
   * Put the controls in `tool.panel`. It is called each time the tool opens, and again after an
   * undo. What it gives back, if anything, is called when the tool closes, to clean up.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: most tools have nothing to clean up.
  open(tool: ToolControls<TState>): void | (() => void);
  /**
   * Draw on the picture, for the screen and for the saved file. 1 unit is 1 pixel of the
   * picture in both, however small it is on the screen.
   */
  paint(ctx: CanvasRenderingContext2D, state: TState, picture: Size): void;
  /**
   * Get what `paint` needs for this state, such as an image or a font. `paint` waits for it.
   * If it fails the picture can't be saved, so that nothing is missing from it unnoticed.
   */
  prepare?(state: TState): Promise<unknown>;
  /**
   * Check a state from saved edits, which may have been kept anywhere, and give it back. Throw
   * if it is wrong. Without this it is taken as it is.
   */
  read?(saved: unknown): TState;
}

/** What a page's own tool can do while it is open. Once it has closed, nothing happens. */
export interface ToolControls<TState extends object = object> {
  /** An empty strip under the picture. Buttons, labels and fields in it look like the editor's. */
  readonly panel: HTMLElement;
  /** Size of the picture that is drawn on, in pixels. */
  readonly picture: Size;
  /** As it is now. Only `set` changes it. */
  readonly state: Readonly<TState>;
  /** Change some of it, and draw again. */
  set(changes: Partial<TState>): void;
  /** Make everything changed since the last time one step to undo, such as when a slider is let go. */
  commit(): void;
  /** Say something to screen readers. */
  announce(message: string): void;
}
