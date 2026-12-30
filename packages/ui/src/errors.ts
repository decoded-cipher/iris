/** What the user is told when something goes wrong. */

import { EditorError, type EditorErrorCode } from 'iris-editor-core';
import { fillIn, type Kit, textGroup } from './kit.js';

const PROBLEMS = {
  canvas: 'The browser couldn’t process the picture. A smaller one may work.',
  download: 'It couldn’t be downloaded.',
  notAPicture: 'It isn’t a picture this browser can read.',
  tooLarge: 'It is too large to edit here ({width} × {height} pixels).',
  stickerMissing: 'A sticker couldn’t be loaded.',
  toolNotLoaded: 'The tool couldn’t be loaded. Check the connection and try again.',
  partNotLoaded: 'A part of the editor couldn’t be loaded. Check the connection and try again.',
  editsNewer: 'These edits were saved by a newer version of the editor.',
  editsWrong: 'The saved edits can’t be read.',
  editsOtherSize:
    'The saved edits are for a picture of {savedWidth} × {savedHeight} pixels, and this one has {width} × {height}.',
  editsNeedTool: 'The saved edits need the tool “{name}”, which isn’t here.',
} satisfies Record<EditorErrorCode, string>;

export const ERROR_TEXT = textGroup('errors', {
  ...PROBLEMS,
  notOpened: 'The picture couldn’t be opened. {problem}',
  notSaved: 'The picture wasn’t saved. {problem}',
  notDone: 'That didn’t work. {problem}',
  ownTool: '“{name}” doesn’t work. {problem}',
});

/** An error of the page's own code or of the browser has only its message. */
export function explain(error: unknown, kit: Kit): string {
  if (error instanceof EditorError) {
    return fillIn(kit.text(ERROR_TEXT)[error.code], error.values);
  }
  return error instanceof Error ? error.message : String(error);
}
