/** Words of the editor around the tools. */

import { textGroup } from './kit.js';

export const EDITOR_TEXT = textGroup('editor', {
  title: 'Image editor',
  opened: 'Image editor opened. Use Tab to navigate.',
  close: 'Close',
  closeEditor: 'Close image editor',
  settings: 'Settings',
  save: 'Done',
  saving: 'Saving…',
  saved: 'Image saved.',
  dismiss: 'Dismiss',
  tools: 'Editor tools',
  picture: 'Image preview',
  loading: 'Loading image…',
  loaded: 'Image loaded. {width} by {height} pixels.',
  history: 'Edit history',
  undo: 'Undo',
  undoHint: 'Undo (Ctrl+Z)',
  redo: 'Redo',
  redoHint: 'Redo (Ctrl+Shift+Z)',
  revert: 'Revert all changes',
  reverted: 'All changes reverted.',
  zoom: 'Zoom',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  zoomToFit: 'Fit to screen',
  zoomLevel: '{percent} zoom, fit to screen',
  askToClose: 'Close without saving your changes?',
  askToReplace: 'Open the new picture without saving your changes?',
  askToCloseWhileSaving: 'The picture is still being saved. Close without saving?',
});

/** By the tool's id. */
export const TOOL_NAMES = textGroup('tools', {
  crop: 'Crop',
  finetune: 'Finetune',
  filter: 'Filter',
  annotate: 'Annotate',
  sticker: 'Sticker',
  fill: 'Fill',
  redact: 'Redact',
  frame: 'Frame',
  resize: 'Resize',
});
