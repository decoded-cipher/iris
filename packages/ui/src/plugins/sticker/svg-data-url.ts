/** SVG markup → `data:` URL. Percent-encoding beats base64 on size for SVG text. */
export function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup.trim())}`;
}
