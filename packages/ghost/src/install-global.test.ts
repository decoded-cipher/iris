/* @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { installGlobal } from './install-global.js';

interface Globals {
  iris?: { openEditor?: unknown; english?: { tools?: object } } | undefined;
  pintura?: { openDefaultEditor?: unknown } | undefined;
}
const globals = globalThis as Globals;

afterEach(() => {
  globals.iris = undefined;
  globals.pintura = undefined;
});

describe('installGlobal', () => {
  it('offers `iris.openEditor`, and the name Ghost calls', () => {
    installGlobal(globalThis);
    expect(typeof globals.iris?.openEditor).toBe('function');
    expect(typeof globals.pintura?.openDefaultEditor).toBe('function');
  });

  it('has every word of the editor', () => {
    installGlobal(globalThis);
    expect(globals.iris?.english?.tools).toMatchObject({ crop: 'Crop' });
  });

  it("does not overwrite an existing global (matches Ghost's short-circuit)", () => {
    const sentinel = { openDefaultEditor: () => undefined as never };
    globals.pintura = sentinel;
    installGlobal(globalThis);
    expect(globals.pintura).toBe(sentinel);
    expect(typeof globals.iris?.openEditor).toBe('function');
  });
});
