/* @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { installGlobal } from './install-global.js';

interface Globals {
  iris?: { openEditor?: unknown } | undefined;
  pintura?: { openDefaultEditor?: unknown } | undefined;
}
const globals = globalThis as Globals;

afterEach(() => {
  globals.iris = undefined;
  globals.pintura = undefined;
});

describe('installGlobal', () => {
  it('opens the same editor as `iris.openEditor` and by the name Ghost calls', () => {
    installGlobal(globalThis);
    expect(typeof globals.iris?.openEditor).toBe('function');
    expect(globals.pintura?.openDefaultEditor).toBe(globals.iris?.openEditor);
  });

  it("does not overwrite an existing global (matches Ghost's short-circuit)", () => {
    const sentinel = { openDefaultEditor: () => undefined as never };
    globals.pintura = sentinel;
    installGlobal(globalThis);
    expect(globals.pintura).toBe(sentinel);
    expect(typeof globals.iris?.openEditor).toBe('function');
  });
});
