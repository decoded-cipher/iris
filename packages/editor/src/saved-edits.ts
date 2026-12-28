/** The edits of a picture as data for the page to keep, and back again. */

import {
  EDITS_VERSION,
  mintRegionId,
  mintShapeId,
  reopenCrop,
  rotatedOutputSize,
  type SavedCrop,
  type SavedEdits,
  type SourceImage,
} from 'iris-editor-core';
import { currentPlacements, followPicture, type Session } from './session.js';
import {
  isUntouched,
  restoreTool,
  type ToolId,
  type Tools,
  usedOwnTools,
  visibleShapes,
} from './tools.js';

/** Tools whose state is saved as it is. */
const PLAIN = [
  'flip',
  'rotate',
  'filter',
  'finetune',
  'fill',
  'frame',
  'resize',
] as const satisfies readonly (ToolId & keyof SavedEdits)[];

type Draft = { -readonly [K in keyof SavedEdits]: SavedEdits[K] };

export function packEdits(session: Session): SavedEdits {
  // A crop still being dragged has not moved the drawings yet.
  followPicture(session);
  const { source, tools } = session;
  const edits: Draft = {
    version: 1,
    picture: { width: source.width, height: source.height },
  };
  for (const id of PLAIN) {
    if (!isUntouched(tools[id])) Object.assign(edits, { [id]: tools[id].store.get() });
  }
  const crop = packCrop(tools);
  if (crop) edits.crop = crop;
  const { regions } = tools.redact.store.get();
  if (regions.length > 0) edits.redact = regions.map(({ id: _, ...region }) => region);
  const shapes = visibleShapes(tools.annotate.store.get());
  if (shapes.length > 0) edits.annotate = shapes.map(({ id: _, ...shape }) => shape);
  const own = usedOwnTools(tools);
  if (own.length > 0) {
    edits.version = EDITS_VERSION;
    edits.custom = Object.fromEntries(own.map(({ plugin, store }) => [plugin.id, store.get()]));
  }
  return structuredClone(edits);
}

function packCrop(tools: Tools): SavedCrop | undefined {
  const { rect, aspectRatio, room, round } = tools.crop.store.get();
  if (isUntouched(tools.crop) && aspectRatio === undefined && !room) return undefined;
  return {
    ...rect,
    ...(aspectRatio === undefined ? {} : { ratio: aspectRatio }),
    ...(room ? { room } : {}),
    ...(round ? { round } : {}),
  };
}

/** Put saved edits into tools that have none yet. */
export function applyEdits(source: SourceImage, tools: Tools, edits: SavedEdits): void {
  for (const id of PLAIN) {
    const state = edits[id];
    if (state) restoreTool(tools[id], state);
  }
  const turned = rotatedOutputSize(source, tools.rotate.store.get());
  tools.crop.store.update((crop) => reopenCrop(crop, turned, edits.crop));

  const { picture, framed } = currentPlacements(source, tools);
  tools.redact.store.update((state) => {
    let { nextRegionNumber } = state;
    const regions = (edits.redact ?? []).map((region) => {
      const minted = mintRegionId({ ...state, nextRegionNumber });
      ({ nextRegionNumber } = minted);
      return { ...region, id: minted.id };
    });
    const { width, height } = picture.size;
    return { ...state, regions, nextRegionNumber, imageSize: { width, height } };
  });
  tools.annotate.store.update((state) => {
    let { nextShapeNumber } = state;
    const shapes = (edits.annotate ?? []).map((shape) => {
      const minted = mintShapeId({ ...state, nextShapeNumber });
      ({ nextShapeNumber } = minted);
      return { ...shape, id: minted.id };
    });
    const { width, height } = framed.size;
    return { ...state, shapes, nextShapeNumber, imageSize: { width, height } };
  });
  const custom = new Map(Object.entries(edits.custom ?? {}));
  for (const { plugin, store } of tools.custom) {
    const state = custom.get(plugin.id);
    if (state) store.update(() => state);
  }
}
