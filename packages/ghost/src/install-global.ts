import { openDefaultEditor } from './editor.js';

/**
 * Assign the editor to `window.iris`, for any page, and to `window.pintura`,
 * the only name Ghost looks for (`koenig-image-editor.js:171`).
 */
export function installGlobal(target: typeof globalThis = globalThis): void {
  install(target, 'iris', { openEditor: openDefaultEditor });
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
