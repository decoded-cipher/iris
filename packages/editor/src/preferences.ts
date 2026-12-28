import { type AnnotateState, createStore, type OutputState, type Store } from 'iris-editor-core';
import { type IrisPreferences, loadPreferences, savePreferences } from 'iris-editor-ui';

const SAVE_DELAY_MS = 250;

export interface EditorPreferences {
  readonly output: Store<OutputState>;
  get(): IrisPreferences;
  update(patch: Partial<IrisPreferences>): void;
  /** Start with the remembered drawing colour and line width, and note later changes. */
  rememberDrawingStyle(annotate: Store<AnnotateState>): void;
  /** Write anything not saved yet. */
  flush(): void;
}

export function createPreferences(storageScope: string): EditorPreferences {
  let current = loadPreferences(storageScope);
  let unsaved: Partial<IrisPreferences> = {};
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush(): void {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    // Another editor may have saved something else since.
    savePreferences(storageScope, { ...loadPreferences(storageScope), ...unsaved });
    unsaved = {};
  }
  function update(patch: Partial<IrisPreferences>): void {
    current = { ...current, ...patch };
    unsaved = { ...unsaved, ...patch };
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY_MS);
  }

  const output = createStore<OutputState>({
    mimeChoice: current.outputMimeChoice,
    quality: current.outputQuality,
    stripMetadata: current.outputStripMetadata,
  });
  output.subscribe(({ mimeChoice, quality, stripMetadata }) =>
    update({
      outputMimeChoice: mimeChoice,
      outputQuality: quality,
      outputStripMetadata: stripMetadata,
    }),
  );

  return {
    output,
    get: () => current,
    update,
    rememberDrawingStyle(annotate) {
      // Widths are remembered in drawing units, so they suit a photo of any size.
      const { unit = 1, currentStyle } = annotate.get();
      if (current.rememberAnnotationStyle) {
        annotate.set({
          currentStyle: {
            ...currentStyle,
            color: current.lastLineColor,
            strokeWidth: current.lastLineWidth * unit,
          },
        });
      }
      annotate.subscribe(({ currentStyle: { color, strokeWidth } }, previous) => {
        const before = previous.currentStyle;
        if (color === before.color && strokeWidth === before.strokeWidth) return;
        if (!current.rememberAnnotationStyle) return;
        update({ lastLineColor: color, lastLineWidth: strokeWidth / unit });
      });
    },
    flush,
  };
}
