# Iris in Ghost

Iris opens from Ghost's **Edit image** button, and saves the edited picture back into your post. You need a self-hosted Ghost.

1. Download `iris.js` and `iris.css` from the [latest release](https://github.com/decoded-cipher/iris/releases/latest).
2. In Ghost admin, open **Settings → Integrations → Pintura** and turn it on.
3. Upload `iris.js` as the script and `iris.css` as the styles.

To update Iris later, upload both files of the new release in the same place.

"Pintura" is only what Ghost calls its image-editor setting. Iris isn't affiliated with or endorsed by the editor of that name.

To load the files from an address instead, set `pintura__js` and `pintura__css` in Ghost's environment and restart Ghost.

The list of all emoji is a file of its own, which the editor gets from jsDelivr when somebody opens it. With your own address, put `emoji.txt` from the release beside `iris.js` and it is taken from there.

What Ghost asks of an image editor is written down in [ghost-contract.md](ghost-contract.md).
