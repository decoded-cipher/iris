# Iris in Ghost

Iris opens from Ghost's **Edit image** button, and saves the edited picture back into your post. You need a self-hosted Ghost, [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io).

1. Build the two files. They land in `packages/ghost/dist`.

   ```bash
   pnpm install
   pnpm build
   ```

2. In Ghost admin, open **Settings → Integrations → Pintura** and turn it on.
3. Upload `iris.js` as the script and `iris.css` as the styles.

"Pintura" is only what Ghost calls its image-editor setting. Iris isn't affiliated with or endorsed by the editor of that name.

To load the files from an address instead, set `pintura__js` and `pintura__css` in Ghost's environment and restart Ghost.

What Ghost asks of an image editor is written down in [ghost-contract.md](ghost-contract.md).
