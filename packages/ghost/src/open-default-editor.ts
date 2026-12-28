import { type EditorInstance, type EditorOptions, type EditorText, openEditor } from 'iris-editor';
import type { FrameOption, GhostOptions } from './contract.js';
import { getSiteScope } from './site-scope.js';

/** What Ghost calls: the editor, opened with Ghost's options and carrying the names it looks for. */
export function openDefaultEditor(options: GhostOptions): EditorInstance {
  const editor = openEditor(toEditorOptions(options));
  // Ghost sets the font and colours on one, and finds the Close button inside the
  // other (docs/ghost-contract.md, Class hooks). Neither is our name.
  editor.element.classList.add('pintura-editor');
  editor.element.querySelector('.iris-modal')?.classList.add('PinturaModal');
  return editor;
}

export function toEditorOptions(options: GhostOptions): EditorOptions {
  const save = options.locale?.labelButtonExport;
  return {
    src: options.src,
    tool: options.util,
    cropPresets: options.cropSelectPresetOptions,
    cropPresetFilter: options.cropSelectPresetFilter,
    text: {
      editor: typeof save === 'string' && save ? { save } : {},
      frame: readFrameNames(options),
    },
    storageScope: getSiteScope(options.src),
    willClose: options.willClose,
  };
}

function readFrameNames(options: GhostOptions): NonNullable<EditorText['frame']> {
  const { frameOptions } = options;
  if (!Array.isArray(frameOptions)) return {};
  const locale = (options.locale ?? {}) as Record<string, string>;
  const names: Record<string, string> = {};
  for (const entry of frameOptions as ReadonlyArray<FrameOption>) {
    if (!Array.isArray(entry)) continue;
    const [style = 'none', labelFor] = entry;
    try {
      const label = labelFor(locale);
      if (typeof label === 'string' && label.length > 0) names[style] = label;
    } catch {
      // Its own text is missing: keep our name.
    }
  }
  return names;
}
