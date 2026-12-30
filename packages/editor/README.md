[![Iris: powerful image editing in under 110 KB](https://raw.githubusercontent.com/decoded-cipher/iris/master/docs/images/banner.png)](https://iris.arjunkrishna.dev)

# iris-editor

The powerful, lightweight image editor for the web: crop, filters, colours, redaction, drawing, text, frames, stickers and resize. **[Try it in your browser](https://iris.arjunkrishna.dev).**

![The editor with drawings on a photo, and with filters on a phone](https://raw.githubusercontent.com/decoded-cipher/iris/master/docs/images/editor.webp)

- **Light.** No dependencies, and about 71 KB compressed on the first load. Each tool follows when it is opened, and all of them together are about 123 KB.
- **No edit is final.** Keep the edits as JSON and open them again another day.
- **Quick with big photos.** Heavy work runs in the background.
- **Yours to shape.** Choose the tools, layout, words, icons and colours, or add a tool of your own.

```bash
npm install iris-editor
```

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

- [Open and save pictures](https://iris.arjunkrishna.dev/docs/pictures)
- [Vue, Svelte, Angular and others](https://iris.arjunkrishna.dev/docs/frameworks)
- [Options, methods and events](https://iris.arjunkrishna.dev/docs/api)
- [Your own look, language and tools](https://iris.arjunkrishna.dev/docs/customize)

It brings its own types, and needs a browser from 2024 or later.

MIT. Parts come from other projects: see `THIRD-PARTY-NOTICES.md`.
