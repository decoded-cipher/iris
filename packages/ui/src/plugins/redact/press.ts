/** What a press on the picture does: pick or move a hidden area, or draw a new one. */

import {
  addRegion,
  centerOf,
  deleteRedactRegion,
  mintRegionId,
  type Point,
  type RedactRegion,
  type RedactState,
  replaceRedactRegion,
  rotateAbout,
  type Store,
  selectRedactRegion,
} from 'iris-editor-core';
import { type DragHandlers, pickReach } from '../../dom/pointer-drag.js';
import { CLICK_SLOP } from '../annotate/tools.js';

/** Display size of an area placed with a click. */
const CLICKED = { width: 80, height: 48 };

export interface RedactContext {
  readonly store: Store<RedactState>;
  toImageSpace(point: { clientX: number; clientY: number }): Point;
  /** Display pixels per image pixel. */
  getScale(): number;
  commit(): void;
}

export function buildRedactPress(ctx: RedactContext): (event: PointerEvent) => DragHandlers {
  const { store } = ctx;
  const onScreen = (pixels: number): number => pixels / (ctx.getScale() || 1);
  const put = (region: RedactRegion): void =>
    store.update((current) => replaceRedactRegion(current, region));

  /** Passes on the distance moved, once it is more than a click. */
  function drag(
    event: PointerEvent,
    onMove: (by: Point, shiftKey: boolean) => void,
    onCommit: (dragged: boolean) => void,
    onCancel: () => void,
  ): DragHandlers {
    const start = ctx.toImageSpace(event);
    let dragged = false;
    return {
      onMove(point) {
        const here = ctx.toImageSpace(point);
        const by = { x: here.x - start.x, y: here.y - start.y };
        dragged ||= Math.hypot(by.x, by.y) >= onScreen(CLICK_SLOP);
        if (dragged) onMove(by, point.shiftKey);
      },
      onCommit: () => onCommit(dragged),
      onCancel,
    };
  }

  function startMove(event: PointerEvent, region: RedactRegion): DragHandlers {
    return drag(
      event,
      ({ x, y }) => put({ ...region, x: region.x + x, y: region.y + y }),
      (dragged) => {
        if (dragged) ctx.commit();
      },
      () => put(region),
    );
  }

  return (event) => {
    const state = store.get();
    const start = ctx.toImageSpace(event);
    const reach = onScreen(pickReach(event));
    const under = regionAt(state, start, reach);
    if (under) {
      store.update((current) => selectRedactRegion(current, under.id));
      return startMove(event, under);
    }
    const hadSelection = state.selectedId !== null;
    if (hadSelection) store.update((current) => selectRedactRegion(current, null));

    const { id, nextRegionNumber } = mintRegionId(state);
    const { currentMode: mode, currentColor: color } = state;
    const size = { width: onScreen(CLICKED.width), height: onScreen(CLICKED.height) };
    const created: RedactRegion = { id, ...start, ...size, mode, color };
    const add = (region: RedactRegion): void =>
      store.update((current) => ({ ...addRegion(current, region), nextRegionNumber }));
    let added = false;
    return drag(
      event,
      (by, square) => {
        const region = { ...created, ...spanned(start, by, square) };
        if (added) put(region);
        else add(region);
        added = true;
      },
      (dragged) => {
        if (!dragged) {
          // The first click beside a selected area only lets go of it.
          if (hadSelection) return;
          add(created);
        }
        ctx.commit();
      },
      () => {
        if (added) store.update((current) => deleteRedactRegion(current, id));
      },
    );
  };
}

function spanned(
  start: Point,
  by: Point,
  square: boolean,
): Omit<RedactRegion, 'id' | 'mode' | 'color'> {
  const side = Math.max(Math.abs(by.x), Math.abs(by.y));
  const width = Math.max(1, square ? side : Math.abs(by.x));
  const height = Math.max(1, square ? side : Math.abs(by.y));
  return {
    x: by.x < 0 ? start.x - width : start.x,
    y: by.y < 0 ? start.y - height : start.y,
    width,
    height,
  };
}

/** The selected area first, then the one on top. */
function regionAt(state: RedactState, point: Point, reach: number): RedactRegion | undefined {
  const { regions, selectedId } = state;
  const selected = regions.filter(({ id }) => id === selectedId);
  return [...regions, ...selected].reverse().find((region) => {
    const { x, y } = rotateAbout(point, centerOf(region), -(region.rotation ?? 0));
    return (
      x >= region.x - reach &&
      x <= region.x + region.width + reach &&
      y >= region.y - reach &&
      y <= region.y + region.height + reach
    );
  });
}
