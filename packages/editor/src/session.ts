/** One picture being edited: every tool's state, its history, and what follows the picture. */

import {
  type Followed,
  followPlacement,
  History,
  moveRegion,
  moveShape,
  type Placement,
  placementOf,
  type RedactRegion,
  type SessionSnapshot,
  type Shape,
  type SourceImage,
  type UtilityContext,
  type UtilityId,
} from 'iris-editor-core';
import {
  EDIT_ORDER,
  editsOf,
  type ToolId,
  type ToolStates,
  type Tools,
  visibleShapes,
} from './tools.js';

interface Placements {
  /** Redactions are placed on the cropped picture, drawings on the framed one. */
  readonly redactions: Followed<RedactRegion>;
  readonly drawings: Followed<Shape>;
  /** Whether the picture is on its side, which swaps the resize scales. */
  readonly sideways: boolean;
}

export interface Session {
  readonly source: SourceImage;
  /** The original file, for its name and its EXIF data. */
  readonly file: File;
  readonly tools: Tools;
  readonly history: History;
  placements: Placements;
}

/** Tools whose whole state is their edit. */
const WHOLE_STATES = [
  'crop',
  'rotate',
  'flip',
  'filter',
  'finetune',
  'fill',
  'frame',
  'resize',
] as const satisfies readonly ToolId[];

// Kept in the snapshot beside the tools' states, though it isn't a tool.
const PLACEMENTS_KEY = '__placements__' as UtilityId;

export function createSession(source: SourceImage, file: File, tools: Tools): Session {
  const placements = initialPlacements(source, tools);
  const history = new History(snapshotOf(tools, placements), (id, state) =>
    id === PLACEMENTS_KEY ? null : editsOf(id as ToolId, state as ToolStates[ToolId]),
  );
  return { source, file, tools, history, placements };
}

/** Where the picture sits now: cropped, and cropped with its frame. */
export function currentPlacements(
  source: SourceImage,
  tools: Tools,
): { readonly picture: Placement; readonly framed: Placement } {
  const input = {
    source,
    flip: tools.flip.store.get(),
    rotate: tools.rotate.store.get(),
    crop: tools.crop.store.get().rect,
  };
  return {
    picture: placementOf(input),
    framed: placementOf({ ...input, frame: tools.frame.store.get() }),
  };
}

function initialPlacements(source: SourceImage, tools: Tools): Placements {
  const { picture, framed } = currentPlacements(source, tools);
  return {
    redactions: { placement: picture, origins: {} },
    drawings: { placement: framed, origins: {} },
    sideways: isSideways(tools),
  };
}

const isSideways = (tools: Tools): boolean => tools.rotate.store.get().quarterTurns % 2 === 1;

/** Bring redactions, drawings and the resize scales along after a crop, turn or frame change. */
export function followPicture(session: Session): void {
  const { source, tools, placements } = session;
  const { picture, framed } = currentPlacements(source, tools);
  const redactions = followPlacement(
    tools.redact.store.get().regions,
    placements.redactions,
    picture,
    moveRegion,
  );
  if (redactions.followed !== placements.redactions) {
    const { width, height } = picture.size;
    tools.redact.store.set({ regions: redactions.items, imageSize: { width, height } });
  }
  const drawings = followPlacement(
    tools.annotate.store.get().shapes,
    placements.drawings,
    framed,
    moveShape,
  );
  if (drawings.followed !== placements.drawings) {
    const { width, height } = framed.size;
    tools.annotate.store.set({ shapes: drawings.items, imageSize: { width, height } });
  }
  const sideways = isSideways(tools);
  if (sideways !== placements.sideways) {
    const { scaleX, scaleY } = tools.resize.store.get();
    if (scaleX !== scaleY) tools.resize.store.set({ scaleX: scaleY, scaleY: scaleX });
  }
  session.placements = {
    redactions: redactions.followed,
    drawings: drawings.followed,
    sideways,
  };
}

function snapshotOf(tools: Tools, placements: Placements): SessionSnapshot {
  const snapshot = new Map<UtilityId, unknown>();
  for (const id of EDIT_ORDER) snapshot.set(id, tools[id].store.get());
  snapshot.set(PLACEMENTS_KEY, placements);
  return snapshot;
}

export function takeSnapshot(session: Session): SessionSnapshot {
  return snapshotOf(session.tools, session.placements);
}

/** Go back to a snapshot. The chosen tool, colours and sizes stay as they are now. */
export function restoreSnapshot(session: Session, snapshot: SessionSnapshot): void {
  const { tools } = session;
  // Snapshots only ever come from `snapshotOf`.
  const saved = <K extends ToolId>(id: K): ToolStates[K] => snapshot.get(id) as ToolStates[K];
  for (const id of WHOLE_STATES) {
    restoreWhole(tools, id, saved(id));
  }
  const { shapes, selectedId, draftPathId, imageSize } = saved('annotate');
  tools.annotate.store.update((state) => ({
    ...state,
    shapes,
    selectedId,
    draftPathId: draftPathId ?? null,
    imageSize,
    activeTool: draftPathId ? 'path' : state.activeTool,
  }));
  const redact = saved('redact');
  tools.redact.store.set({
    regions: redact.regions,
    selectedId: redact.selectedId,
    imageSize: redact.imageSize,
  });
  session.placements = snapshot.get(PLACEMENTS_KEY) as Placements;
}

function restoreWhole<K extends ToolId>(tools: Tools, id: K, state: ToolStates[K]): void {
  tools[id].store.update(() => state);
}

/** Drop every edit. The chosen drawing and redaction settings stay. */
export function resetSession(session: Session, ctx: UtilityContext): void {
  const { source, tools } = session;
  for (const id of WHOLE_STATES) {
    resetTool(tools, id, ctx);
  }
  const imageSize = { width: source.width, height: source.height };
  tools.annotate.store.set({ shapes: [], selectedId: null, draftPathId: null, imageSize });
  tools.redact.store.set({ regions: [], selectedId: null, imageSize });
  session.placements = initialPlacements(source, tools);
}

function resetTool<K extends ToolId>(tools: Tools, id: K, ctx: UtilityContext): void {
  restoreWhole(tools, id, tools[id].plugin.init(ctx));
}

/** Clear what only matters while a tool is open: the selection, an open path, an empty text box. */
export function tidyTool(tools: Tools, id: ToolId): void {
  if (id === 'redact') tools.redact.store.set({ selectedId: null });
  if (id !== 'annotate' && id !== 'sticker') return;
  tools.annotate.store.update((state) => ({
    ...state,
    shapes: visibleShapes(state),
    selectedId: null,
    draftPathId: null,
  }));
}
