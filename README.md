# Iris

> An open-source image editor for Ghost.
> Named after the Greek goddess of the rainbow.

Iris is a focused, MIT-licensed image editor that drops into Ghost CMS.
Self-hosted Ghost users can install it through **Settings → Integrations → Pintura** by uploading the Iris JS and CSS files — no changes to Ghost itself.

It is built on [Kalotyp](https://github.com/magicpages/kalotyp) by Magic Pages, with its own layout. It isn't released yet, and its look will change before it is.

## Features

Eight tools:

- **Crop** — drag the handles or the picture, pick a ratio (Square, 16:9, 4:3, and more) or type exact pixels. Rotate, flip, straighten and scale are here too.
- **Filter** & **Finetune** — one-click looks plus brightness/contrast/saturation/sharpen adjustments.
- **Annotate** — text (web fonts, bold/italic, alignment), rectangles, ellipses, arrows, freehand and highlighter.
- **Sticker** — the EU AI-content labels ("AI", "AI generated", "AI modified") in four colourways, emoji from a searchable picker, and your own logos or images, saved in the browser. Stickers move, resize and rotate. The browser keys your uploads by where the edited image is served from (its origin plus the Ghost root), so images on another host, such as a CDN, get a separate library even on the same site.
- **Redact** — black-box or blur over sensitive areas.
- **Resize** & **Frame** — set output dimensions or add a coloured border.

Plus:

- **Always dark**, whatever the admin's Night Shift setting.
- **Undo, redo and revert** across all tools.
- **WYSIWYG** — the on-screen preview is byte-for-byte what the saved image bakes.
- **Keyboard-accessible** — every tool can be placed, nudged, and sized without a mouse.
- **Tiny and private** — ~87 KB gzipped, no telemetry, no third-party calls beyond the optional web fonts.

## Install

In Ghost admin, go to **Settings → Integrations → Pintura** and toggle the
integration on. The two fields in that modal are **file uploads**, so the normal
setup is to upload the build files (Option A). If you'd rather have Ghost pull
the files from a URL, point it there through Ghost's config instead (Option B).

> "Pintura" here is the name of Ghost's built-in image-editor integration slot,
> not a reference to any particular editor. Iris is an independent project and
> is not affiliated with or endorsed by that editor; it simply implements the
> integration interface Ghost exposes under this name.

### Option A — Upload the files

Build `iris.js` and `iris.css` with `pnpm build` (they land in
`packages/ghost/dist`), then upload both in the integration modal — the JS field
takes `iris.js`, the CSS field takes `iris.css`. That's the entire setup — no
changes to Ghost itself.

### Option B — Serve from a URL (config override)

The upload fields don't accept a URL, but Ghost's runtime config can override
where it loads the editor from. Toggle the integration on in the admin, set the
JS and CSS URLs with the `pintura__js` and `pintura__css` environment variables
(or a `pintura` block with `js` and `css` keys in `config.production.json`), and
restart Ghost.

### Fonts & privacy

The text annotation tool offers the same web fonts Ghost's own admin uses,
loaded at runtime from [fonts.bunny.net](https://fonts.bunny.net) — a
GDPR-friendly, privacy-focused font CDN. No font bytes are bundled, and nothing
is sent to the Iris project. If the CDN is unreachable (offline, strict CSP, or
air-gapped install), the editor falls back to the system font and keeps working;
saved images bake with whatever font is available. To allow the fonts under a
content-security policy, permit `fonts.bunny.net` in `style-src`/`font-src`.

The Sticker tab's emoji work out of the box with **no extra assets** — emoji
render with the operating system's native colour-emoji font, both in the picker
and when baked into the image. Nothing is bundled and nothing is fetched from a
third party, so the 2-file setup above (upload `iris.js` + `iris.css`) is
all you need, and there's no CSP or hosting to configure.

Because the OS emoji fonts are bitmap on macOS/iOS (Apple Color Emoji) and
Android/Linux (Noto), a glyph drawn larger than its native size would blur — so
sticker size is capped (see `EMOJI_MAX_SIZE`) to keep emoji crisp. The emoji
themselves look like whatever platform the editor runs on; the saved image bakes
those pixels, so viewers see a consistent result regardless of their device.

## Repository layout

```
iris/
├── packages/
│   ├── core/    # framework-agnostic editor engine
│   ├── ui/      # default UI
│   └── ghost/   # Ghost adapter — produces dist/iris.js + iris.css
└── apps/
    ├── playground/   # standalone dev harness (no Ghost needed)
    └── ghost-test/   # docker-compose Ghost + Playwright E2E
```

## Local development

```bash
pnpm install
pnpm dev       # starts the playground at http://localhost:5173
pnpm build     # produces packages/ghost/dist/iris.{js,css}
pnpm test
pnpm typecheck
pnpm lint
pnpm size      # checks the gzipped bundle stays under 300KB
```

## Contributing

Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md) before opening a pull
request. Iris is built clean-room — that section in particular is
non-negotiable.

## License

MIT. See [`LICENSE`](./LICENSE).
