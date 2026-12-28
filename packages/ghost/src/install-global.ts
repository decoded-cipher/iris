import { openEditor } from 'iris-editor';
import { ENGLISH } from 'iris-editor/english';
import { openDefaultEditor } from './open-default-editor.js';

/**
 * Put the editor on `window.iris`, for any page, with its words to translate, and its Ghost version on
 * `window.pintura`, the only name Ghost looks for (`koenig-image-editor.js:171`).
 */
export function installGlobal(target: typeof globalThis = globalThis): void {
  install(target, 'iris', { openEditor, english: ENGLISH });
  install(target, 'pintura', { openDefaultEditor });
}

/** Leaves a name that is taken alone, as Ghost does when it finds one. */
function install(target: typeof globalThis, name: string, value: object): void {
  const existing = (target as unknown as Record<string, unknown>)[name];
  if (existing && typeof existing === 'object') return;
  Object.defineProperty(target, name, {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}
