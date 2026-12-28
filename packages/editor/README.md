# iris-editor

An image editor for any web page: crop, filters, colours, redaction, drawing, text, frames, stickers and resize. Every edit stays changeable until it is saved, and can be saved to change it later.

```js
import { openEditor } from 'iris-editor';
import 'iris-editor/styles.css';

const editor = openEditor({
  src: 'photo.jpg',
  container: document.getElementById('editor'), // left out, it covers the screen
});
editor.on('process', ({ dest }) => {
  // `dest` is the edited picture, as a File.
});
```

As an element:

```html
<script type="module">
  import 'iris-editor/element';
  import 'iris-editor/styles.css';
</script>
<iris-editor src="photo.jpg" style="height: 600px"></iris-editor>
```

In React:

```jsx
import { IrisEditor } from 'iris-editor/react';
import 'iris-editor/styles.css';

<IrisEditor src="photo.jpg" style={{ height: 600 }} onProcess={({ dest }) => upload(dest)} />;
```

- [Vue, Svelte, Angular and others](https://github.com/decoded-cipher/iris/blob/master/docs/frameworks.md)
- [Options, methods and events](https://github.com/decoded-cipher/iris/blob/master/docs/api.md)
- [Your own look, language and tools](https://github.com/decoded-cipher/iris/blob/master/docs/customize.md)

It is written in TypeScript and brings its types. It needs a browser from 2024 or later.

MIT. Parts come from other projects: see `THIRD-PARTY-NOTICES.md`.
