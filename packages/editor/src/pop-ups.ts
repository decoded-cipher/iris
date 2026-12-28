/** Settings and the list of keyboard shortcuts. */

import {
  type CheatsheetHandle,
  openCheatsheet,
  openSettings,
  type SettingsHandle,
  type ShellHandle,
} from 'iris-editor-ui';
import type { EditorPreferences } from './preferences.js';

export interface PopUps {
  toggleSettings(): void;
  toggleCheatsheet(): void;
  closeSettings(): void;
  close(): void;
}

export function createPopUps(shell: ShellHandle, preferences: EditorPreferences): PopUps {
  let settings: SettingsHandle | undefined;
  let cheatsheet: CheatsheetHandle | undefined;

  return {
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
