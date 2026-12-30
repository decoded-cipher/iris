/** Makes a page's own tool work like the built-in ones. */

import {
  type CustomId,
  colorsOf,
  EditorError,
  isSamePlain,
  plainCopy,
  type Size,
  type SourceImage,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { CustomTool } from './custom-tool.js';

export interface CustomPlugin extends UtilityPlugin<object> {
  readonly id: CustomId;
  readonly label: string;
  readonly icon: string;
  isUntouched(state: object): boolean;
  /** Check a state from saved edits. Throws when it is wrong. */
  read(saved: unknown): object;
  /** Get what this state needs to be painted. Undefined once that is over, however it went. */
  prepare(state: object): Promise<void> | undefined;
  /** For the screen: a mistake in the page's code is reported, and stops nothing. */
  paint(ctx: CanvasRenderingContext2D, state: object, picture: Size): void;
}

export interface CustomPluginOptions {
  readonly panelHost: HTMLElement;
  /** Something in the page's code went wrong. */
  onError(tool: CustomTool, error: unknown): void;
}

export function createCustomPlugin(tool: CustomTool, options: CustomPluginOptions): CustomPlugin {
  const id = tool.id as CustomId;
  const initial = plainCopy(tool.state);
  const isUntouched = (state: object): boolean => isSamePlain(state, initial);
  const settled = new WeakSet<object>();
  const reported = new WeakSet<object>();

  function draw(ctx: CanvasRenderingContext2D, state: object, { width, height }: Size): void {
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(0, 0, width, height);
      ctx.clip();
      ctx.beginPath();
      tool.paint(ctx, state, { width, height });
    } finally {
      ctx.restore();
    }
  }

  async function getReady(state: object): Promise<void> {
    try {
      await tool.prepare?.(state);
    } finally {
      settled.add(state);
    }
  }

  const plugin: CustomPlugin = {
    id,
    label: tool.label,
    icon: tool.icon,
    init: () => initial,
    isUntouched,
    read: (saved) => plainCopy(tool.read ? tool.read(saved) : (saved as object)),
    prepare: (state) =>
      !tool.prepare || settled.has(state) || isUntouched(state) ? undefined : getReady(state),
    paint(ctx, state, picture) {
      if (isUntouched(state)) return;
      try {
        draw(ctx, state, picture);
      } catch (error) {
        // It would fail the same way for every frame.
        if (!reported.has(state)) options.onError(tool, error);
        reported.add(state);
      }
    },
    async load() {
      const { mountCustomUtility } = await import('./mount.js');
      return (stageHost, ctx, store) =>
        mountCustomUtility({
          stageHost,
          panelHost: options.panelHost,
          source: ctx.source,
          store,
          viewport: ctx.viewport,
          later: ctx.later,
          plugin,
          open: (controls) => tool.open(controls),
          onError: (error) => options.onError(tool, error),
          onCommit: () => ctx.bus.emit('commit', { utility: id }),
          onAnnounce: (message) => ctx.bus.emit('announce', { message }),
        });
    },
    async bake(state, source) {
      // Again, in case it failed before.
      await tool.prepare?.(state);
      return bakeWith((ctx) => draw(ctx, state, source), source);
    },
  };
  return plugin;
}

/** An ordinary canvas, not an offscreen one, as that is what a page's drawing code expects. */
function bakeWith(draw: (ctx: CanvasRenderingContext2D) => void, source: SourceImage): SourceImage {
  const { width, height } = source;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', colorsOf(source));
  if (!ctx) throw new EditorError('canvas', '2D canvas context is not available');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source.bitmap, 0, 0, width, height);
  draw(ctx);
  return { ...source, bitmap: canvas };
}
