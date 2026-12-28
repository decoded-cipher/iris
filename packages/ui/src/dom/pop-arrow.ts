/** Between a list or pop-up and its button; the arrow is in it. */
export const POP_GAP = 13;

/**
 * Point a small arrow from `surface` at its button; `center` is the button's middle,
 * from the overlay's left edge. `data-side` on the surface says which side it opened.
 */
export function placeArrow(surface: HTMLElement, center: number): void {
  const overlay = surface.parentElement;
  if (!overlay) return;
  let arrow = overlay.querySelector<HTMLElement>(':scope > .iris-pop-arrow');
  if (!arrow) {
    arrow = document.createElement('div');
    arrow.className = 'iris-pop-arrow';
    overlay.appendChild(arrow);
  }
  const above = surface.dataset.side === 'above';
  arrow.dataset.side = above ? 'above' : 'below';
  arrow.style.left = `${center}px`;
  // One pixel over the surface's border.
  const top = above ? surface.offsetTop + surface.offsetHeight - 1 : surface.offsetTop - 6;
  arrow.style.top = `${top}px`;
}
