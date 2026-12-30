/** What can go wrong for a user. The interface has the words for each. */
export type EditorErrorCode =
  | 'canvas'
  | 'download'
  | 'notAPicture'
  | 'tooLarge'
  | 'stickerMissing'
  | 'toolNotLoaded'
  | 'partNotLoaded'
  | 'editsNewer'
  | 'editsWrong'
  | 'editsOtherSize'
  | 'editsNeedTool';

/** An error to tell the user about. `message` is for whoever builds the page. */
export class EditorError extends Error {
  constructor(
    readonly code: EditorErrorCode,
    message: string,
    /** For the places in the words the user sees. */
    readonly values: Readonly<Record<string, string | number>> = {},
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'EditorError';
  }
}
