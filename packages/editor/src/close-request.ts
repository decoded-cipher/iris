/** Closing by the Close button or Escape: the user and the page can both refuse. */

import type { EditorOptions } from './types.js';

export function createCloseRequest(options: {
  readonly confirm: EditorOptions['confirm'];
  readonly willClose: EditorOptions['willClose'];
  /** What would be lost, as a question, if anything. */
  question(): string | undefined;
  /** Leave the keys to the page's own dialog. Returns how to take them back. */
  makeWay(): () => void;
  isClosed(): boolean;
  close(): void;
}): (by: 'button' | 'escape') => void {
  let isAsking = false;
  const isAllowed = (): boolean => options.willClose?.() ?? true;

  return (by) => {
    if (isAsking || options.isClosed()) return;
    // A page may refuse Escape without a word, so ask it first. After a click on
    // Close it may tidy up on its side, so ask the user first.
    if (by === 'escape' && !isAllowed()) return;
    const finish = (isConfirmed: boolean): void => {
      if (!isConfirmed || options.isClosed()) return;
      if (by === 'escape' || isAllowed()) options.close();
    };
    const question = options.question();
    const ask = options.confirm ?? ((message: string) => window.confirm(message));
    const answer = question === undefined ? true : ask(question);
    // At once when it can be: the page may count on it in the same click.
    if (typeof (answer as PromiseLike<boolean> | undefined)?.then !== 'function') {
      finish(answer === true);
      return;
    }
    isAsking = true;
    const resume = options.makeWay();
    // Not at once: the key press that answered the page may still be on its way here.
    const resumeLater = (): unknown =>
      setTimeout(() => {
        isAsking = false;
        resume();
      });
    void Promise.resolve(answer)
      .then(
        (isYes) => finish(isYes === true),
        // Some dialogs reject when they are dismissed.
        () => {},
      )
      .finally(resumeLater);
  };
}
