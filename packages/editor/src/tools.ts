/** The tools: their plugins and states, and what in a state counts as an edit. */

import {
  type AnnotateState,
  type CropState,
  type CustomId,
  createStore,
  type EditPlugin,
  type FillState,
  type FinetuneState,
  type FlipState,
  type FrameState,
  isFillNoOp,
  isFinetuneNoOp,
  isFlipNoOp,
  isFrameNoOp,
  isResizeNoOp,
  isRotateNoOp,
  plainCopy,
  type RedactState,
  type ResizeState,
  type RotateState,
  type Shape,
  type Store,
  type UtilityContext,
  type UtilityPlugin,
} from 'iris-editor-core';
import type { CustomPlugin } from 'iris-editor-ui';

export interface ToolStates {
  crop: CropState;
  rotate: RotateState;
  flip: FlipState;
  filter: FinetuneState;
  finetune: FinetuneState;
  redact: RedactState;
  fill: FillState;
  frame: FrameState;
  annotate: AnnotateState;
  sticker: AnnotateState;
  resize: ResizeState;
}

export type ToolId = keyof ToolStates;

/** What in a tool's state is an edit, and what only matters to its screen. */
interface ToolRules<TState extends object> {
  /** Whether it leaves the picture as it is. */
  isUntouched(state: TState): boolean;
  /** The part that changes the picture, not the selection or the pen colour. All of it by default. */
  editsOf?(state: TState): unknown;
  /** Put an older state back, but keep what is no edit. The older state itself by default. */
  restore?(now: TState, then: TState): TState;
  /** Clear what only matters while the tool is open. */
  tidy?(state: TState): TState;
}

export interface Tool<TState extends object> extends ToolRules<TState> {
  readonly plugin: EditPlugin<TState>;
  readonly store: Store<TState>;
}

/** A tool of the page's own. */
export interface OwnTool extends Tool<object> {
  readonly plugin: CustomPlugin;
}

export type Tools = { readonly [K in ToolId]: Tool<ToolStates[K]> } & {
  readonly custom: readonly OwnTool[];
};

/** Tools without a screen of their own: they are used on the Crop screen. */
export type HiddenId = 'rotate' | 'flip';

export type ToolPlugins = {
  readonly [K in Exclude<ToolId, HiddenId>]: UtilityPlugin<ToolStates[K]>;
} & { readonly [K in HiddenId]: EditPlugin<ToolStates[K]> } & {
  readonly custom: readonly CustomPlugin[];
};

const isBlankText = (shape: Shape): boolean => shape.kind === 'text' && shape.text.trim() === '';

/** Drawings that leave a mark; a text box just opened has nothing in it yet. */
export function visibleShapes({ shapes }: AnnotateState): readonly Shape[] {
  return shapes.some(isBlankText) ? shapes.filter((shape) => !isBlankText(shape)) : shapes;
}

/** What is selected now if it is still there; else, or while a path is open, what was then. */
function selectionAfter(now: AnnotateState, then: AnnotateState): AnnotateState['selectedIds'] {
  if (then.draftPathId) return then.selectedIds;
  const left = now.selectedIds.filter((id) => then.shapes.some((shape) => shape.id === id));
  return left.length > 0 ? left : then.selectedIds;
}

const drawing: ToolRules<AnnotateState> = {
  isUntouched: (state) => visibleShapes(state).length === 0,
  editsOf: (state) => [visibleShapes(state), state.draftPathId ?? null],
  restore: (now, then) => ({
    ...now,
    shapes: then.shapes,
    selectedIds: selectionAfter(now, then),
    draftPathId: then.draftPathId ?? null,
    imageSize: then.imageSize,
    activeTool: then.draftPathId ? 'path' : now.activeTool,
  }),
  // The selection, an open path and an empty text box.
  tidy: (state) => ({
    ...state,
    shapes: visibleShapes(state),
    selectedIds: [],
    draftPathId: null,
  }),
};

