export interface FillState {
  /** CSS hex colour behind the see-through parts of the picture; null leaves them see-through. */
  readonly color: string | null;
}

export function initialFillState(): FillState {
  return { color: null };
}

export function isFillNoOp({ color }: FillState): boolean {
  return color === null;
}
