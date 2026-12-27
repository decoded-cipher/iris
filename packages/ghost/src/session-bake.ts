/**
 * Turns the open tab's edits into chain entries. Tab switches and Save both go
 * through `bakePending`, so what Save writes is what a tab switch would show.
 */

import type {
  AnnotateState,
  ChainLink,
  EditorEvents,
  EventBus,
  SourceImage,
  UtilityContext,
  UtilityId,
  ViewportController,
} from '@magicpages/kalotyp-core';
import { type ChainEntry, canvasMeasureLine, chainWithReadableFlip } from './flip-placement.js';
import { pluginStateIsNoOp, type SessionState } from './session.js';

export type RunChain = (links: readonly ChainLink[], source: SourceImage) => Promise<SourceImage>;

/** Slots a tab edits, in the order they apply to the image. */
export function slotsEditedBy(tab: UtilityId): readonly UtilityId[] {
  switch (tab) {
    case 'crop':
      return ['flip', 'rotate', 'crop'];
    case 'filter':
      // Filter writes to the finetune store and has no bake of its own.
      return ['finetune'];
    default:
      return [tab];
  }
}

/** The tab a slot is edited from. */
export function tabFor(slot: UtilityId): UtilityId {
  return slot === 'flip' || slot === 'rotate' ? 'crop' : slot;
}

export function hasPendingEdits(session: SessionState): boolean {
  return pendingSlots(session).length > 0;
}

function pendingSlots(session: SessionState): UtilityId[] {
  if (!session.active) return [];
  return slotsEditedBy(session.active.id).filter((id) => {
    const slot = session.slots.get(id);
    return slot !== undefined && !pluginStateIsNoOp(id, slot.store.get());
  });
}

export interface PendingBake {
  readonly image: SourceImage;
  readonly chain: ChainEntry[];
  readonly slots: readonly UtilityId[];
}

/** Bake the open tab's edits without touching the session. */
export async function bakePending(
  session: SessionState,
  run: RunChain,
): Promise<PendingBake | null> {
  const source = session.sourceImage;
  if (!source) return null;
  let image = session.workingImage ?? source;
  let chain = session.committedChain.slice();
  const slots = pendingSlots(session);
  for (const id of slots) {
    const slot = session.slots.get(id);
    if (!slot) continue;
    const state = structuredClone(slot.store.get());
    // A flip moves in front of text, emoji and stickers so they stay readable.
    const reordered =
      id === 'flip' ? chainWithReadableFlip(chain, state, canvasMeasureLine()) : null;
    if (reordered) {
      chain = reordered;
      image = await runEntries(session, run, chain, source);
    } else {
      chain.push({ id, state, inputSize: { width: image.width, height: image.height } });
      image = await slot.plugin.bake(state, image);
    }
  }
  return { image, chain, slots };
}

/** Bake the open tab's edits into the working image and clear them from their stores. */
export async function commitPending(
  session: SessionState,
  run: RunChain,
  bus: EventBus<EditorEvents>,
  viewport: ViewportController,
): Promise<void> {
  const pending = await bakePending(session, run);
  if (!pending || pending.slots.length === 0) return;
  session.committedChain = pending.chain;
  session.workingImage = pending.image;
  const ctx = { source: pending.image, bus, viewport };
  for (const id of pending.slots) resetSlot(session, id, ctx);
  refitIdleSlots(session, ctx);
}

/** Drop every edit and go back to the original image. */
export function revertSession(
  session: SessionState,
  bus: EventBus<EditorEvents>,
  viewport: ViewportController,
): void {
  if (!session.sourceImage) return;
  session.committedChain = [];
  session.workingImage = session.sourceImage;
  const ctx = { source: session.sourceImage, bus, viewport };
  for (const id of session.slots.keys()) {
    // Filter and Sticker share a store with Finetune and Annotate.
    if (id !== 'filter' && id !== 'sticker') resetSlot(session, id, ctx);
  }
}

export async function runEntries(
  session: SessionState,
  run: RunChain,
  entries: readonly ChainEntry[],
  source: SourceImage,
): Promise<SourceImage> {
  const links: ChainLink[] = [];
  for (const entry of entries) {
    const slot = session.slots.get(entry.id);
    if (slot) links.push({ id: entry.id, plugin: slot.plugin, state: entry.state });
  }
  return links.length === 0 ? source : run(links, source);
}

function resetSlot(session: SessionState, id: UtilityId, ctx: UtilityContext): void {
  const slot = session.slots.get(id);
  if (!slot) return;
  const fresh = slot.plugin.init(ctx);
  if (id === 'annotate' || id === 'sticker') {
    // Keep the chosen colour, width and font.
    const { currentStyle } = slot.store.get() as AnnotateState; // both ids hold AnnotateState
    slot.store.update(() => ({ ...fresh, currentStyle }));
    return;
  }
  slot.store.update(() => fresh);
}

/** Crop, annotate and redact remember the image size; refit the ones with no edits of their own. */
function refitIdleSlots(session: SessionState, ctx: UtilityContext): void {
  const { width, height } = ctx.source;
  for (const id of ['crop', 'annotate', 'redact'] as const) {
    const slot = session.slots.get(id);
    if (!slot || !pluginStateIsNoOp(id, slot.store.get())) continue;
    if (id === 'crop') resetSlot(session, id, ctx);
    else slot.store.update((state) => ({ ...state, imageSize: { width, height } }));
  }
}
