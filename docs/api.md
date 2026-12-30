# Options, methods and events

```js
import { openEditor } from 'iris-editor';

const editor = openEditor({ src: 'photo.jpg', container });
```

Without a build step it is `window.iris.openEditor`. The types say the same in more detail: [`types.ts`](../packages/editor/src/types.ts).

## Options

Only `src` is needed.

| Option | What it's for |
|---|---|
| `src` | The picture: an address, a `Blob` or a `File`. An address on another site has to allow it (CORS) |
| `container` | The element to fill. Without it the editor covers the screen, and closes after Save |
| `edits` | Edits made on this picture before: [saving edits](#saving-edits-to-change-them-later) |
| `tools` | The tools to show, in this order: `crop`, `filter`, `finetune`, `redact`, `annotate`, `frame`, `fill`, `sticker`, `resize` |
| `tool` | The tool to open first |
| `hide` | [Parts to leave out](customize.md#fewer-controls), such as `['cropShape', 'scale']` |
| `cropPresets` | The shapes Crop offers, such as `[[undefined, 'Free'], [16 / 9, 'Wide']]` |
| `cropPresetFilter` | `'landscape'` or `'portrait'`, to offer only those |
| `output` | How pictures are saved: `format`, `quality`, `stripMetadata`, `maxWidth`, `maxHeight` |
| `layout` | [Where things go](customize.md#where-things-go), such as `{ bar: 'bottom' }` |
| `crop`, `annotate` | [How these tools work](customize.md#how-the-tools-work), such as `{ corners: 'hook' }` |
| `drop`, `paste` | `true` to take [dropped and pasted pictures](customize.md#dropped-and-pasted-pictures) |
| `animations` | `'always'`, `'never'`, or `'auto'` to follow the system |
| `upscale` | `false` to show a small picture at its own size |
| `theme` | `'dark'`, `'light'`, or `'auto'` to follow the system |
| `text`, `icons`, `customTools` | [Your own words, icons and tools](customize.md) |
| `confirm`, `fetch`, `storage`, `fonts` | [Your own parts](customize.md#your-own-parts) in place of the browser's |
| `storageScope` | Editors with the same name share settings and stickers. The site's address by default |
| `willClose` | Asked before a full-screen editor closes without saving. Return `false` to keep it open |

## Methods

```js
await editor.load('another.jpg'); // drops the edits, without asking
await editor.undo();
await editor.redo();
await editor.reset();
const edits = await editor.getEdits();
const file = await editor.export({ format: 'image/webp', quality: 0.8 });
editor.destroy();

editor.hasEdits; // also `canUndo` and `canRedo`
editor.element; // the editor on the page, for a class name of your own
```

`export` neither closes the editor nor emits `process`, so it also suits a Save button of your own, or saving now and then. It takes the same settings as `output`. The calls wait for the picture to open, and run in the order you make them.

An editor in a container stays open after Save, until you call `destroy()`.

## Events

```js
editor.on('change', ({ hasEdits, canUndo, canRedo }) => {});
editor.off('change', listener);
```

| Event | When |
|---|---|
| `load` | A picture is open, with its `width` and `height`. If the user dropped or pasted it, `file` is the picture |
| `change` | An edit was made, undone, redone or reset |
| `process` | The user pressed Save, with the picture as `dest` and its `edits` |
| `loaderror`, `saveerror` | Opening or saving failed, with a `message` |
| `destroy` | The editor has closed |

## Saving edits to change them later

A saved picture is flat: nothing in it can be moved any more. Keep the edits beside it, and the user can go on from there another day.

```js
editor.on('process', ({ dest, edits }) => {
  localStorage.setItem('photo.jpg', JSON.stringify(edits));
});

// Later, with the original picture:
const edits = JSON.parse(localStorage.getItem('photo.jpg'));
openEditor({ src: 'photo.jpg', edits });
```

`edits` is plain data, so it can be kept wherever JSON can. To open a picture without any, leave them out or give `null`. `editor.load(src, { edits })` takes them too, and `editor.getEdits()` gives them at any time.

- They don't contain the picture, so **keep the original**. If something in it was redacted, keep it where only its owner can get it. The edits hold every text and sticker as well, so treat them the same way.
- They only fit the picture they were made on. If its size is different, or the edits can't be read, the picture isn't opened and `loaderror` says why.
- Newer versions of Iris can open edits saved by older ones.

## Fonts and stickers

- The built-in text fonts load from [fonts.bunny.net](https://fonts.bunny.net) once you use the Text tool, or open edits that have a text in one of them. If it can't be reached, Iris uses the system font. With a content security policy, allow it in `style-src` and `font-src`.
- Emoji use the device's own emoji font. The list of all emoji (16 KB) is only downloaded when somebody opens it. With the npm package it is one of your own files. The two files take `emoji.txt`, which is in the release too, from the folder `iris.js` is in, or else from jsDelivr. If neither can be reached, the eight emoji on the Sticker screen still work.
- Your own stickers and preferences stay in your browser.

## Security rules of your page

With a content security policy, the editor needs these:

| Rule | For |
|---|---|
| `img-src blob: data:` | The picture and stickers, besides the places your pictures come from |
| `connect-src` | The places your pictures come from. For a `data:` or `blob:` address that is `data:` or `blob:`; a `Blob` or a `File` needs nothing. With the two files, also `https://cdn.jsdelivr.net` for the list of all emoji, unless `emoji.txt` is beside `iris.js` |
| `style-src https://fonts.bunny.net`, `font-src https://fonts.bunny.net` | The built-in text fonts |
| `worker-src blob:` | Heavy work in the background. Without it the same work is done in the page, more slowly |
