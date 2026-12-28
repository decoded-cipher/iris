/** `<iris-editor>`: the editor as an element, for pages and frameworks that work with HTML. */

import type { SavedEdits } from 'iris-editor-core';
import { openEditor } from './editor.js';
import type {
  ChangeEvent,
  EditorErrorEvent,
  EditorInstance,
  EditorOptions,
  LoadEvent,
  PictureSource,
  ProcessEvent,
} from './types.js';

/** The element has the picture, and only a full-screen editor closes itself. */
export type ElementOptions = Omit<EditorOptions, 'src' | 'edits' | 'container' | 'willClose'>;

declare global {
  interface HTMLElementTagNameMap {
    'iris-editor': IrisEditorElement;
  }
  interface HTMLElementEventMap {
    'iris-load': CustomEvent<LoadEvent>;
    'iris-change': CustomEvent<ChangeEvent>;
    'iris-process': CustomEvent<ProcessEvent>;
    'iris-loaderror': CustomEvent<EditorErrorEvent>;
    'iris-saveerror': CustomEvent<EditorErrorEvent>;
  }
}

/** Sent with `iris-` in front: the fields in the editor send a `change` of their own. */
const EVENTS = ['load', 'change', 'process', 'loaderror', 'saveerror'] as const;
const PROPERTIES = ['src', 'edits', 'options'] as const;

// A server that renders the page has no elements, but it may import this.
const BaseElement = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement;

export class IrisEditorElement extends BaseElement {
  static readonly observedAttributes: readonly string[] = ['src'];

  #editor: EditorInstance | undefined;
  #src: PictureSource | null = null;
  #edits: SavedEdits | null = null;
  #options: ElementOptions = {};
  /** What was set and isn't applied yet. */
  #next: { src?: PictureSource | null; edits?: SavedEdits | null } = {};
  #isWaiting = false;

  constructor() {
    super();
    // Set before this class was loaded, they hide the ones below.
    for (const name of PROPERTIES) {
      if (!Object.hasOwn(this, name)) continue;
      const value = this[name];
      Reflect.deleteProperty(this, name);
      Reflect.set(this, name, value);
    }
  }

  /** The open editor, for its methods. Undefined until there is a `src`. */
  get editor(): EditorInstance | undefined {
    return this.#editor;
  }

  /** The picture. A new one drops the edits without asking; without one the editor closes. */
  get src(): PictureSource | null {
    return this.#next.src === undefined ? this.#src : this.#next.src;
  }
  set src(src: PictureSource | null | undefined) {
    this.#next.src = src || null;
    this.#update();
  }

  /** Edits made on `src` before. Set them together: they do nothing to a picture that is open. */
  get edits(): SavedEdits | null {
    return this.#next.edits === undefined ? this.#edits : this.#next.edits;
  }
  set edits(edits: SavedEdits | null | undefined) {
    this.#next.edits = edits ?? null;
    this.#update();
  }

  /** Read once, when the editor opens. They win over the attributes. */
  get options(): ElementOptions {
    return this.#options;
  }
  set options(options: ElementOptions | null | undefined) {
    this.#options = options ?? {};
  }

  connectedCallback(): void {
    this.#update();
  }

  disconnectedCallback(): void {
    this.#update();
  }

  attributeChangedCallback(_name: string, _before: string | null, value: string | null): void {
    this.src = value;
  }

  /** Wait for everything set in one go. Moved on the page, the element is also only gone until then. */
  #update(): void {
    if (this.#isWaiting) return;
    this.#isWaiting = true;
    queueMicrotask(() => {
      this.#isWaiting = false;
      this.#apply();
    });
  }

  #apply(): void {
    const { src = this.#src, edits } = this.#next;
    this.#next = {};
    const isNew = src !== this.#src;
    this.#src = src;
    // Those of the picture before don't fit this one.
    this.#edits = edits === undefined && !isNew ? this.#edits : (edits ?? null);

    if (!src || !this.isConnected) {
      this.#editor?.destroy();
    } else if (!this.#editor) {
      this.#open(src);
    } else if (isNew) {
      // `iris-loaderror` tells the page.
      this.#editor.load(src, { edits: this.#edits }).catch(() => {});
    }
  }

  #open(src: PictureSource): void {
    const editor = openEditor({
      ...this.#readAttributes(),
      ...this.#options,
      src,
      edits: this.#edits,
      container: this,
    });
    this.#editor = editor;
    editor.on('destroy', () => {
      this.#editor = undefined;
    });
    editor.on('load', ({ file }) => {
      if (!file) return;
      this.#src = file;
      this.#edits = null;
    });
    for (const name of EVENTS) {
      editor.on(name, (detail: unknown) => {
        this.dispatchEvent(new CustomEvent(`iris-${name}`, { detail }));
      });
    }
  }

  #readAttributes(): ElementOptions {
    const read = (name: string): string | undefined => this.getAttribute(name) || undefined;
    const readList = (name: string): string[] | undefined =>
      read(name)
        ?.split(/[\s,]+/)
        .filter(Boolean);
    return {
      tool: read('tool'),
      tools: readList('tools'),
      // Names that aren't known hide nothing.
      hide: readList('hide') as EditorOptions['hide'],
      theme: read('theme') as EditorOptions['theme'],
      storageScope: read('storage-scope'),
      drop: this.hasAttribute('drop'),
      paste: this.hasAttribute('paste'),
    };
  }
}

const registry = globalThis.customElements;
if (registry && !registry.get('iris-editor')) registry.define('iris-editor', IrisEditorElement);
