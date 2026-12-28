/** Colours the comments and the quoted parts of code. Enough for short examples. */

const TOKENS =
  /(?<note>\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)(?:\/\/|#(?= )).*$)|"[^"\n]*"|'[^'\n]*'|`[^`]*`/gm;

export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function highlight(code: string): string {
  let html = '';
  let at = 0;
  for (const match of code.matchAll(TOKENS)) {
    const kind = match.groups?.note ? 'code-note' : 'code-text';
    html += escapeHtml(code.slice(at, match.index));
    html += `<span class="${kind}">${escapeHtml(match[0])}</span>`;
    at = match.index + match[0].length;
  }
  return html + escapeHtml(code.slice(at));
}
