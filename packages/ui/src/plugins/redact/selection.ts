/** The outline, corner dots and turning knob of the selected area. */

import {
  centerOf,
  normalizeAngle,
  type Point,
  type RedactRegion,
  replaceRedactRegion,
  selectedRedactRegionOf,
  type Viewport,
} from 'iris-editor-core';
import {
  buildBoxHandles,
  CORNERS,
  rotationToward,
  type SelectedBox,
} from '../../dom/box-handles.js';
import type { DragHandlers } from '../../dom/pointer-drag.js';
import type { Kit } from '../../kit.js';
import { resizeBoxFromCorner } from '../annotate/uniform-resize.js';
import type { RedactContext } from './press.js';

export interface RedactSelection {
  update(region: RedactRegion | null, viewport: Viewport): void;
  destroy(): void;
}

export function buildRedactSelection(
  kit: Kit,
  host: HTMLElement,
  ctx: RedactContext,
): RedactSelection {
  function edit(
    change: (initial: RedactRegion, image: Point, shiftKey: boolean) => RedactRegion,
  ): DragHandlers | null {
    const initial = selectedRedactRegionOf(ctx.store.get());
    if (!initial) return null;
    let moved = false;
    return {
      onMove(point) {
        moved = true;
        const next = change(initial, ctx.toImageSpace(point), point.shiftKey);
        ctx.store.update((current) => replaceRedactRegion(current, next));
      },
      onCommit() {
        if (moved) ctx.commit();
      },
      onCancel: () => ctx.store.update((current) => replaceRedactRegion(current, initial)),
    };
  }
  const handles = buildBoxHandles({
    kit,
    host,
    onCorner: (corner) => edit((region, image) => resizeBoxFromCorner(region, corner, image)),
    onRotate: () =>
      edit((region, image, shiftKey) => {
        const step = shiftKey ? 15 : 1;
        const angle = Math.round(rotationToward(centerOf(region), image) / step) * step;
        return { ...region, rotation: normalizeAngle(angle) };
      }),
  });
  return {
    update: (region, viewport) => handles.update(region ? selectedBoxOf(region) : null, viewport),
    destroy: () => handles.destroy(),
  };
}

export function selectedBoxOf(region: RedactRegion): SelectedBox {
  return { box: region, rotation: region.rotation ?? 0, corners: CORNERS, turns: true };
}
