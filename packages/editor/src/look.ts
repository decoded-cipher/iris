import type { EditorOptions } from './types.js';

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
