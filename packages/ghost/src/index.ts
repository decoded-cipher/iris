import 'inovus-iris-ui/styles.css';
import './ghost.css';
import { installGlobal } from './install-global.js';

if (typeof window !== 'undefined') {
  installGlobal(globalThis);
}

export type { EditorInstance, EditorOptions } from 'inovus-iris-editor';
export { openEditor } from 'inovus-iris-editor';
export type { GhostOptions } from './contract.js';
export { openDefaultEditor } from './open-default-editor.js';
