/** The page's own tools: checked when the editor opens, and their states in saved edits. */

import { EditorError, plainCopy, type SavedEdits } from 'iris-editor-core';
import type { CustomPlugin, CustomTool } from 'iris-editor-ui';
import type { ToolId } from './tools.js';
import type { EditorOptions } from './types.js';

const OURS: Readonly<Record<ToolId, true>> = {
  annotate: true,
  crop: true,
  fill: true,
  filter: true,
  finetune: true,
  flip: true,
  frame: true,
  redact: true,
  resize: true,
  rotate: true,
  sticker: true,
};

/** Throws for a mistake, which would otherwise only show once the tool opens or a picture is saved. */
export function readCustomTools({ customTools }: EditorOptions): readonly CustomTool[] {
  const ids = new Set(Object.keys(OURS));
  for (const { id, state, open, paint } of customTools ?? []) {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) {
      throw new TypeError(
        `A tool can’t have the id “${id}”. Use small letters, digits and dashes.`,
      );
    }
    if (ids.has(id)) throw new TypeError(`There is already a tool with the id “${id}”.`);
    ids.add(id);
    if (typeof open !== 'function' || typeof paint !== 'function') {
      throw new TypeError(`The tool “${id}” needs the functions \`open\` and \`paint\`.`);
    }
    plainCopy(state, `${id}.state`);
  }
  return customTools ?? [];
}

/** Lets the page's tools check their states, and get what these need to be painted. */
export async function openCustomEdits(
  edits: SavedEdits,
  plugins: readonly CustomPlugin[],
): Promise<SavedEdits> {
  if (!edits.custom) return edits;
  const custom: Record<string, object> = {};
  for (const [id, saved] of Object.entries(edits.custom)) {
    const plugin = plugins.find((known) => known.id === id);
    // Without the tool its drawing would be missing from the picture.
    if (!plugin) {
      throw new EditorError('editsNeedTool', `The edits need the tool “${id}”.`, { name: id });
    }
    custom[id] = plugin.read(saved);
    await plugin.prepare(custom[id]);
  }
  return { ...edits, custom };
}