const RULES: { readonly [K in ToolId]: ToolRules<ToolStates[K]> } = {
  crop: {
    isUntouched: ({ rect, imageSize, round }) =>
      !round &&
      rect.x === 0 &&
      rect.y === 0 &&
      rect.width === imageSize.width &&
      rect.height === imageSize.height,
    editsOf: ({ rect, aspectRatio, activePresetIndex, room, round }) => [
      rect,
      aspectRatio,
      activePresetIndex,
      room,
      round,
    ],
  },
  rotate: { isUntouched: isRotateNoOp },
  flip: { isUntouched: isFlipNoOp },
  filter: { isUntouched: isFinetuneNoOp },
  finetune: { isUntouched: isFinetuneNoOp },
  redact: {
    isUntouched: ({ regions }) => regions.length === 0,
    editsOf: ({ regions }) => regions,
    restore: (now, { regions, selectedId, imageSize }) => ({
      ...now,
      regions,
      selectedId,
      imageSize,
    }),
    tidy: (state) => ({ ...state, selectedId: null }),
  },
  fill: { isUntouched: isFillNoOp },
  frame: { isUntouched: isFrameNoOp },
  annotate: drawing,
  sticker: drawing,
  resize: { isUntouched: isResizeNoOp },
};

export function createTools(plugins: ToolPlugins, ctx: UtilityContext): Tools {
  const tool = <T extends object>(rules: ToolRules<T>, plugin: EditPlugin<T>): Tool<T> => ({
    ...rules,
    plugin,
    store: createStore(plugin.init(ctx)),
  });
  const annotate = tool(RULES.annotate, plugins.annotate);
  return {
    crop: tool(RULES.crop, plugins.crop),
    rotate: tool(RULES.rotate, plugins.rotate),
    flip: tool(RULES.flip, plugins.flip),
    filter: tool(RULES.filter, plugins.filter),
    finetune: tool(RULES.finetune, plugins.finetune),
    redact: tool(RULES.redact, plugins.redact),
    fill: tool(RULES.fill, plugins.fill),
    frame: tool(RULES.frame, plugins.frame),
    annotate,
    // Stickers are drawings.
    sticker: { ...annotate, plugin: plugins.sticker },
    custom: plugins.custom.map((plugin) => ({
      plugin,
      store: createStore(plugin.init(ctx)),
      isUntouched: plugin.isUntouched,
      // The history has a copy of its own, which the page's code must not get to change.
      restore: (_, then) => plainCopy(then),
    })),
    resize: tool(RULES.resize, plugins.resize),
  };
}

/** The order edits apply in, whatever order they were made in. Sticker's are Annotate's. */
const EDIT_ORDER = [
  'flip',
  'rotate',
  'crop',
  'filter',
  'finetune',
  'redact',
  // Before Frame, whose rounded corners must stay see-through.
  'fill',
  'frame',
  'annotate',
  // In the order the page gave them.
  'custom',
  'resize',
] as const satisfies readonly (keyof Tools)[];

/** The tools with a state of their own, in the order their edits apply. */
export function stepsOf(tools: Tools): readonly Tool<object>[] {
  return EDIT_ORDER.flatMap<Tool<object>>((id) => tools[id]);
}

export function toolOf(tools: Tools, id: ToolId | CustomId): Tool<object> {
  return tools.custom.find(({ plugin }) => plugin.id === id) ?? tools[id as ToolId];
}

/** The page's own tools that draw something. */
export function usedOwnTools({ custom }: Tools): readonly OwnTool[] {
  return custom.filter((tool) => !isUntouched(tool));
}

/** The part of a tool's state that changes the picture. */
export function editsOf(tool: Tool<object>, state: object): unknown {
  return tool.editsOf ? tool.editsOf(state) : state;
}

export function isUntouched(tool: Tool<object>): boolean {
  return tool.isUntouched(tool.store.get());
}

export function hasEdits(tools: Tools): boolean {
  return stepsOf(tools).some((tool) => !isUntouched(tool));
}

/** Go back to an older state. The chosen tool, colours and sizes stay as they are now. */
export function restoreTool(tool: Tool<object>, state: object): void {
  tool.store.update((now) => (tool.restore ? tool.restore(now, state) : state));
}
