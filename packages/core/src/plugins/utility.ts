import type { ViewportController } from '../canvas/viewport-controller.js';
import type { EventBus } from '../events/event-bus.js';
import type { Store } from '../state/store.js';
import type { FillState } from './fill/state.js';
import type { FinetuneState } from './finetune/state.js';
import type { FlipState } from './flip/state.js';
import type { Insets } from './frame/bake.js';
import type { RotateState } from './rotate/state.js';

/**
 * Internal utility id taxonomy. Includes the ids Ghost enumerates in
 * `options.utils` plus `'rotate'` and `'flip'`, which Iris ships as
 * separate utilities (Ghost's array is the set it wants exposed, not the
 * upper bound on what the editor may render).
 */
export type UtilityId =
  | 'crop'
  | 'rotate'
  | 'flip'
  | 'filter'
  | 'finetune'
  | 'redact'
  | 'annotate'
  | 'sticker'
  | 'trim'
  | 'fill'
  | 'frame'
  | 'resize';

/** Normalised wrapper around a picture between edits. `bitmap` is anything `drawImage` accepts. */
export interface SourceImage {
  readonly bitmap: ImageBitmap | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas;
  readonly width: number;
  readonly height: number;
  readonly mimeType: string;
}

export interface UtilityHandle {
  destroy(): void;
}

/**
 * Editor → plugin / plugin → editor channel. `commit` signals a state
 * change worth re-rendering; `announce` requests a polite-live-region
 * announcement forwarded to the shell's screen-reader announcer.
 */
export type EditorEvents = {
  /** `merge`: successive steps with the same name become one undo step. */
  commit: { readonly utility: UtilityId; readonly merge?: string | undefined };
  announce: { readonly message: string };
};

/** Edits made in other tools that belong on top of this one, so the preview shows the whole result. */
export interface LaterEdits {
  /** Space they need around the picture, in its pixels. */
  readonly margins: Insets;
  /** Paint them. The context is scaled so that 1 unit is one pixel of this tool's picture. */
  paint(ctx: CanvasRenderingContext2D): void;
  /** Hide redacted areas on a canvas that holds only the picture, at `scale`. */
  redact?(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, scale: number): void;
}

export interface UtilityContext {
  readonly source: SourceImage;
  readonly bus: EventBus<EditorEvents>;
  /**
   * Editor-level zoom + pan controller. Plugins read viewports via
   * `viewport.computeViewport(stage, image)` and subscribe for repaint;
   * the editor's gesture detector owns mutation.
   */
  readonly viewport: ViewportController;
  /** What the tools after this one add. */
  readonly later?: LaterEdits;
  /** For Filter and Finetune: the adjustments made before and after this tool's own. */
  readonly tones?: {
    readonly before: readonly FinetuneState[];
    readonly after: readonly FinetuneState[];
  };
  /** For the Crop screen, which flips and turns too, and shows the fill around the picture. */
  readonly geometry?: {
    readonly flip: Store<FlipState>;
    readonly rotate: Store<RotateState>;
    readonly fill?: Store<FillState>;
  };
}

export interface UtilityPlugin<TState extends object> {
  readonly id: UtilityId;
  /** Synchronous default state for the plugin given the loaded image. */
  init(ctx: UtilityContext): TState;
  /**
   * Mount the plugin's interactive UI under `host`. The returned handle's
   * `destroy()` is called when the editor closes.
   */
  mount(host: HTMLElement, ctx: UtilityContext, store: Store<TState>): UtilityHandle;
  /**
   * Apply this utility's transformation to the image and return the result.
   * The chain runner feeds this output as the next utility's input.
   */
  bake(state: TState, source: SourceImage): Promise<SourceImage>;
}
