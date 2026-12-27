/**
 * Keeps the editor in the space above a phone's on-screen keyboard. Phones lay the keyboard over
 * the page and only shrink the visual viewport, so anything near the bottom would be hidden.
 */

/** Smaller changes are the browser's own bars coming and going. */
const MIN_KEYBOARD = 120;

export function keepAboveKeyboard(editor: HTMLElement): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};

  const fit = (): void => {
    // A zoomed page has a smaller visual viewport too.
    const zoomed = viewport.scale > 1.01;
    const covered = document.documentElement.clientHeight - viewport.height;
    const open = !zoomed && covered >= MIN_KEYBOARD;
    editor.classList.toggle('is-typing', open);
    editor.style.top = open ? `${viewport.offsetTop}px` : '';
    editor.style.bottom = open ? 'auto' : '';
    editor.style.height = open ? `${viewport.height}px` : '';
    const field = document.activeElement;
    if (open && field && editor.contains(field)) field.scrollIntoView({ block: 'nearest' });
  };

  viewport.addEventListener('resize', fit);
  viewport.addEventListener('scroll', fit);
  return () => {
    viewport.removeEventListener('resize', fit);
    viewport.removeEventListener('scroll', fit);
  };
}
