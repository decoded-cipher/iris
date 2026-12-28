/** Settings and the list of keyboard shortcuts, and the background Settings can change. */

import {
  type CheatsheetHandle,
  openCheatsheet,
  openSettings,
  type SettingsHandle,
  type ShellHandle,
} from 'iris-editor-ui';
import type { EditorPreferences } from './preferences.js';
import type { EditorOptions } from './types.js';

export interface PopUps {
  showBackground(): boolean;
  toggleSettings(): void;
  toggleCheatsheet(): void;
  closeSettings(): void;
  close(): void;
}

export function createPopUps(
  shell: ShellHandle,
  preferences: EditorPreferences,
  background: EditorOptions['background'],
): PopUps {
  let settings: SettingsHandle | undefined;
  let cheatsheet: CheatsheetHandle | undefined;

  function showBackground(): boolean {
    const isGlass = preferences.get().glassBackground ?? background !== 'solid';
    shell.editor.dataset.background = isGlass ? 'glass' : 'solid';
    return isGlass;
  }

  return {
    showBackground,
    toggleSettings() {
      if (settings) {
        settings.close();
        return;
      }
      settings = openSettings({
        host: shell.editor,
        anchor: shell.settingsButton,
        output: preferences.output,
        rememberDrawingStyle: preferences.get().rememberAnnotationStyle,
        onRememberDrawingStyle: (remember) =>
          preferences.update({ rememberAnnotationStyle: remember }),
        glassBackground: shell.editor.dataset.background === 'glass',
        onGlassBackground: (glassBackground) => {
          preferences.update({ glassBackground });
          return showBackground();
        },
        onClose: () => {
          settings = undefined;
        },
      });
    },
    toggleCheatsheet() {
      if (cheatsheet) {
        cheatsheet.close();
        return;
      }
      cheatsheet = openCheatsheet({
        host: shell.editor,
        onClose: () => {
          cheatsheet = undefined;
        },
      });
    },
    closeSettings: () => settings?.close(),
    close() {
      settings?.close();
      cheatsheet?.close();
    },
  };
}
