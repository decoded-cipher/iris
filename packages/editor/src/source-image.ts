import { EditorError } from 'iris-editor-core';
import type { EditorOptions, PictureSource } from './types.js';

export interface SourceOptions {
  readonly fetch?: EditorOptions['fetch'];
  readonly signal?: AbortSignal;
}

/**
 * Resolve any source input into a `File`. A `File` (not a `Blob`), so the
 * saved picture keeps a sensible name.
 */
export async function sourceToFile(src: PictureSource, options: SourceOptions = {}): Promise<File> {
  if (src instanceof File && src.type.startsWith('image/')) return src;
  if (typeof src === 'string') return fetchUrlAsFile(src, options);
  const type = await imageTypeOf(src);
  return new File([src], src instanceof File ? src.name : inferFileName('', type), { type });
}

async function fetchUrlAsFile(
  src: string,
  { fetch = (url, init) => window.fetch(url, init), signal }: SourceOptions,
): Promise<File> {
  const url = new URL(
    src,
    typeof window !== 'undefined' ? window.location.href : 'http://localhost',
  );
  const blob = await download().catch((cause: unknown) => {
    if (signal?.aborted) throw cause;
    throw new EditorError('download', 'The picture couldn’t be downloaded.', {}, { cause });
  });
  const type = await imageTypeOf(blob);
  return new File([blob], inferFileName(url.pathname, type), { type });

  async function download(): Promise<Blob> {
    const response = await fetch(url.href, {
      credentials: 'omit',
      mode: 'cors',
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return response.blob();
  }
}

/** Some storage serves pictures without a type, or with a wrong one; their first bytes tell. */
async function imageTypeOf(blob: Blob): Promise<string> {
  if (blob.type.startsWith('image/')) return blob.type;
  // An SVG can start with a long list of entities.
  const head = String.fromCharCode(...new Uint8Array(await blob.slice(0, 4096).arrayBuffer()));
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('GIF8')) return 'image/gif';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'image/webp';
  if (head.slice(4, 8) === 'ftyp' && head.slice(8, 32).includes('avif')) return 'image/avif';
  if (/<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return 'image/png';
}

function inferFileName(pathname: string, mime: string): string {
  const last = pathname.split('/').pop();
  if (last && /\.[a-z0-9]{2,5}$/i.test(last)) return last;
  const ext = mime.slice('image/'.length).replace('+xml', '');
  return `iris-image.${ext}`;
}
