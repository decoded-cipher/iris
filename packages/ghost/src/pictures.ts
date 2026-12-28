/** Bakes the picture each tool works on, always starting from the original. */

import { bakePlacement, reachesOutside, type SourceImage } from 'inovus-iris-core';
import { currentPlacements } from './session.js';
import { EDIT_ORDER, editsOf, isUntouched, type ToolId, type Tools } from './tools.js';

export type Stage =
  'filter' | 'finetune' | 'redact' | 'fill' | 'frame' | 'annotate' | 'sticker' | 'resize' | 'saved';

/** How many of `EDIT_ORDER` are baked into the picture a tool gets. It previews the rest live. */
const BAKED: Readonly<Record<Stage, number>> = {
  filter: 3,
  finetune: 3,
  redact: 5,
  fill: 6,
  frame: 7,
  annotate: 8,
  sticker: 8,
  resize: 9,
  saved: 10,
};

/** Flip, rotate and crop: the start of `EDIT_ORDER`, baked in every stage. */
const PLACING = 3;

/** Total size of the pictures kept for reuse. The last one is kept whatever its size. */
const CACHE_PIXELS = 48_000_000;

interface Step {
  /** Names this step and every step before it. */
  readonly key: string;
  bake(source: SourceImage): Promise<SourceImage>;
}

export interface Pictures {
  /** The picture for a stage: right away when it is ready, otherwise once it is baked. */
  at(stage: Stage): SourceImage | Promise<SourceImage>;
  clear(): void;
}

export function createPictures(source: SourceImage, tools: Tools): Pictures {
  // Oldest first.
  const cache = new Map<string, SourceImage>();

  function stepFor<K extends ToolId>(id: K, before: string): Step {
    const { plugin, store } = tools[id];
    const state = store.get();
    return {
      key: `${before}${JSON.stringify([id, editsOf(id, state)])}`,
      bake: (image) => plugin.bake(state, image),
    };
  }

  /** Flip, rotate and crop as one step, for a crop that reaches outside the picture. */
  function placingStep(): Step {
    const { picture } = currentPlacements(source, tools);
    const { round } = tools.crop.store.get();
    return {
      key: JSON.stringify(['placed', picture, round]),
      bake: async (image) => bakePlacement(image, picture, round),
    };
  }

  function keep(key: string, image: SourceImage): void {
    cache.delete(key);
    cache.set(key, image);
    let pixels = 0;
    for (const [oldKey, old] of [...cache].reverse()) {
      pixels += old.width * old.height;
      if (oldKey !== key && pixels > CACHE_PIXELS) cache.delete(oldKey);
    }
  }

  async function bake(steps: readonly Step[], from: SourceImage): Promise<SourceImage> {
    let image = from;
    for (const step of steps) {
      image = await step.bake(image);
      keep(step.key, image);
    }
    return image;
  }

  return {
    at(stage) {
      const { rect, imageSize } = tools.crop.store.get();
      const isPlaced = reachesOutside(rect, imageSize);
      const steps: Step[] = isPlaced ? [placingStep()] : [];
      for (const id of EDIT_ORDER.slice(isPlaced ? PLACING : 0, BAKED[stage])) {
        if (!isUntouched(tools, id)) steps.push(stepFor(id, steps.at(-1)?.key ?? ''));
      }
      for (let done = steps.length; done > 0; done--) {
        const key = steps[done - 1]?.key ?? '';
        const image = cache.get(key);
        if (!image) continue;
        keep(key, image);
        return done === steps.length ? image : bake(steps.slice(done), image);
      }
      return steps.length === 0 ? source : bake(steps, source);
    },
    clear: () => cache.clear(),
  };
}
