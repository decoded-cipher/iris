import type { FramePresetId } from 'inovus-iris-core';
import { type EditorInstance, type EditorOptions, openEditor } from 'inovus-iris-editor';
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
  const label = options.locale?.labelButtonExport;
  return {
    src: options.src,
    tool: options.util,
    cropPresets: options.cropSelectPresetOptions,
    cropPresetFilter: options.cropSelectPresetFilter,
    frameLabels: readFrameLabels(options),
    saveLabel: typeof label === 'string' ? label : undefined,
    storageScope: getSiteScope(options.src),
    willClose: options.willClose,
  };
}

function readFrameLabels(
  options: GhostOptions,
): Partial<Record<FramePresetId, string>> | undefined {
  const { frameOptions } = options;
  if (!Array.isArray(frameOptions)) return undefined;
  const locale = (options.locale ?? {}) as Record<string, string>;
  const labels: Partial<Record<FramePresetId, string>> = {};
  for (const entry of frameOptions as ReadonlyArray<FrameOption>) {
    if (!Array.isArray(entry)) continue;
    const [style = 'none', labelFor] = entry;
    try {
      const label = labelFor(locale);
      if (typeof label === 'string' && label.length > 0) labels[style] = label;
    } catch {
      // Its own text is missing: keep the default label.
    }
  }
  return Object.keys(labels).length === 0 ? undefined : labels;
}
