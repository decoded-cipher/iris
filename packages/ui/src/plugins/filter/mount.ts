import {
  DEFAULT_FINETUNE_STATE,
  FILTER_PRESETS,
  type FilterPreset,
  type FilterPresetId,
  type FinetuneState,
  findActivePreset,
  type LaterEdits,
  type SourceImage,
  type Store,
  type UtilityContext,
  type ViewportController,
} from 'inovus-iris-core';
import { revealIn } from '../../dom/reveal.js';
import { mountToneStage } from '../finetune/tone-stage.js';
import { buildThumbnailCache, computeThumbnailDims, type ThumbnailCache } from './thumbnails.js';

export interface MountFilterOptions {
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

  const dims = computeThumbnailDims({ width: source.width, height: source.height });
  const thumbnailCache = buildThumbnailCache({
    source: source.bitmap,
    dims,
    dpr: Math.max(1, window.devicePixelRatio || 1),
  });

  const strip = buildFilterStrip({
    presets: FILTER_PRESETS,
    thumbnailCache,
    dims,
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
  readonly presets: readonly FilterPreset[];
  readonly thumbnailCache: ThumbnailCache;
  readonly dims: { width: number; height: number };
  onPresetClick(preset: FilterPreset): void;
}

interface FilterStrip {
  readonly container: HTMLDivElement;
  setActive(id: FilterPresetId | undefined): void;
  /** Scroll the active filter into view. */
  revealActive(): void;
}

function buildFilterStrip(options: FilterStripOptions): FilterStrip {
  const container = document.createElement('div');
  container.className = 'iris-filter-panel';
  // Radiogroup, not tablist: presets are mutually-exclusive state, not panel switchers.
  container.setAttribute('role', 'radiogroup');
  container.setAttribute('aria-label', 'Filter presets');

  const list = document.createElement('div');
  list.className = 'iris-filter-strip';
  container.appendChild(list);

  const buttons = new Map<FilterPresetId, HTMLButtonElement>();

  for (const preset of options.presets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'iris-filter-thumb';
    button.dataset.presetId = preset.id;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', 'false');
    button.setAttribute('aria-label', `${preset.label} filter`);
    button.title = preset.label;

    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'iris-filter-thumb-image';
    thumbWrap.style.width = `${options.dims.width}px`;
    thumbWrap.style.height = `${options.dims.height}px`;
    const canvas = options.thumbnailCache.get(preset);
    canvas.classList.add('iris-filter-thumb-canvas');
    thumbWrap.appendChild(canvas);

    // Active-state checkmark (avoids color-only signalling). aria-hidden: aria-checked is the state carrier.
    const activeBadge = document.createElement('span');
    activeBadge.className = 'iris-filter-thumb-check';
    activeBadge.setAttribute('aria-hidden', 'true');
    activeBadge.innerHTML = '✓';
    thumbWrap.appendChild(activeBadge);

    const labelEl = document.createElement('span');
    labelEl.className = 'iris-filter-thumb-label';
    labelEl.textContent = preset.label;

    button.appendChild(thumbWrap);
    button.appendChild(labelEl);
    button.addEventListener('click', () => options.onPresetClick(preset));

    list.appendChild(button);
    buttons.set(preset.id, button);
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
