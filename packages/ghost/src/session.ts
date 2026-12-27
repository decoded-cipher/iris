import {
  type AnnotateState,
  type CropState,
  type FinetuneState,
  type FlipState,
  type FrameState,
  type History,
  isFinetuneNoOp,
  isFlipNoOp,
  isFrameNoOp,
  isResizeNoOp,
  isRotateNoOp,
  type RedactState,
  type ResizeState,
  type RotateState,
  type SessionSnapshot,
  type SourceImage,
  type Store,
  type UtilityHandle,
  type UtilityId,
  type UtilityPlugin,
} from '@magicpages/kalotyp-core';
import type { ChainEntry } from './flip-placement.js';

export interface PluginSlot<TState extends object> {
  readonly id: UtilityId;
  readonly plugin: UtilityPlugin<TState>;
  readonly store: Store<TState>;
}

export interface SessionState {
  slots: Map<UtilityId, PluginSlot<object>>;
  sourceImage: SourceImage | undefined;
  sourceName: string | undefined;
  /** Original source File retained for the encoder's EXIF preservation path. */
  sourceFile: File | undefined;
  active: { id: UtilityId; handle: UtilityHandle } | undefined;
  statusElement: HTMLElement | undefined;
  history: History | undefined;
  committedChain: ChainEntry[];
  workingImage: SourceImage | undefined;
}

// The `History` class's `Map<UtilityId, unknown>` shape is reused for the
// chain entry by casting. Image bytes are not stored in the snapshot —
// the working image is recomputed by replaying the chain on the source.
export const CHAIN_SNAPSHOT_KEY = '__committedChain__' as UtilityId;

export function captureSnapshot(session: SessionState): SessionSnapshot {
  const snapshot = new Map<UtilityId, unknown>();
  for (const [id, slot] of session.slots) {
    snapshot.set(id, slot.store.get());
  }
  snapshot.set(CHAIN_SNAPSHOT_KEY, session.committedChain);
  return snapshot;
}

export function pluginStateIsNoOp(id: UtilityId, state: object): boolean {
  // Each branch is defensive: when a stub or partial state lacks the
  // expected shape we return `false` (treat as "has effect") so the
  // bake still runs. A false negative is an unnecessary identity bake;
  // a false positive would silently drop a user edit.
  switch (id) {
    case 'crop': {
      const s = state as Partial<CropState>;
      if (!s.rect || !s.imageSize) return false;
      return (
        s.rect.x === 0 &&
        s.rect.y === 0 &&
        s.rect.width === s.imageSize.width &&
        s.rect.height === s.imageSize.height
      );
    }
    case 'rotate': {
      const s = state as Partial<RotateState>;
      if (typeof s.quarterTurns !== 'number' || typeof s.freeAngle !== 'number') return false;
      return isRotateNoOp(s as RotateState);
    }
    case 'flip': {
      const s = state as Partial<FlipState>;
      if (typeof s.horizontal !== 'boolean' || typeof s.vertical !== 'boolean') return false;
      return isFlipNoOp(s as FlipState);
    }
    case 'finetune':
    case 'filter': {
      const s = state as FinetuneState | undefined;
      if (!s) return false;
      return isFinetuneNoOp(s);
    }
    case 'annotate':
    case 'sticker': {
      const shapes = (state as Partial<AnnotateState>).shapes;
      return Array.isArray(shapes) && shapes.length === 0;
    }
    case 'redact': {
      const regions = (state as Partial<RedactState>).regions;
      return Array.isArray(regions) && regions.length === 0;
    }
    case 'resize': {
      const s = state as Partial<ResizeState>;
      if (typeof s.scaleX !== 'number' || typeof s.scaleY !== 'number') return false;
      return isResizeNoOp(s as ResizeState);
    }
    case 'frame': {
      const s = state as Partial<FrameState>;
      if (!s.presetId) return false;
      return isFrameNoOp(s as FrameState);
    }
    default:
      return true;
  }
}
