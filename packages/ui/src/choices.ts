/** What a page can choose about the layout and about how the tools work. */

export interface LayoutOptions {
  /**
   * `horizontal` has the tools in a column beside the picture, `vertical` in a row over or under
   * it. `auto`, the default, goes by the shape of the editor.
   */
  readonly direction?: 'auto' | 'horizontal' | 'vertical' | undefined;
  /** The bar with undo and Done; at the top by default. */
  readonly bar?: 'top' | 'bottom' | undefined;
  /** The side for a column of tools; the left by default. */
  readonly toolColumn?: 'left' | 'right' | undefined;
  /** The place for a row of tools; the bottom by default. */
  readonly toolRow?: 'bottom' | 'top' | undefined;
  /** The controls of the open tool; under the picture by default. */
  readonly controls?: 'bottom' | 'top' | undefined;
  /** The buttons that choose what the controls are for; under them by default. */
  readonly controlTabs?: 'below' | 'above' | undefined;
}

export interface CropOptions {
  /**
   * What a drag on the picture moves. With `picture`, the default, it slides under the frame,
   * which stays in the middle. With `frame` the whole picture stays in view, and the frame moves.
   */
  readonly drag?: 'picture' | 'frame' | undefined;
  /** How the corners look; circles by default. Invisible ones can still be dragged. */
  readonly corners?: 'circle' | 'hook' | 'invisible' | undefined;
  /** Show the size of the crop in the corner of the editor. Off by default. */
  readonly size?: boolean | undefined;
  /** A button to let the crop reach past the picture, instead of a switch. Off by default. */
  readonly boundary?: boolean | undefined;
  /** Bring the crop back to the middle after a drag, without a press on the button. Off by default. */
  readonly autoCenter?: boolean | undefined;
}

export interface ChoiceOptions {
  readonly layout?: LayoutOptions | undefined;
  readonly crop?: CropOptions | undefined;
  /** By default they follow the setting of the system. */
  readonly animations?: 'auto' | 'always' | 'never' | undefined;
  /** Show a small picture as large as the editor allows, not at its own size. On by default. */
  readonly upscale?: boolean | undefined;
}

type Filled<T> = { readonly [K in keyof T]-?: Exclude<T[K], undefined> };

/** The same, with nothing left out. */
export interface Choices {
  readonly layout: Filled<LayoutOptions>;
  readonly crop: Filled<CropOptions>;
  readonly animations: 'auto' | 'always' | 'never';
  readonly upscale: boolean;
}

export function readChoices(given: ChoiceOptions): Choices {
  return {
    layout: fill(
      {
        direction: 'auto',
        bar: 'top',
        toolColumn: 'left',
        toolRow: 'bottom',
        controls: 'bottom',
        controlTabs: 'below',
      },
      given.layout,
    ),
    crop: fill(
      { drag: 'picture', corners: 'circle', size: false, boundary: false, autoCenter: false },
      given.crop,
    ),
    animations: given.animations ?? 'auto',
    upscale: given.upscale ?? true,
  };
}

function fill<T extends object>(defaults: Filled<T>, given: T | undefined): Filled<T> {
  const set = Object.entries(given ?? {}).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(set) };
}
