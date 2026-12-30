import type { ViewportController } from '../canvas/viewport-controller.js';
import type { EventBus } from '../events/event-bus.js';
import type { Store } from '../state/store.js';
import type { FillState } from './fill/state.js';
import type { FinetuneState } from './finetune/state.js';
import type { FlipState } from './flip/state.js';
import type { Insets } from './frame/bake.js';
import type { RotateState } from './rotate/state.js';

/** The id of a page's own tool, once it is known not to be one of ours. */
export type CustomId = string & { readonly isCustom: true };

/**
 * The tools' ids. `'rotate'` and `'flip'` have no screen of their own: they are
 * edited in Crop.
 */
export type UtilityId =
  | CustomId
  | 'crop'
  | 'rotate'
  | 'flip'
  | 'filter'
  | 'finetune'
  | 'redact'
  | 'annotate'
  | 'sticker'
  | 'fill'
  | 'frame'
  | 'resize';

/** Normalised wrapper around a picture between edits. `bitmap` is anything `drawImage` accepts. */
export interface SourceImage {
  readonly bitmap: ImageBitmap | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas;
  readonly width: number;
  readonly height: number;
  readonly mimeType: string;
  /** Set when it has colours that an ordinary canvas would lose. */
  readonly colorSpace?: PredefinedColorSpace | undefined;
}

export interface UtilityHandle {
  /**
   * Add a picture the user dropped or pasted, around this point of the page if there is one.
   * A tool without this has no use for it, so it is opened instead.
   */
  takePicture?(
    file: File,
    at?: { readonly clientX: number; readonly clientY: number },
  ): Promise<void>;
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

/** Puts a tool on the screen, with its picture in `host`. */
export type MountTool<TState extends object> = (
  host: HTMLElement,
  ctx: UtilityContext,
  store: Store<TState>,
) => UtilityHandle;

/** What a tool does to the picture. It is needed without the tool's screen too, to save. */
export interface EditPlugin<TState extends object> {
  readonly id: UtilityId;
  /** Synchronous default state for the plugin given the loaded image. */
  init(ctx: UtilityContext): TState;
  /**
   * Apply this utility's transformation to the image and return the result.
   * The chain runner feeds this output as the next utility's input.
   */
  bake(state: TState, source: SourceImage): Promise<SourceImage>;
}

/** A tool with a screen. */
export interface UtilityPlugin<TState extends object> extends EditPlugin<TState> {
  /** Gets the code of the screen, which nobody downloads before they open the tool. */
  load(): Promise<MountTool<TState>>;
}
