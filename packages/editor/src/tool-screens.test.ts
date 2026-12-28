/* @vitest-environment jsdom */
import type { MountTool } from 'iris-editor-core';
import { createKit } from 'iris-editor-ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openEditor } from './editor.js';
import { makeStubDeps, sourceFile } from './stub-dependencies.js';
import type { EditorInstance } from './types.js';

const mount: MountTool<object> = () => ({ destroy: () => {} });
const host = { kit: createKit(), panelHost: document.body };

describe('tools whose code is loaded when they open', () => {
  let editor: EditorInstance;
  afterEach(() => editor.destroy());

  async function open(load: () => Promise<MountTool<object>>): Promise<void> {
    const base = makeStubDeps();
    editor = openEditor(
      { src: sourceFile },
      {
        ...base,
        createFramePlugin: () => ({ ...base.createFramePlugin(host), load }),
      },
    );
    await new Promise((resolve) => editor.on('load', resolve));
  }

  const button = (id: string): HTMLButtonElement | null =>
    document.querySelector(`.iris-util-nav-button[data-utility-id="${id}"]`);
  const openTool = (): string | undefined =>
    document.querySelector<HTMLElement>('.iris-util-nav-button[aria-selected="true"]')?.dataset
      .utilityId;
  const alert = (): string => document.querySelector('[role="alert"]')?.textContent ?? '';

  it('keeps the old tool until the new one is there, and loads it once', async () => {
    let arrive: (mount: MountTool<object>) => void = () => {};
    const load = vi.fn(
      () =>
        new Promise<MountTool<object>>((resolve) => {
          arrive = resolve;
        }),
    );
    await open(load);
    button('frame')?.click();
    expect(openTool()).toBe('crop');
    expect(button('frame')?.getAttribute('aria-busy')).toBe('true');
    // Nothing waits for it.
    await editor.reset();
    arrive(mount);
    await vi.waitFor(() => expect(openTool()).toBe('frame'));
    expect(button('frame')?.getAttribute('aria-busy')).toBe('false');
    button('crop')?.click();
    await vi.waitFor(() => expect(openTool()).toBe('crop'));
    button('frame')?.click();
    await vi.waitFor(() => expect(openTool()).toBe('frame'));
    expect(load).toHaveBeenCalledOnce();
  });

  it('opens the tool picked last, whichever arrives first', async () => {
    let arrive: (mount: MountTool<object>) => void = () => {};
    await open(
      () =>
        new Promise((resolve) => {
          arrive = resolve;
        }),
    );
    button('frame')?.click();
    button('fill')?.click();
    await vi.waitFor(() => expect(openTool()).toBe('fill'));
    arrive(mount);
    await new Promise((resolve) => setTimeout(resolve));
    expect(openTool()).toBe('fill');
    expect(button('frame')?.getAttribute('aria-busy')).toBe('false');
  });

  it('says when a tool can’t be loaded, stays where it was, and tries again', async () => {
    const load = vi.fn(async () => mount);
    load.mockRejectedValueOnce(new Error('Failed to fetch'));
    await open(load);
    button('frame')?.click();
    await vi.waitFor(() => expect(alert()).toContain('The tool couldn’t be loaded'));
    expect(openTool()).toBe('crop');
    button('frame')?.click();
    await vi.waitFor(() => expect(openTool()).toBe('frame'));
  });

  it('closes while a tool loads', async () => {
    let arrive: (mount: MountTool<object>) => void = () => {};
    const onMount = vi.fn(mount);
    await open(
      () =>
        new Promise((resolve) => {
          arrive = resolve;
        }),
    );
    button('frame')?.click();
    editor.destroy();
    arrive(onMount);
    await new Promise((resolve) => setTimeout(resolve));
    expect(onMount).not.toHaveBeenCalled();
    expect(document.querySelector('.iris-editor')).toBeNull();
  });

  it('opens on the new picture when another one was loaded meanwhile', async () => {
    let arrive: (mount: MountTool<object>) => void = () => {};
    const onMount = vi.fn(mount);
    await open(
      () =>
        new Promise((resolve) => {
          arrive = resolve;
        }),
    );
    button('frame')?.click();
    await editor.load(sourceFile);
    expect(openTool()).toBe('crop');
    arrive(onMount);
    await vi.waitFor(() => expect(openTool()).toBe('frame'));
    expect(onMount).toHaveBeenCalledOnce();
  });

  it('opens no picture without its first tool', async () => {
    const base = makeStubDeps();
    const crop = base.createCropPlugin({
      ...host,
      toolbarHost: document.body,
      presets: [],
      presetFilter: undefined,
    });
    const load = vi.fn(crop.load);
    load.mockRejectedValueOnce(new Error('Failed to fetch'));
    editor = openEditor(
      { src: sourceFile },
      { ...base, createCropPlugin: () => ({ ...crop, load }) },
    );
    const failed = await new Promise((resolve) => editor.on('loaderror', resolve));
    expect(failed).toMatchObject({ message: expect.stringContaining('couldn’t be loaded') });
    await editor.load(sourceFile);
    expect(openTool()).toBe('crop');
  });
});
