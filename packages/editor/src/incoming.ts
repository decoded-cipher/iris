/** Pictures the user brings: dropped on the editor, or pasted. */

import { ownsKey } from 'iris-editor-ui';
import { isEditableTarget } from './keyboard.js';

export function acceptPictures(options: {
  readonly editor: HTMLElement;
  readonly drop: boolean | undefined;
  readonly paste: boolean | undefined;
  /** `at` is where it was dropped. */
  onPicture(file: File, at?: { readonly clientX: number; readonly clientY: number }): void;
}): () => void {
  const { editor, onPicture } = options;
  const stop = new AbortController();
  const { signal } = stop;

  if (options.drop) {
    // Without this the browser opens the file in place of the page.
    const allow = (event: DragEvent): void => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    editor.addEventListener('dragenter', allow, { signal });
    editor.addEventListener('dragover', allow, { signal });
    editor.addEventListener(
      'drop',
      (event) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        // One that is no picture is taken too, so that the user is told.
        const file = files.find(isPicture) ?? files[0];
        // The page may take files too, and has already.
        if (!file || event.defaultPrevented) return;
        event.preventDefault();
        onPicture(file, { clientX: event.clientX, clientY: event.clientY });
      },
      { signal },
    );
  }

  if (options.paste) {
    document.addEventListener(
      'paste',
      (event) => {
        if (event.defaultPrevented || !ownsKey(editor, event)) return;
        if (isEditableTarget(event.target as Element | null)) return;
        const file = [...(event.clipboardData?.files ?? [])].find(isPicture);
        if (!file) return;
        event.preventDefault();
        onPicture(file);
      },
      { signal },
    );
  }

  return () => stop.abort();
}

const isPicture = ({ type }: File): boolean => type.startsWith('image/');
