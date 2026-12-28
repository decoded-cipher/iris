import 'iris-editor-ui/styles.css';
import 'iris-editor/element';
import './ghost.css';
import { installGlobal } from './install-global.js';

if (typeof window !== 'undefined') {
  installGlobal(globalThis);
}

export type { EditorInstance, EditorOptions } from 'iris-editor';
export { openEditor } from 'iris-editor';
export type { GhostOptions } from './contract.js';
export { openDefaultEditor } from './open-default-editor.js';
