/** What a page can choose about the layout. */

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

export interface ChoiceOptions {
  readonly layout?: LayoutOptions | undefined;
  /** By default they follow the setting of the system. */
  readonly animations?: 'auto' | 'always' | 'never' | undefined;
  /** Show a small picture as large as the editor allows, not at its own size. On by default. */
  readonly upscale?: boolean | undefined;
}

type Filled<T> = { readonly [K in keyof T]-?: Exclude<T[K], undefined> };

/** The same, with nothing left out. */
export interface Choices {
  readonly layout: Filled<LayoutOptions>;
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
    animations: given.animations ?? 'auto',
    upscale: given.upscale ?? true,
  };
}

function fill<T extends object>(defaults: Filled<T>, given: T | undefined): Filled<T> {
  const set = Object.entries(given ?? {}).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(set) };
}
