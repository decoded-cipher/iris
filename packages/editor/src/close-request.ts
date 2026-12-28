/** Closing by the Close button or Escape: the user and the page can both refuse. */

import type { Ask } from './ask.js';
import type { EditorOptions } from './types.js';

export function createCloseRequest(options: {
  readonly ask: Ask;
  readonly willClose: EditorOptions['willClose'];
  /** What would be lost, as a question, if anything. */
  question(): string | undefined;
  isClosed(): boolean;
  close(): void;
}): (by: 'button' | 'escape') => void {
  const { ask } = options;
  const isAllowed = (): boolean => options.willClose?.() ?? true;

  return (by) => {
    if (ask.isOpen || options.isClosed()) return;
    // A page may refuse Escape without a word, so ask it first. After a click on
    // Close it may tidy up on its side, so ask the user first.
    if (by === 'escape' && !isAllowed()) return;
    ask.about(options.question(), () => {
      if (options.isClosed()) return;
      if (by === 'escape' || isAllowed()) options.close();
    });
  };
}
