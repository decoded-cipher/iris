import { type Placement, samePlacement } from './placement.js';

interface Origin<T> {
  /** The item as the user left it, and the placement it was in. */
  readonly item: T;
  readonly placement: Placement;
  /** What it became; anything else means the user has edited it since. */
  readonly moved: T;
}

/** The placement a list of items is in, and where each moved item came from. */
export interface Followed<T> {
  readonly placement: Placement;
  readonly origins: Readonly<Record<string, Origin<T>>>;
}

/**
 * Bring items to a new placement. Each one is moved from where the user last
 * left it, never from an earlier move, so nothing drifts or grows over time.
 */
export function followPlacement<T extends { readonly id: string }>(
  items: readonly T[],
  followed: Followed<T>,
  to: Placement,
  move: (item: T, from: Placement, to: Placement) => T,
): { readonly items: readonly T[]; readonly followed: Followed<T> } {
  if (samePlacement(followed.placement, to)) return { items, followed };
  const origins: Record<string, Origin<T>> = {};
  const moved = items.map((item) => {
    const known = followed.origins[item.id];
    const from =
      known && JSON.stringify(known.moved) === JSON.stringify(item)
        ? known
        : { item, placement: followed.placement };
    if (samePlacement(from.placement, to)) return from.item;
    const next = move(from.item, from.placement, to);
    origins[item.id] = { item: from.item, placement: from.placement, moved: next };
    return next;
  });
  return { items: moved, followed: { placement: to, origins } };
}
