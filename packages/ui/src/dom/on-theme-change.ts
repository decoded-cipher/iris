/** Call back when the editor turns light or dark, for what is painted in the theme's colours. */
export function onThemeChange(inside: Element, callback: () => void): () => void {
  const observer = new MutationObserver(callback);
  const editor = inside.closest('.iris-editor');
  if (editor) observer.observe(editor, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
