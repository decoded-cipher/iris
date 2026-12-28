/** Asks the user before something is lost, one question at a time. */

import type { EditorOptions } from './types.js';

export interface Ask {
  /** Whether a question still waits for its answer. */
  readonly isOpen: boolean;
  /** `onYes` runs at once when there is no question. */
  about(question: string | undefined, onYes: () => void): void;
}

export function createAsk(options: {
  readonly confirm: EditorOptions['confirm'];
  /** Leave the keys to the page's own dialog. Returns how to take them back. */
  makeWay(): () => void;
}): Ask {
  let isOpen = false;
  return {
    get isOpen() {
      return isOpen;
    },
    about(question, onYes) {
      if (isOpen) return;
      const ask = options.confirm ?? ((message: string) => window.confirm(message));
      const answer = question === undefined ? true : ask(question);
      // At once when it can be: the page may count on it in the same click.
      if (typeof (answer as PromiseLike<boolean> | undefined)?.then !== 'function') {
        if (answer === true) onYes();
        return;
      }
      isOpen = true;
      const resume = options.makeWay();
      // Not at once: the key press that answered the page may still be on its way here.
      const resumeLater = (): unknown =>
        setTimeout(() => {
          isOpen = false;
          resume();
        });
      void Promise.resolve(answer)
        .then(
          (isYes) => {
            if (isYes === true) onYes();
          },
          // Some dialogs reject when they are dismissed.
          () => {},
        )
        .finally(resumeLater);
    },
  };
}
