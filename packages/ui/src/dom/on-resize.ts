/** Run `callback` whenever one of the elements changes size, and once at the start. */
export function onResize(callback: () => void, ...elements: Element[]): () => void {
  callback();
  if (typeof ResizeObserver === 'undefined') return () => {};
  const observer = new ResizeObserver(callback);
  for (const element of elements) observer.observe(element);
  return () => observer.disconnect();
}
