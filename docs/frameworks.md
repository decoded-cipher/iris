# Iris in your framework

There are three ways to use it, and they do the same:

| Name | From | For |
|---|---|---|
| `openEditor()` | `iris-editor` | Your own code, and an editor over the whole screen |
| `<iris-editor>` | `iris-editor/element` | HTML, and every framework that works with elements |
| `<IrisEditor>` | `iris-editor/react` | React |

All of them need the styles once: `import 'iris-editor/styles.css'`. The code of a tool is loaded when it is first opened.

[How to get the packages](../README.md#with-npm). Without a build step, `iris.js` and `iris.css` bring `window.iris.openEditor` and the element.

## The element

```html
<iris-editor
  src="photo.jpg"
  tools="crop filter annotate"
  theme="auto"
  style="height: 600px"
></iris-editor>
```

| Attribute | What it's for |
|---|---|
| `src` | The picture's address. A new one opens that picture, and drops the edits without asking. Without one the editor closes |
| `tools`, `tool`, `hide`, `theme`, `storage-scope` | As in the [options](api.md#options), with spaces between several names. They are read once, when the editor opens |
| `drop`, `paste` | To take pictures that are [dropped or pasted](customize.md#dropped-and-pasted-pictures). They need no value |

From code it also has these properties:

| Property | What it's for |
|---|---|
| `src` | Also takes a `Blob` or a `File` |
| `edits` | [Edits made before](api.md#saving-edits-to-change-them-later). Set them together with each new `src`, or the picture opens without them |
| `options` | All other [options](api.md#options) but `container` and `willClose`. They are read once, when the editor opens, and win over the attributes |
| `editor` | The open editor, with its [methods](api.md#methods). Undefined until there is a `src` |

The [events](api.md#events) are `iris-load`, `iris-change`, `iris-process`, `iris-loaderror` and `iris-saveerror`, with the data in `event.detail`. They have a name of their own because the fields inside the editor send a plain `change` too.

The editor closes when the element is removed. Moving it on the page keeps it open.

## React

```jsx
import { useRef } from 'react';
import { IrisEditor } from 'iris-editor/react';
import 'iris-editor/styles.css';

function PhotoEditor({ photo, onSaved }) {
  const editor = useRef(null);
  return (
    <>
      <button onClick={() => editor.current?.undo()}>Undo</button>
      <IrisEditor
        ref={editor}
        src={photo}
        theme="auto"
        style={{ height: 600 }}
        onProcess={({ dest, edits }) => onSaved(dest, edits)}
      />
    </>
  );
}
```

- The [options](api.md#options) are properties, all but `container` and `willClose`. `className` and `style` are for the box around the editor, which gives it its size.
- The events are `onLoad`, `onChange`, `onProcess`, `onLoadError` and `onSaveError`.
- A new `src` opens that picture, with the `edits` given at that moment. Edits belong to one picture, so change or clear them together with `src`: the next picture would get those of the one before.
- If `src` is a `Blob`, keep the same one between renders.
- The other options are read once. Give the component a new `key` to open it with others.
- `ref` is the open editor, with its [methods](api.md#methods).
- It works with React 18 and later, and with server rendering, where it is an empty box. In Next.js, start your own component's file with `'use client'`, as it has a `ref` and events.

For an editor over the whole screen, call `openEditor({ src })` in a click.

## Vue

Tell Vue that it is an element, in `vite.config.js`:

```js
vue({
  template: {
    compilerOptions: { isCustomElement: (tag) => tag === 'iris-editor' },
  },
});
```

```vue
<script setup>
import 'iris-editor/element';
import 'iris-editor/styles.css';

defineProps(['photo']);
const emit = defineEmits(['saved']);
</script>

<template>
  <iris-editor
    :src="photo"
    :options="{ theme: 'auto' }"
    style="height: 600px"
    @iris-process="emit('saved', $event.detail.dest)"
  />
</template>
```

## Svelte

```svelte
<script>
  import 'iris-editor/element';
  import 'iris-editor/styles.css';

  let { photo, onsaved } = $props();
</script>

<iris-editor
  src={photo}
  options={{ theme: 'auto' }}
  style="height: 600px"
  oniris-process={(event) => onsaved(event.detail.dest)}
></iris-editor>
```

## Angular

Add `iris-editor/styles.css` to `styles` in `angular.json`.

```ts
import { Component, CUSTOM_ELEMENTS_SCHEMA, input, output } from '@angular/core';
import 'iris-editor/element';

@Component({
  selector: 'app-photo-editor',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `<iris-editor
    [src]="photo()"
    style="height: 600px"
    (iris-process)="saved.emit($any($event).detail.dest)"
  ></iris-editor>`,
})
export class PhotoEditor {
  photo = input.required<string>();
  saved = output<File>();
}
```

## Alpine

With `iris.js` and `iris.css` on the page:

```html
<div x-data="{ photo: 'photo.jpg' }">
  <iris-editor
    x-bind:src="photo"
    style="height: 600px"
    x-on:iris-process="upload($event.detail.dest)"
  ></iris-editor>
</div>
```

## jQuery

With `iris.js` and `iris.css` on the page:

```html
<iris-editor id="editor" src="photo.jpg" style="height: 600px"></iris-editor>

<script>
  $('#editor').on('iris-process', (event) => {
    upload(event.originalEvent.detail.dest);
  });
</script>
```
