/** Settings and the list of keyboard shortcuts. */

import {
  type CheatsheetHandle,
  type Kit,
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
  readonly kit: Kit;
  readonly shell: ShellHandle;
  readonly preferences: EditorPreferences;
  /** What the page decides, so the user can't. */
  readonly output: ExportOptions | undefined;
}): PopUps {
  const { kit, shell, preferences } = options;
  let settings: SettingsHandle | undefined;
  let cheatsheet: CheatsheetHandle | undefined;

  return {
    toggleSettings() {
      if (settings) {
        settings.close();
        return;
      }
      settings = openSettings({
        kit,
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
        kit,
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
