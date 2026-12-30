# Open and save pictures

## A picture from the user's device

```html
<input type="file" accept="image/*" id="photo" />
```

```js
document.getElementById('photo').addEventListener('change', (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const editor = openEditor({ src: file });
  editor.on('process', ({ dest }) => {}); // what to do with the edited picture: see below
  event.target.value = ''; // so the same picture can be chosen again
});
```

Without a `container` the editor covers the screen. Without a build step, get `openEditor` in a script after `iris.js`:

```html
<script type="module">
  const { openEditor } = window.iris;
</script>
```

The editor can also take pictures that are [dropped or pasted](customize.md#dropped-and-pasted-pictures).

## Pictures behind a sign-in

The editor gets an address without cookies, even from your own site. Send them with a `fetch` of your own:

```js
openEditor({
  src: '/private/photo.jpg',
  fetch: (url, init) => fetch(url, { ...init, credentials: 'include' }),
});
```

A header, such as `Authorization`, goes the same way. On another site, the server has to allow both.

## Send it to your server

```js
editor.on('process', async ({ dest, edits }) => {
  const form = new FormData();
  form.append('picture', dest);
  form.append('edits', JSON.stringify(edits));

  const answer = await fetch('/pictures', { method: 'POST', body: form }).catch(() => null);
  if (!answer?.ok) alert('The picture was not uploaded.');
});
```

- `dest` is a `File` with the name of the original, so **don't let it replace the original**. You need that one to [change the edits later](api.md#saving-edits-to-change-them-later). A picture with something redacted gets a random name.
- An editor over the whole screen closes after Save, before your upload is done. Keep `dest` until it is, to be able to try again.

## Show or download it

```js
editor.on('process', ({ dest }) => {
  const address = URL.createObjectURL(dest);
  document.querySelector('img').src = address;

  const link = document.createElement('a');
  link.href = address;
  link.download = dest.name;
  link.click();
});
```

## Formats and sizes

The editor opens every picture the browser can read, up to 16,384 pixels a side and 120 million in all. Of an animation it takes the first frame.

| Opened | Saved as |
|---|---|
| JPEG or PNG | The same |
| WebP or AVIF | The same, or PNG where the browser can't write it |
| GIF or SVG | PNG |
| Anything else | JPEG |

The user can choose another format in Settings, and so can you [in `output`](api.md#how-pictures-are-saved). If the browser can't write that one, it becomes WebP or else PNG. The see-through parts of a picture turn white in a JPEG.

Iris needs a browser from 2024 or later.
