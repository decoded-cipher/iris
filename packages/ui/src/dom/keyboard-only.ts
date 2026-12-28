/** Mark a control that pointer users don't need: it stays out of sight until Tab reaches it. */
export function keyboardOnly<T extends HTMLElement>(element: T): T {
  element.classList.add('iris-keyboard-only');
  return element;
}
