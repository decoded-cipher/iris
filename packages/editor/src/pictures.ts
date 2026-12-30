/** Bakes the picture each tool works on, always starting from the original. */

import {
  bakePlacement,
  finishDrawing,
  freeCanvas,
  reachesOutside,
  type SourceImage,
} from 'iris-editor-core';
import type { ScreenId } from './screens.js';
import { currentPlacements } from './session.js';
import { editsOf, isUntouched, stepsOf, type Tool, type Tools, toolOf } from './tools.js';

/** Flip, rotate and crop, the first steps, are in every picture here. */
const PLACING = 3;

/** Total size of the pictures kept for reuse. The last one is kept whatever its size. */
const CACHE_PIXELS = 48_000_000;

interface Step {
  /** Names this step and every step before it. */
  readonly key: string;
  bake(source: SourceImage): Promise<SourceImage>;
}

export interface Pictures {
  /**
   * The picture a tool works on, with the edits before its own, which it shows live. Without
   * a tool, the finished picture. Right away when it is ready, otherwise once it is baked.
   */
  at(tool?: ScreenId): SourceImage | Promise<SourceImage>;
  clear(): void;
}

export function createPictures(source: SourceImage, tools: Tools): Pictures {
  // Oldest first.
  const cache = new Map<string, SourceImage>();
  /** What a tool or a save got, or another picture is being made of. It can't be freed here. */
  const lent = new WeakSet<SourceImage['bitmap']>();

  function stepFor(tool: Tool<object>, before: string): Step {
    const { plugin } = tool;
    const state = tool.store.get();
    return {
      key: `${before}${JSON.stringify([plugin.id, editsOf(tool, state)])}`,
      bake: (image) => plugin.bake(state, image),
    };
  }

  function stepsBefore(id: ScreenId | undefined): readonly Tool<object>[] {
    const steps = stepsOf(tools);
    if (!id) return steps;
    // Finetune shows the filter live too, so both work on the same picture.
    const first = toolOf(tools, id === 'finetune' ? 'filter' : id).store;
    return steps.slice(
      0,
      steps.findIndex(({ store }) => store === first),
    );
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

  /**
   * Free the picture a new one was made of, unless it is still needed. A step that changes
   * nothing gives the same bitmap back, so it is the bitmaps that count.
   */
  function freeUnused({ bitmap }: SourceImage, made: SourceImage): void {
    const isKept = [...cache.values()].some((image) => image.bitmap === bitmap);
    if (isKept || lent.has(bitmap) || !('getContext' in bitmap)) return;
    if ('getContext' in made.bitmap) finishDrawing(made.bitmap);
    freeCanvas(bitmap);
  }

  function lend(image: SourceImage): SourceImage {
    lent.add(image.bitmap);
    return image;
  }

  async function bake(steps: readonly Step[], from: SourceImage): Promise<SourceImage> {
    let image = lend(from);
    for (const step of steps) {
      const before = image;
      image = await step.bake(before);
      keep(step.key, image);
      freeUnused(before, image);
    }
    return lend(image);
  }

  return {
    at(id) {
      const { rect, imageSize } = tools.crop.store.get();
      const isPlaced = reachesOutside(rect, imageSize);
      const steps: Step[] = isPlaced ? [placingStep()] : [];
      for (const tool of stepsBefore(id).slice(isPlaced ? PLACING : 0)) {
        if (!isUntouched(tool)) steps.push(stepFor(tool, steps.at(-1)?.key ?? ''));
      }
      for (let done = steps.length; done > 0; done--) {
        const key = steps[done - 1]?.key ?? '';
        const image = cache.get(key);
        if (!image) continue;
        keep(key, image);
        return done === steps.length ? lend(image) : bake(steps.slice(done), image);
      }
      return steps.length === 0 ? source : bake(steps, source);
    },
    clear: () => cache.clear(),
  };
}
