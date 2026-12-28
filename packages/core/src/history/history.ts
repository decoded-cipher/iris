import type { UtilityId } from '../plugins/utility.js';

/**
 * Immutable snapshot of every registered plugin's state at a single moment.
 * `History` deep-clones on capture so live store writes cannot bleed in.
 */
export type SessionSnapshot = ReadonlyMap<UtilityId, unknown>;

export const HISTORY_MAX_ENTRIES = 50;

export interface UndoResult {
  readonly snapshot: SessionSnapshot;
  /** The tool the undone or redone step was made in. */
  readonly tool: UtilityId | undefined;
}

export interface CommitOptions {
  /** The tool the step was made in. */
  readonly tool?: UtilityId | undefined;
  /** Steps in a row with the same name become one. */
  readonly merge?: string | undefined;
}

interface Entry {
  readonly snapshot: SessionSnapshot;
  /** The tool used for the step between this snapshot and the next. */
  readonly tool: UtilityId | undefined;
}

/** The part of a tool's state that counts as an edit. The rest, such as the selection, never adds a step. */
export type EditsOf = (id: UtilityId, state: unknown) => unknown;

/** Editor-wide undo/redo store using a snapshot stack. State-only; the editor decides when to commit. */
export class History {
  private shadow: SessionSnapshot;
  private shadowKey: string;
  private readonly firstKey: string;
  private undoStack: Entry[] = [];
  private redoStack: Entry[] = [];
  private lastMerge: string | undefined;

  constructor(
    initial: SessionSnapshot,
    private readonly editsOf: EditsOf = (_id, state) => state,
  ) {
    this.shadow = structuredClone(initial);
    this.shadowKey = this.keyOf(initial);
    this.firstKey = this.shadowKey;
  }

  /** Record a step, and return whether an edit changed. If none did, redo is kept. */
  commit(current: SessionSnapshot, { tool, merge }: CommitOptions = {}): boolean {
    const key = this.keyOf(current);
    if (key === this.shadowKey) return false;
    if (merge === undefined || merge !== this.lastMerge) {
      this.push(this.undoStack, { snapshot: this.shadow, tool });
    }
    this.lastMerge = merge;
    this.redoStack.length = 0;
    this.shadow = structuredClone(current);
    this.shadowKey = key;
    return true;
  }

  /** Whether the edits are other than at the start. */
  isChanged(current: SessionSnapshot): boolean {
    return this.keyOf(current) !== this.firstKey;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Go back a step; `current` can be redone. Returns null if there is none. */
  undo(current: SessionSnapshot): UndoResult | null {
    return this.step(this.undoStack, this.redoStack, current);
  }

  /** Go forward a step. Returns null if there is none. */
  redo(current: SessionSnapshot): UndoResult | null {
    return this.step(this.redoStack, this.undoStack, current);
  }

  /** Test/debug helpers; not part of the editor's runtime API. */
  size(): { undo: number; redo: number } {
    return { undo: this.undoStack.length, redo: this.redoStack.length };
  }

  private step(from: Entry[], to: Entry[], current: SessionSnapshot): UndoResult | null {
    const entry = from.pop();
    if (!entry) return null;
    this.push(to, { snapshot: structuredClone(current), tool: entry.tool });
    this.shadow = entry.snapshot;
    this.shadowKey = this.keyOf(entry.snapshot);
    this.lastMerge = undefined;
    return entry;
  }

  private push(stack: Entry[], entry: Entry): void {
    stack.push(entry);
    if (stack.length > HISTORY_MAX_ENTRIES) stack.shift();
  }

  private keyOf(snapshot: SessionSnapshot): string {
    const edits = [...snapshot].map(([id, state]) => [id, this.editsOf(id, state)]);
    return stableJson(edits);
  }
}

/** Key-sorted JSON for structural equality regardless of insertion order. */
function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        sorted[k] = (v as Record<string, unknown>)[k];
      }
      return sorted;
    }
    return v;
  });
}
