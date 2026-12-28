/** What each screen shows of the edits made in the tools that apply after it. */

import {
  boundingBoxOf,
  frameInsets,
  isOnFrame,
  type LaterEdits,
  moveShape,
  NO_INSETS,
  type Placement,
  paintFill,
  paintFrame,
  paintRedactRegion,
  paintShape,
  placementOf,
  type Rect,
  type Shape,
  type Size,
} from 'iris-editor-core';
import type { ScreenId } from './screens.js';
import { currentPlacements, type Session } from './session.js';
import { isUntouched, type OwnTool, usedOwnTools, visibleShapes } from './tools.js';

export function laterEdits(session: Session, id: ScreenId): LaterEdits | undefined {
  const { tools } = session;
  const own = usedOwnTools(tools);
  const drawn = !isUntouched(tools.annotate) || own.length > 0;
  switch (id) {
    case 'crop':
      return drawn ? drawingsOnWholePicture(session) : undefined;
    case 'filter':
    case 'finetune': {
      const redacted = !isUntouched(tools.redact);
      if (!drawn && !redacted && isUntouched(tools.fill) && isUntouched(tools.frame)) {
        return undefined;
      }
      const regions = tools.redact.store.get().regions;
      const { width, height } = currentPlacements(session.source, tools).picture.size;
      return {
        ...fillFrameAndDrawings(session),
        redact(ctx, canvas, scale) {
          for (const region of regions) {
            paintRedactRegion(ctx, canvas, region, { width, height }, scale);
          }
        },
      };
    }
    case 'redact':
      return drawn || !isUntouched(tools.fill) || !isUntouched(tools.frame)
        ? fillFrameAndDrawings(session)
        : undefined;
    case 'fill':
      return drawn || !isUntouched(tools.frame) ? frameAndDrawings(session) : undefined;
    case 'frame':
      return drawn ? drawingsOnLiveFrame(session) : undefined;
    case 'annotate':
    case 'sticker':
      return ownDrawings(session, own);
    case 'resize':
      return undefined;
    default: {
      const place = tools.custom.findIndex(({ plugin }) => plugin.id === id);
      return ownDrawings(
        session,
        own.filter((tool) => tools.custom.indexOf(tool) > place),
      );
    }
  }
}

/** The page's own tools, whose picture is the framed one. */
function paintOwn(ctx: CanvasRenderingContext2D, own: readonly OwnTool[], size: Size): void {
  for (const { plugin, store } of own) plugin.paint(ctx, store.get(), size);
}

function ownDrawings({ source, tools }: Session, own: readonly OwnTool[]): LaterEdits | undefined {
  if (own.length === 0) return undefined;
  const { size } = currentPlacements(source, tools).framed;
  return { margins: NO_INSETS, paint: (ctx) => paintOwn(ctx, own, size) };
}

function paintShapes(
  ctx: CanvasRenderingContext2D,
  shapes: readonly Shape[],
  { width, height }: Size,
  beyond?: Rect,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  if (beyond) ctx.rect(beyond.x, beyond.y, beyond.width, beyond.height);
  ctx.clip();
  for (const shape of shapes) paintShape(ctx, shape);
  ctx.restore();
}

function fillFrameAndDrawings(session: Session): LaterEdits {
  const { source, tools } = session;
  const { width, height } = currentPlacements(source, tools).picture.size;
  const rest = frameAndDrawings(session);
  return {
    margins: rest.margins,
    paint(ctx) {
      paintFill(ctx, tools.fill.store.get(), width, height);
      rest.paint(ctx);
    },
  };
}

/** Drawn over the cropped picture, whose corner is inside the frame. */
function frameAndDrawings({ source, tools }: Session): LaterEdits {
  const frame = tools.frame.store.get();
  const shapes = visibleShapes(tools.annotate.store.get());
  const { picture, framed } = currentPlacements(source, tools);
  const { width, height } = picture.size;
  return {
    margins: frameInsets(frame.presetId, width, height),
    paint(ctx) {
      paintFrame(ctx, frame, width, height);
      ctx.save();
      ctx.translate(-framed.inset.x, -framed.inset.y);
      paintShapes(ctx, shapes, framed.size);
      paintOwn(ctx, usedOwnTools(tools), framed.size);
      ctx.restore();
    },
  };
}

function drawingsOnLiveFrame(session: Session): LaterEdits {
  const shapesAt = movedShapes(session);
  return {
    margins: NO_INSETS,
    paint(ctx) {
      const { framed } = currentPlacements(session.source, session.tools);
      paintShapes(ctx, shapesAt(framed), framed.size);
      paintOwn(ctx, usedOwnTools(session.tools), framed.size);
    },
  };
}

/** The Crop screen shows the whole picture without its frame, turned as it is right now. */
function drawingsOnWholePicture(session: Session): LaterEdits {
  const { source, tools } = session;
  const shapesAt = movedShapes(session, ({ shape, placement }) => {
    const { x, y, width, height } = boundingBoxOf(shape);
    return !isOnFrame({ x: x + width / 2, y: y + height / 2 }, placement);
  });
  return {
    margins: NO_INSETS,
    paint(ctx) {
      const flip = tools.flip.store.get();
      const whole = placementOf({ source, flip, rotate: tools.rotate.store.get() });
      const { rect } = tools.crop.store.get();
      paintShapes(ctx, shapesAt(whole), whole.size, rect);
      // These follow the crop itself: a mark in the corner stays in the corner.
      const { inset, size } = currentPlacements(source, tools).framed;
      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.width, rect.height);
      ctx.clip();
      ctx.translate(rect.x - inset.x, rect.y - inset.y);
      paintOwn(ctx, usedOwnTools(tools), size);
      ctx.restore();
    },
  };
}

/** The drawings moved to a placement, remembered until it or they change. */
function movedShapes(
  session: Session,
  include: (item: { shape: Shape; placement: Placement }) => boolean = () => true,
): (to: Placement) => readonly Shape[] {
  let last: { key: string; from: readonly Shape[]; moved: readonly Shape[] } | undefined;
  return (to) => {
    const { shapes } = session.tools.annotate.store.get();
    const key = JSON.stringify(to);
    if (last?.key === key && last.from === shapes) return last.moved;
    const { placement } = session.placements.drawings;
    const moved = visibleShapes(session.tools.annotate.store.get())
      .filter((shape) => include({ shape, placement }))
      .map((shape) => moveShape(shape, placement, to));
    last = { key, from: shapes, moved };
    return moved;
  };
}
