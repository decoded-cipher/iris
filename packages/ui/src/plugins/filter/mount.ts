import {
  DEFAULT_FINETUNE_STATE,
  FILTER_PRESET_GROUPS,
  type FilterPreset,
  type FilterPresetId,
  type FinetuneState,
  findActivePreset,
  type LaterEdits,
  type SourceImage,
  type Store,
  type UtilityContext,
  type ViewportController,
} from 'iris-editor-core';
import { revealIn } from '../../dom/reveal.js';
import { fillIn, type Kit } from '../../kit.js';
import { mountToneStage } from '../finetune/tone-stage.js';
import { FILTER_TEXT } from './text.js';
import { buildThumbnailCache, THUMBNAIL, type ThumbnailCache } from './thumbnails.js';

export interface MountFilterOptions {
  readonly kit: Kit;
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  /** Holds the chosen preset's adjustments. */
  readonly store: Store<FinetuneState>;
  readonly viewport?: ViewportController;
  readonly later?: LaterEdits | undefined;
  readonly tones?: UtilityContext['tones'];
  readonly onCommit?: () => void;
}

export interface MountFilterHandle {
  destroy(): void;
}

export function mountFilterUtility(options: MountFilterOptions): MountFilterHandle {
  const { stageHost, utilHost, source, store, later, tones } = options;
  const commit = options.onCommit ?? noop;

  const stage = mountToneStage({
    stageHost,
    source,
    viewport: options.viewport,
    later,
    states: () => [...(tones?.before ?? []), store.get(), ...(tones?.after ?? [])],
  });

  const thumbnailCache = buildThumbnailCache({
    source: source.bitmap,
    sourceSize: source,
    dims: THUMBNAIL,
    dpr: Math.max(1, window.devicePixelRatio || 1),
  });

  const strip = buildFilterStrip({
    kit: options.kit,
    groups: FILTER_PRESET_GROUPS,
    thumbnailCache,
    onPresetClick: (preset) => {
      // Pressing the active filter again turns it off.
      const active = findActivePreset(store.get())?.id === preset.id;
      store.update(() => (active ? DEFAULT_FINETUNE_STATE : preset.state));
      commit();
    },
  });
  utilHost.appendChild(strip.container);

  const syncActive = (state: FinetuneState): void => strip.setActive(findActivePreset(state)?.id);
  syncActive(store.get());
  strip.revealActive();
  const unsubscribe = store.subscribe((next) => {
    syncActive(next);
    stage.schedule();
  });

  return {
    destroy() {
      unsubscribe();
      stage.destroy();
      thumbnailCache.dispose();
      strip.container.remove();
    },
  };
}

interface FilterStripOptions {
  readonly kit: Kit;
  readonly groups: readonly (readonly FilterPreset[])[];
  readonly thumbnailCache: ThumbnailCache;
  onPresetClick(preset: FilterPreset): void;
}

interface FilterStrip {
  readonly container: HTMLDivElement;
  setActive(id: FilterPresetId | undefined): void;
  /** Scroll the active filter into view. */
  revealActive(): void;
}

function buildFilterStrip(options: FilterStripOptions): FilterStrip {
  const text = options.kit.text(FILTER_TEXT);
  const container = document.createElement('div');
  container.className = 'iris-filter-panel';
  // Radiogroup, not tablist: presets are mutually-exclusive state, not panel switchers.
  container.setAttribute('role', 'radiogroup');
  container.setAttribute('aria-label', text.filters);

  const list = document.createElement('div');
  list.className = 'iris-filter-strip iris-strip';
  container.appendChild(list);

  const buttons = new Map<FilterPresetId, HTMLButtonElement>();

  for (const group of options.groups) {
    const row = document.createElement('div');
    row.className = 'iris-filter-group';
    row.append(...group.map(buildThumb));
    list.appendChild(row);
  }

  function buildThumb(preset: FilterPreset): HTMLButtonElement {
    const name = text[preset.id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-filter-thumb';
    button.dataset.presetId = preset.id;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', 'false');
    button.setAttribute('aria-label', fillIn(text.filter, { name }));
    button.title = name;

    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'iris-filter-thumb-image';
    const canvas = options.thumbnailCache.get(preset);
    canvas.classList.add('iris-filter-thumb-canvas');
    thumbWrap.appendChild(canvas);

    const labelEl = document.createElement('span');
    labelEl.className = 'iris-filter-thumb-label';
    labelEl.textContent = name;

    button.appendChild(thumbWrap);
    button.appendChild(labelEl);
    button.addEventListener('click', () => options.onPresetClick(preset));
    buttons.set(preset.id, button);
    return button;
  }

  return {
    container,
    revealActive() {
      const active = list.querySelector<HTMLElement>('[aria-checked="true"]');
      if (active) revealIn(list, active, 'auto');
    },
    setActive(id) {
      for (const [presetId, button] of buttons) {
        const isActive = presetId === id;
        button.setAttribute('aria-checked', isActive ? 'true' : 'false');
        button.classList.toggle('iris-filter-thumb--active', isActive);
      }
    },
  };
}

function noop(): void {}
