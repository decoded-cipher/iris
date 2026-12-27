/** Open panels and menus, the newest last. Only the one on top listens to keys. */
const open: HTMLElement[] = [];

export function pushOverlay(overlay: HTMLElement): void {
  open.push(overlay);
}

export function removeOverlay(overlay: HTMLElement): void {
  const index = open.indexOf(overlay);
  if (index !== -1) open.splice(index, 1);
}

export function isTopOverlay(overlay: HTMLElement): boolean {
  // An editor can close with a menu still open.
  while (open.length > 0 && !open.at(-1)?.isConnected) open.pop();
  return open.at(-1) === overlay;
}
