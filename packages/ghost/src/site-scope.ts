/**
 * The Ghost site a picture belongs to, so two sites on one address (`/site-a/`,
 * `/site-b/`) keep separate preferences and stickers. Ghost serves pictures at
 * `<site>/content/images/...`; for anything else it is the address's origin.
 */
export function getSiteScope(srcOption: unknown): string {
  if (typeof srcOption === 'string') {
    try {
      const url = new URL(srcOption);
      const path = url.pathname;
      const contentIdx = path.indexOf('/content/');
      const root = contentIdx === -1 ? '' : path.slice(0, contentIdx);
      return `${url.origin}${root}`;
    } catch {
      // Fall through.
    }
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return 'default';
}
