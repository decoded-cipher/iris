import type { CustomPlugin } from 'iris-editor-ui';
import type { EditorDependencies } from './dependencies.js';
import { type OpenedPicture, openPicture } from './open-picture.js';
import type { EditorOptions, PictureSource } from './types.js';

export interface PictureLoader {
  /** Get a picture and show it, in place of a load that is still going. */
  load(src: PictureSource, edits: unknown): Promise<void>;
  /** Until the picture being loaded now, or one that replaces it, is shown or couldn't be. */
  settled(): Promise<void> | undefined;
  stop(reason: Error): void;
}

export function createPictureLoader(options: {
  readonly dependencies: EditorDependencies;
  readonly fetch: EditorOptions['fetch'];
  readonly hasOwnFonts: boolean;
  readonly customTools: readonly CustomPlugin[];
  /** Runs once everything asked for before is done. */
  queue(task: () => Promise<void>): Promise<void>;
  /** Gets what else is needed to show a picture. */
  prepare(): unknown;
  show(picture: OpenedPicture, src: PictureSource): Promise<void>;
  /** Not called for a load that was replaced or stopped. */
  onError(error: unknown): void;
}): PictureLoader {
  let current = new AbortController();
  let going: Promise<void> | undefined;

  async function getAndShow(
    src: PictureSource,
    edits: unknown,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      const { dependencies, fetch, hasOwnFonts, customTools, prepare } = options;
      const picture = await openPicture(src, dependencies, {
        fetch,
        signal,
        edits,
        hasOwnFonts,
        customTools,
        prepare,
      });
      await options.queue(async () => {
        if (signal.aborted) throw signal.reason;
        await options.show(picture, src);
      });
    } catch (error) {
      if (!signal.aborted) options.onError(error);
      throw error;
    }
  }

  async function waitFor(): Promise<void> {
    let isShown = false;
    while (going && !isShown) {
      isShown = await going.then(
        () => true,
        () => false,
      );
    }
  }

  return {
    load(src, edits) {
      current.abort(new DOMException('Another picture was opened instead.', 'AbortError'));
      current = new AbortController();
      const mine = getAndShow(src, edits, current.signal);
      going = mine;
      const forget = (): void => {
        if (going === mine) going = undefined;
      };
      // Also for a page that only listens for `loaderror`: it has not missed anything.
      mine.then(forget, forget);
      return mine;
    },
    settled: () => going && waitFor(),
    stop: (reason) => current.abort(reason),
  };
}
