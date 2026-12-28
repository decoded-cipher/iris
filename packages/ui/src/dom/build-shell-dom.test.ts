import { describe, expect, it } from 'vitest';
import { createKit } from '../kit.js';
import { buildShellDom } from './build-shell-dom.js';

describe('buildShellDom', () => {
  it('produces an outer host element with the .iris-editor class', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.editor.classList.contains('iris-editor')).toBe(true);
  });

  it('mounts a layout root with the expected data-env tokens', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.root.classList.contains('iris-root')).toBe(true);
    const tokens = (dom.root.getAttribute('data-env') ?? '').split(/\s+/);
    expect(tokens).toContain('landscape');
    expect(tokens).toContain('has-navigation');
  });

  it('puts the Close button inside .iris-modal', () => {
    const dom = buildShellDom({ kit: createKit() });
    const match = dom.editor.querySelector('.iris-modal button[title="Close"]');
    expect(match).toBe(dom.closeButton);
  });

  it('gives the export button its full label, and a short one for phones', () => {
    const kit = createKit({ text: { editor: { save: 'Save and close' } } });
    const dom = buildShellDom({ kit });
    expect(dom.exportButton.classList.contains('iris-button-export')).toBe(true);
    expect(dom.exportButton.getAttribute('aria-label')).toBe('Save and close');
    expect(dom.exportButton.querySelector('.iris-export-label')?.textContent).toBe(
      'Save and close',
    );
    expect(dom.exportButton.querySelector('svg')).not.toBeNull();
  });

  it('emits the layout containers under the iris-root', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.editor.querySelector('.iris-root > .iris-main')).not.toBeNull();
    expect(dom.editor.querySelector('.iris-root .iris-stage')).not.toBeNull();
    expect(dom.editor.querySelector('.iris-root > .iris-nav-tools')).not.toBeNull();
    expect(dom.editor.querySelector('.iris-util-main')).not.toBeNull();
    expect(dom.editor.querySelector('.iris-root > .iris-top-bar')).not.toBeNull();
  });

  it('puts the top bar first, then the tool rail, then the image, so Tab follows the layout', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(Array.from(dom.root.children).map((el) => el.classList[0])).toEqual([
      'iris-top-bar',
      'iris-nav-tools',
      'iris-main',
    ]);
    expect(dom.barStart.firstElementChild).toBe(dom.closeButton);
  });

  it('labels the dialog with a hidden heading via aria-labelledby', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.editor.getAttribute('role')).toBe('dialog');
    expect(dom.editor.getAttribute('aria-modal')).toBe('true');
    const labelledBy = dom.editor.getAttribute('aria-labelledby');
    expect(labelledBy).toBe(dom.titleId);
    const title = dom.editor.querySelector(`#${dom.titleId}`);
    expect(title?.textContent).toBe('Image editor');
  });

  it('mounts a polite live region for one-shot announcements', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.liveRegion.getAttribute('aria-live')).toBe('polite');
    expect(dom.liveRegion.getAttribute('aria-atomic')).toBe('true');
    // The live region lives inside the dialog so screen readers read it
    // without leaving the dialog landmark.
    expect(dom.editor.contains(dom.liveRegion)).toBe(true);
  });

  it('marks the util-main slot as a tabpanel', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.utilMain.getAttribute('role')).toBe('tabpanel');
    expect(dom.utilMain.id).toMatch(/-panel$/);
  });

  it('gives the stage a region role with a meaningful label', () => {
    const dom = buildShellDom({ kit: createKit() });
    expect(dom.stage.getAttribute('role')).toBe('region');
    expect(dom.stage.getAttribute('aria-label')).toBe('Image preview');
  });

  it('gives sequential editor instances unique title ids', () => {
    const a = buildShellDom({ kit: createKit() });
    const b = buildShellDom({ kit: createKit() });
    expect(a.titleId).not.toBe(b.titleId);
  });

  it('announces that the gear opens a panel', () => {
    const { settingsButton } = buildShellDom({ kit: createKit() });
    expect(settingsButton.getAttribute('aria-haspopup')).toBe('dialog');
    expect(settingsButton.getAttribute('aria-expanded')).toBe('false');
  });
});
