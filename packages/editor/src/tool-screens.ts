/** Gets the code of a tool's screen when it is first needed, and keeps it. */

import type { MountTool, UtilityPlugin } from 'iris-editor-core';
import type { ScreenId } from './screens.js';
import type { ToolPlugins } from './tools.js';

export interface ToolScreens {
  /** What puts a tool on the screen: right away once it has been loaded. */
  get(id: ScreenId): MountTool<object> | Promise<MountTool<object>>;
}

export function createToolScreens(plugins: ToolPlugins): ToolScreens {
  const loaded = new Map<ScreenId, MountTool<object>>();

  async function load(id: ScreenId): Promise<MountTool<object>> {
    try {
      // Every kind of tool is only ever given its own state.
      const mount = await (plugins[id] as UtilityPlugin<object>).load();
      loaded.set(id, mount);
      return mount;
    } catch (cause) {
      // Not kept, so opening the tool again tries again.
      throw new Error('The tool couldn’t be loaded. Check the connection and try again.', {
        cause,
      });
    }
  }

  return { get: (id) => loaded.get(id) ?? load(id) };
}
