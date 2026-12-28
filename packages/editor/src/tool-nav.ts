/** The buttons for the tools, and what happens when one is picked. */

import {
  buildUtilityNav,
  type Kit,
  type ShellHandle,
  setActiveUtilityButton,
} from 'iris-editor-ui';
import { readScreens, type ScreenId, screenFor } from './screens.js';
import { createToolScreens, type ToolScreens } from './tool-screens.js';
import type { ToolPlugins } from './tools.js';
import type { EditorOptions } from './types.js';

export interface ToolNav {
  readonly screens: ToolScreens;
  readonly first: ScreenId;
  /** The screen that shows a tool. */
  screenOf(tool: string): ScreenId;
  /** Mark a screen as the open one. */
  show(id: ScreenId): void;
  setReady(isReady: boolean): void;
  destroy(): void;
}

export function buildToolNav(
  shell: ShellHandle,
  plugins: ToolPlugins,
  options: EditorOptions & { readonly kit: Kit },
  on: { pick(id: ScreenId): void; error(error: unknown): void },
): ToolNav {
  const entries = readScreens(options, plugins.custom);
  const screens = createToolScreens(plugins);
  const first = screenFor(options.tool, entries);
  const pick = createToolSwitch({
    screens,
    open: on.pick,
    onWait(waiting) {
      for (const [id, button] of nav.buttons) {
        button.setAttribute('aria-busy', String(id === waiting));
      }
    },
    onError: on.error,
  });
  const nav = buildUtilityNav(entries, first, (id) => pick(screenFor(id, entries)), {
    kit: options.kit,
    panelId: shell.utilMain.id,
  });
  shell.navTools.appendChild(nav.container);
  shell.setTab(first);

  return {
    screens,
    first,
    screenOf: (tool) => screenFor(tool, entries),
    show(id) {
      setActiveUtilityButton(nav, id, shell.utilMain);
      shell.setTab(id);
    },
    setReady(isReady) {
      for (const button of nav.buttons.values()) button.disabled = !isReady;
    },
    destroy: nav.destroy,
  };
}

/** Opens the tools the user picks. One that still has to load holds up nothing else. */
function createToolSwitch(options: {
  readonly screens: ToolScreens;
  open(id: ScreenId): void;
  /** The tool being loaded, if any. */
  onWait(id: ScreenId | undefined): void;
  onError(error: unknown): void;
}): (id: ScreenId) => void {
  let lastPick: object | undefined;
  return (id) => {
    const pick = {};
    lastPick = pick;
    const screen = options.screens.get(id);
    if (!(screen instanceof Promise)) {
      options.onWait(undefined);
      options.open(id);
      return;
    }
    options.onWait(id);
    /** Unless another tool was picked meanwhile. */
    const finish = (next: () => void) => (): void => {
      if (lastPick !== pick) return;
      options.onWait(undefined);
      next();
    };
    screen.then(
      finish(() => options.open(id)),
      (error: unknown) => finish(() => options.onError(error))(),
    );
  };
}
