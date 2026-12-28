/* @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { getSiteScope } from './site-scope.js';

describe('getSiteScope', () => {
  it('extracts origin + content-root prefix from a Ghost content URL', () => {
    const src = 'https://www.example.com/content/images/2026/01/photo.jpg';
    expect(getSiteScope(src)).toBe('https://www.example.com');
  });

  it('preserves a non-root content path prefix', () => {
    const src = 'https://example.com/blog/content/images/photo.jpg';
    expect(getSiteScope(src)).toBe('https://example.com/blog');
  });

  it('handles a URL without /content/ by using just the origin', () => {
    const src = 'https://example.com/some/other/photo.jpg';
    expect(getSiteScope(src)).toBe('https://example.com');
  });

  it('falls back to window.location.origin for a Blob src', () => {
    const blob = new Blob([], { type: 'image/png' });
    expect(getSiteScope(blob)).toBe(window.location.origin);
  });

  it('returns a stable scope when given garbage', () => {
    expect(typeof getSiteScope(null)).toBe('string');
    expect(typeof getSiteScope(undefined)).toBe('string');
    expect(typeof getSiteScope({})).toBe('string');
  });
});
