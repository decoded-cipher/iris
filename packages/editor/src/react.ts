'use client';

/** `<IrisEditor>`: the editor as a React component. */

import { type CSSProperties, createElement, forwardRef, useEffect, useRef } from 'react';
import { openEditor } from './editor.js';
import type {
  ChangeEvent,
  EditorErrorEvent,
  EditorEventPayloads,
  EditorInstance,
  EditorOptions,
  LoadEvent,
  PictureSource,
  ProcessEvent,
} from './types.js';

/**
 * A new `src` opens that picture with the `edits` given then, and drops those made since
 * without asking. The other options are read once: give the component another `key` to open
 * it with new ones.
 */
export interface IrisEditorProps extends Omit<EditorOptions, 'container' | 'willClose'> {
  /** For the element around the editor, which gives it its size. */
  className?: string | undefined;
  style?: CSSProperties | undefined;
  onLoad?: ((event: LoadEvent) => void) | undefined;
  onChange?: ((event: ChangeEvent) => void) | undefined;
  onProcess?: ((event: ProcessEvent) => void) | undefined;
  onLoadError?: ((event: EditorErrorEvent) => void) | undefined;
  onSaveError?: ((event: EditorErrorEvent) => void) | undefined;
}

const HANDLERS = {
  load: 'onLoad',
  change: 'onChange',
  process: 'onProcess',
  loaderror: 'onLoadError',
  saveerror: 'onSaveError',
} as const;

/** Its `ref` is the open editor, for its methods. */
export const IrisEditor = forwardRef<EditorInstance, IrisEditorProps>((props, ref) => {
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorInstance>(null);
  const shown = useRef<PictureSource>(undefined);
  const latest = useRef(props);

  // The order matters: each of these needs what the ones above it leave.
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const { className, style, onLoad, onChange, onProcess, onLoadError, onSaveError, ...options } =
      latest.current;
    const opened = openEditor({ ...options, container: box.current ?? undefined });
    for (const [event, handler] of Object.entries(HANDLERS) as Array<
      [keyof typeof HANDLERS, (typeof HANDLERS)[keyof typeof HANDLERS]]
    >) {
      opened.on(event, (payload) => {
        // Opened by the user, so there is no need to open it again.
        const { file } = payload as LoadEvent;
        if (event === 'load' && file) shown.current = file;
        const handle = latest.current[handler] as
          | ((payload: EditorEventPayloads[typeof event]) => void)
          | undefined;
        handle?.(payload);
      });
    }
    editor.current = opened;
    shown.current = options.src;
    return () => {
      editor.current = null;
      opened.destroy();
    };
  }, []);

  useEffect(() => {
    if (typeof ref === 'function') ref(editor.current);
    else if (ref) ref.current = editor.current;
    return () => {
      if (typeof ref === 'function') ref(null);
      else if (ref) ref.current = null;
    };
  }, [ref]);

  const { src, className, style } = props;
  useEffect(() => {
    if (src === shown.current) return;
    shown.current = src;
    // `onLoadError` tells the page.
    editor.current?.load(src, { edits: latest.current.edits }).catch(() => {});
  }, [src]);

  return createElement('div', { ref: box, className, style });
});
IrisEditor.displayName = 'IrisEditor';
