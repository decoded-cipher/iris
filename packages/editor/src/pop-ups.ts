/** Settings and the list of keyboard shortcuts. */

import {
  type CheatsheetHandle,
  openCheatsheet,
  openSettings,
  type SettingsHandle,
  type ShellHandle,
} from 'iris-editor-ui';
import type { EditorPreferences } from './preferences.js';
import type { ExportOptions } from './types.js';

export interface PopUps {
  toggleSettings(): void;
  toggleCheatsheet(): void;
  closeSettings(): void;
  close(): void;
}

export function createPopUps(options: {
  readonly shell: ShellHandle;
  readonly preferences: EditorPreferences;
  /** What the page decides, so the user can't. */
  readonly output: ExportOptions | undefined;
}): PopUps {
  const { shell, preferences } = options;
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
        decided: options.output,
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
