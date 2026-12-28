import {
  type FinetuneState,
  type LaterEdits,
  resetAllFinetune,
  type SourceImage,
  type Store,
  setFinetune,
  type UtilityContext,
  type ViewportController,
} from 'iris-editor-core';
import { buildFinetunePanel } from './panel.js';
import { mountToneStage } from './tone-stage.js';

export interface MountFinetuneOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<FinetuneState>;
  /** Editor-level zoom + pan controller. Optional in jsdom tests. */
  readonly viewport?: ViewportController;
  readonly later?: LaterEdits | undefined;
  readonly tones?: UtilityContext['tones'];
  /** Fires on slider `change` / number `change` / reset (one undo entry per drag, not per `input`). */
  readonly onCommit?: () => void;
}

export interface MountFinetuneHandle {
  destroy(): void;
}

export function mountFinetuneUtility(options: MountFinetuneOptions): MountFinetuneHandle {
  const { stageHost, utilHost, source, store, later, tones } = options;
  const commit = options.onCommit ?? noop;

  const stage = mountToneStage({
    stageHost,
    source,
    viewport: options.viewport,
    later,
    states: () => [...(tones?.before ?? []), store.get(), ...(tones?.after ?? [])],
  });

  const panel = buildFinetunePanel({
    state: store.get(),
    onInput: (key, value) => store.set(setFinetune(store.get(), key, value)),
    onCommit: commit,
    onResetAll: () => {
      store.update(() => resetAllFinetune());
      commit();
    },
  });
  utilHost.appendChild(panel.container);
  panel.revealActive();

  const unsubscribe = store.subscribe((next) => {
    panel.sync(next);
    stage.schedule();
  });

  return {
    destroy() {
      unsubscribe();
      stage.destroy();
      panel.container.remove();
    },
  };
}

function noop(): void {}
