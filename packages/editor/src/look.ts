/** What a page changes about how the editor looks, what it says and how its tools work. */

import { createKit, type Kit } from 'iris-editor-ui';
import type { EditorOptions } from './types.js';

/** Throws for an icon that would show as text, or as nothing. */
export function readKit(options: EditorOptions): Kit {
  const { text, icons, hide } = options;
  for (const [name, svg] of Object.entries(icons ?? {})) {
    if (svg !== undefined && !/^\s*<svg[\s>]/i.test(svg)) {
      throw new TypeError(`The icon “${name}” has to be an <svg> as text.`);
    }
  }
  // A page without types may pass null.
  return createKit({ ...options, text: text ?? {}, icons: icons ?? {}, hide: hide ?? [] });
}

/** Sets the theme. With `auto` it changes with the system, until the returned function is called. */
export function applyTheme(editor: HTMLElement, theme: EditorOptions['theme']): () => void {
  const system = theme === 'auto' ? window.matchMedia('(prefers-color-scheme: light)') : undefined;
  const apply = (): void => {
    editor.dataset.theme = theme === 'light' || system?.matches ? 'light' : 'dark';
  };
  apply();
  system?.addEventListener('change', apply);
  return () => system?.removeEventListener('change', apply);
}
