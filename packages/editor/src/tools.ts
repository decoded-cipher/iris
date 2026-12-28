/** Every tool's plugin and state, and what in that state counts as an edit. */

import {
  type AnnotateState,
  type CropState,
  createStore,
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
  type RedactState,
  type ResizeState,
  type RotateState,
  type Shape,
  type Store,
  type UtilityContext,
  type UtilityPlugin,
} from 'iris-editor-core';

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

export interface Tool<TState extends object> {
  readonly plugin: UtilityPlugin<TState>;
  readonly store: Store<TState>;
}

export type Tools = { readonly [K in ToolId]: Tool<ToolStates[K]> };

export type ToolPlugins = { readonly [K in ToolId]: UtilityPlugin<ToolStates[K]> };

/**
 * Tools with a state of their own, in the order their edits apply, whatever order
 * they were made in. Stickers are drawings, so Sticker shares Annotate's.
 */
export const EDIT_ORDER = [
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
  'resize',
] as const satisfies readonly ToolId[];

export function createTools(plugins: ToolPlugins, ctx: UtilityContext): Tools {
  const tool = <T extends object>(plugin: UtilityPlugin<T>): Tool<T> => ({
    plugin,
    store: createStore(plugin.init(ctx)),
  });
  const annotate = tool(plugins.annotate);
  return {
    crop: tool(plugins.crop),
    rotate: tool(plugins.rotate),
    flip: tool(plugins.flip),
    filter: tool(plugins.filter),
    finetune: tool(plugins.finetune),
    redact: tool(plugins.redact),
    fill: tool(plugins.fill),
    frame: tool(plugins.frame),
    annotate,
    sticker: { plugin: plugins.sticker, store: annotate.store },
    resize: tool(plugins.resize),
  };
}

const isBlankText = (shape: Shape): boolean => shape.kind === 'text' && shape.text.trim() === '';

/** Drawings that leave a mark; a text box just opened has nothing in it yet. */
export function visibleShapes({ shapes }: AnnotateState): readonly Shape[] {
  return shapes.some(isBlankText) ? shapes.filter((shape) => !isBlankText(shape)) : shapes;
}

const drawingEdits = (state: AnnotateState): unknown => [
  visibleShapes(state),
  state.draftPathId ?? null,
];

const EDITS: { readonly [K in ToolId]: (state: ToolStates[K]) => unknown } = {
  crop: ({ rect, aspectRatio, activePresetIndex, room, round }) => [
    rect,
    aspectRatio,
    activePresetIndex,
    room,
    round,
  ],
  rotate: (state) => state,
  flip: (state) => state,
  filter: (state) => state,
  finetune: (state) => state,
  redact: ({ regions }) => regions,
  fill: (state) => state,
  frame: (state) => state,
  annotate: drawingEdits,
  sticker: drawingEdits,
  resize: (state) => state,
};

const hasNoDrawings = (state: AnnotateState): boolean => visibleShapes(state).length === 0;

const UNTOUCHED: { readonly [K in ToolId]: (state: ToolStates[K]) => boolean } = {
  crop: ({ rect, imageSize, round }) =>
    !round &&
    rect.x === 0 &&
    rect.y === 0 &&
    rect.width === imageSize.width &&
    rect.height === imageSize.height,
  rotate: isRotateNoOp,
  flip: isFlipNoOp,
  filter: isFinetuneNoOp,
  finetune: isFinetuneNoOp,
  redact: ({ regions }) => regions.length === 0,
  fill: isFillNoOp,
  frame: isFrameNoOp,
  annotate: hasNoDrawings,
  sticker: hasNoDrawings,
  resize: isResizeNoOp,
};

/** The part of a tool's state that changes the picture; not the selection or the pen colour. */
export function editsOf<K extends ToolId>(id: K, state: ToolStates[K]): unknown {
  return EDITS[id](state);
}

/** Whether a tool leaves the picture as it is. */
export function isUntouched<K extends ToolId>(tools: Tools, id: K): boolean {
  return UNTOUCHED[id](tools[id].store.get());
}

export function hasEdits(tools: Tools): boolean {
  return EDIT_ORDER.some((id) => !isUntouched(tools, id));
}
