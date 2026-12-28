/** Gets the code of a tool's screen when it is first needed, and keeps it. */

import { EditorError, type MountTool, type UtilityPlugin } from 'iris-editor-core';
import type { ScreenId } from './screens.js';
import type { HiddenId, ToolId, ToolPlugins } from './tools.js';

export interface ToolScreens {
  /** What puts a tool on the screen: right away once it has been loaded. */
  get(id: ScreenId): MountTool<object> | Promise<MountTool<object>>;
}

export function createToolScreens(plugins: ToolPlugins): ToolScreens {
  const loaded = new Map<ScreenId, MountTool<object>>();

  async function load(id: ScreenId): Promise<MountTool<object>> {
    try {
      const mount = await pluginOf(plugins, id).load();
      loaded.set(id, mount);
      return mount;
    } catch (cause) {
      // Not kept, so opening the tool again tries again.
      throw new EditorError(
        'toolNotLoaded',
        `The code of “${id}” couldn’t be loaded.`,
        {},
        { cause },
      );
    }
  }

  return { get: (id) => loaded.get(id) ?? load(id) };
}

function pluginOf(plugins: ToolPlugins, id: ScreenId): UtilityPlugin<object> {
  return (
    plugins.custom.find((plugin) => plugin.id === id) ??
    // Every kind of tool is only ever given its own state.
    (plugins[id as Exclude<ToolId, HiddenId>] as UtilityPlugin<object>)
  );
}
