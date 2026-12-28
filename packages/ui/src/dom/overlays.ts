/** Open panels and menus, the newest last. In each editor only the top one listens to keys. */

interface OpenOverlay {
  readonly element: HTMLElement;
  readonly editor: Element | null;
  /** The page outside its editor was pressed. */
  readonly onPressOutside: () => void;
}

let open: OpenOverlay[] = [];

/** An editor can close with a menu still open. */
function dropClosed(): void {
  for (const { element } of open) if (!element.isConnected) removeOverlay(element);
}

function onPointerDown(event: PointerEvent): void {
  dropClosed();
  const target = event.target;
  for (const { editor, onPressOutside } of [...open].reverse()) {
    if (editor && !(target instanceof Node && editor.contains(target))) onPressOutside();
  }
}

export function pushOverlay(element: HTMLElement, onPressOutside: () => void): void {
  if (open.length === 0) document.addEventListener('pointerdown', onPointerDown, true);
  open.push({ element, editor: element.closest('.iris-editor'), onPressOutside });
}

export function removeOverlay(element: HTMLElement): void {
  if (open.length === 0) return;
  open = open.filter((overlay) => overlay.element !== element);
  if (open.length === 0) document.removeEventListener('pointerdown', onPointerDown, true);
}

export function isTopOverlay(element: HTMLElement): boolean {
  dropClosed();
  const editor = element.closest('.iris-editor');
  return open.filter((overlay) => overlay.editor === editor).at(-1)?.element === element;
}
