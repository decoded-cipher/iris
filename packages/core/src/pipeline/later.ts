/**
 * What only an edited picture needs: applying the edits at full size and making the file.
 * Loaded when it is first used, as looking at the editor doesn't need it.
 */

import { EditorError } from '../editor-error.js';
import type * as Saving from './saving.js';

async function load(): Promise<typeof Saving> {
  try {
    return await import('./saving.js');
  } catch (cause) {
    // Not kept, so the next use tries again.
    throw new EditorError(
      'partNotLoaded',
      'The code for saving couldn’t be loaded.',
      {},
      { cause },
    );
  }
}

/** Get it ready before it is needed. A failure only matters once it is. */
export function prepareSaving(): void {
  load().catch(() => {});
}

export const bakeAnnotate: typeof Saving.bakeAnnotate = async (...args) =>
  (await load()).bakeAnnotate(...args);
export const bakeFill: typeof Saving.bakeFill = async (...args) => (await load()).bakeFill(...args);
export const bakeFinetune: typeof Saving.bakeFinetune = async (...args) =>
  (await load()).bakeFinetune(...args);
export const bakeFrame: typeof Saving.bakeFrame = async (...args) =>
  (await load()).bakeFrame(...args);
export const bakeRedact: typeof Saving.bakeRedact = async (...args) =>
  (await load()).bakeRedact(...args);
export const bakeResize: typeof Saving.bakeResize = async (...args) =>
  (await load()).bakeResize(...args);
export const canEncodeMime: typeof Saving.canEncodeMime = async (...args) =>
  (await load()).canEncodeMime(...args);
export const encodeSourceImage: typeof Saving.encodeSourceImage = async (...args) =>
  (await load()).encodeSourceImage(...args);
