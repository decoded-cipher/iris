# AGENTS.md

Guidance for AI coding agents (and humans skimming for the rules) working in
the Iris repository.

Iris is a powerful, lightweight image editor for any web page: a function, an element and a React
component. Ghost is one of its uses. It loads two files, `iris.js` and `iris.css`,
through **Settings → Integrations → Pintura** ("Pintura" is Ghost's name for the
setting), and they work on any page without a build step.

## Setup & build

- **pnpm** workspaces. Install with `pnpm install`.
- `pnpm dev` — the website (`apps/playground`): a page for trying the editor, and the
  guides. It runs on the source, so no build is needed.
- `pnpm build` — builds the two packages that go on npm: `iris-editor`, with core and ui
  inside it, and `iris-editor-ghost`, the two files. Core and ui are never published.
- `pnpm test` — Vitest unit tests across core / ui / editor / ghost.
- `pnpm typecheck` — `tsc --noEmit` per package.
- `pnpm lint` — Biome check (lint + format). `pnpm lint:fix` to apply.
- `pnpm size` — bundle-size budget check.
- `pnpm check:packages` — packs each package and checks what is in it.
- `pnpm --filter iris-editor-ghost-test test:axe` — the browser tests
  that need no Ghost.

## Tech stack

- **TypeScript, strict mode.** No `any`, no unexplained `as` casts.
- **Vanilla DOM + plain CSS** for the UI. No React/Vue/Angular or framework
  runtime in the bundle — the single most important decision for the
  bundle-size budget.
- **Canvas 2D + OffscreenCanvas where supported.** No WebGL.
- **No Fabric.js, Konva, or Pixi.** The small subset we need is hand-written.
- **Vite** build (library mode), **Vitest** unit tests, **Playwright** E2E,
  **Biome** lint/format.

## Architecture

```
iris/
├── packages/
│   ├── core/                 # framework-agnostic editor engine
│   │   └── src/
│   │       ├── canvas/       # image loading, viewport, bake, wide colours
│   │       ├── edits/        # the format edits are saved in, and its checks
│   │       ├── events/       # event bus
│   │       ├── geometry/     # rect/point/size math
│   │       ├── history/      # snapshot-based undo/redo
│   │       ├── output/       # output state (mime + quality + strip-metadata)
│   │       ├── pipeline/     # encoder, EXIF copier; `later.ts` loads the code for saving
│   │       │   └── webp/     # WebCodecs VP8 → WebP for Safari (RIFF + alpha)
│   │       ├── placement/    # keeps drawings on the picture as it turns or is cropped
│   │       ├── plugins/      # per-tool state + bake (no DOM here)
│   │       │   ├── crop/ rotate/ flip/ resize/ finetune/
│   │       │   ├── filter/   # presets of finetune values
│   │       │   ├── annotate/ redact/ fill/ frame/
│   │       ├── state/        # observable store primitive
│   │       └── workers/      # slow work on pixels, in background threads
│   ├── ui/                   # default UI — DOM + plain CSS, no framework
│   │   └── src/
│   │       ├── canvas/       # render helpers for the stage
│   │       ├── cheatsheet/   # `?` keyboard cheatsheet modal
│   │       ├── dom/          # shell, focus trap, nested-modal helper
│   │       ├── settings/     # the Settings panel
│   │       ├── preferences/  # what it remembers, per site
│   │       ├── kit.ts        # the words and icons of one editor
│   │       ├── choices.ts    # the page's choices about layout and tools, and their defaults
│   │       ├── english.ts    # every word, from the `text.ts` beside each part
│   │       ├── plugins/      # per-tool mount + panel DOM + CSS
│   │       │   └── custom/   # the screen and the bake of a page's own tool
│   │       └── styles/       # base / mobile / per-plugin stylesheets
│   ├── editor/               # the editor for any page: core and ui put together
│   │   └── src/
│   │       ├── types.ts      # its options, events and instance
│   │       ├── element.ts    # <iris-editor>
│   │       ├── react.ts      # <IrisEditor>
│   │       ├── editor.ts     # opens, saves and closes an editor
│   │       ├── look.ts       # the page's own words, icons and theme
│   │       ├── workspace.ts  # the open picture: its tools, history and file
│   │       ├── session.ts    # every tool's state for one picture
│   │       ├── saved-edits.ts # that state as data to keep, and back
│   │       ├── tools.ts      # the tools, and the order edits apply in
│   │       ├── custom-tools.ts # checks the page's own tools
│   │       ├── screens.ts    # the tools that have a screen
│   │       ├── tool-screens.ts # loads a screen's code when it is first needed
│   │       ├── tool-nav.ts   # the tools' buttons
│   │       └── pictures.ts   # what each tool shows as its picture, cached
│   └── ghost/                # Ghost adapter — produces dist/iris.{js,css}
│       ├── build/            # what makes the two files smaller, and the list of short names
│       └── src/
│           ├── open-default-editor.ts  # Ghost's options and class names
│           ├── install-global.ts       # sets window.iris and window.pintura
│           ├── site-scope.ts           # which Ghost site a picture belongs to
│           ├── emoji-source.ts         # downloads the list of all emoji
│           └── contract.ts             # what Ghost passes
├── apps/
│   ├── playground/           # the website: the editor to try, and the guides
│   └── ghost-test/           # docker-compose Ghost + Playwright E2E
└── docs/                     # the guides for people who use it
    ├── ghost-contract.md     # the spec, cited line-for-line from Ghost
    └── images/               # pictures for the READMEs and for links to the website
```

### The session model: every edit stays editable

Nothing is baked into the picture until Save. Each tool keeps its own state for as
long as the editor is open, so going back to it finds everything still editable.

Edits always apply in the order of `EDIT_ORDER` in `tools.ts`, whatever order they
were made in. A tool's stage shows the picture with the edits before its own baked
in (`pictures.ts` caches those), and paints the later ones on top live
(`later-edits.ts`). Save bakes the whole order once at full size.

When the picture is turned, flipped, straightened or cropped, `placement/` moves
drawings and redactions with it, as if they were painted on it. Undo restores every
tool's state, and opens the tool the step was made in. Looking around in a tool, and
choosing what is selected, must record nothing.

### Code that loads when it is needed

Nobody should download a tool they don't open. So:

- A tool's `plugin.ts` in `ui` holds what is needed without its screen (`init`, `bake`) and
  gets the screen with `await import('./mount.js')`. Nothing else may import a `mount.ts`, or
  its code lands in the first download again. The emoji list works the same way.
- The code for saving comes with the first edit. `ui` and `editor` get it through
  `pipeline/later.ts`; importing a `bake.ts` from `core` puts it in the first download again.
- A download can be slow or fail. Neither holds up the queue: the old tool stays, and
  picking the new one again tries again.
- Ghost can only load two files, so `ghost/vite.config.ts` turns these imports into plain
  ones. `pnpm size` fails if the bundle would load anything else. Only the list of all emoji,
  which is no code, is a file of its own: from beside `iris.js`, or else from jsDelivr.
- `on-demand.spec.ts` checks what is downloaded, on a page built from the package's `dist`.

### Slow work

Anything that goes through every pixel of a photo freezes the page, so:

- It goes into `core/src/workers/` as a job. A job gets pixels and gives pixels: there is no
  page in a thread, and nothing of the page may be needed there.
- A page's security rules can forbid threads. Then the caller does the same job itself, in
  parts with pauses. The file must come out the same; `threads.spec.ts` checks that.
- The threads' code is text inside the bundle, as Ghost can't load a third file. There, the
  page and the threads share one copy (`ghost/build/pixel-code.ts`), so a job may use
  nothing from outside `workers/` but `finetune/math.ts`.

### Big photos and wide colours

- A photo of 48 megapixels takes 190 MB for each full-size canvas. Free one that is no longer
  needed with `freeCanvas`, and first call `finishDrawing` on what was drawn from it: Safari
  draws later, and otherwise makes the picture smaller in a worse way.
- Many phones save colours an ordinary canvas doesn't have. `SourceImage.colorSpace` says so, and
  every canvas a picture goes through has to be made for it: `createBakeCanvas` in `core`,
  `matchColors` in `ui`. A canvas made without them loses those colours without a word.
- The tests' WebKit is newer than the Safari people have. Ask a canvas for its colours with
  `contextColors` only, and look at a change here in Safari itself too.

### Short names in Ghost's two files

The build shortens the names of properties there, from `ghost/build/own-names.txt`. A name that
isn't in it stays as it is, so nothing breaks when one is new; `own-names.mjs` adds it. The script
leaves out what a page, saved edits or the browser's storage has, and every name TypeScript knows
from the browser. Look at what it adds: a browser feature TypeScript doesn't know yet must not be
in it.

Names of classes and style variables stay long. Somebody can have an older `iris.css` with a newer
`iris.js` in the browser, and an editor without its styles can't be used.

### Selected drawings

Any number can be selected (`selectedIds`). What needs just one asks `selectedShapeOf`;
everything else works on `selectedShapesOf` and is one step to undo. Lines and strokes have
no angle: turning them moves their points, so a new kind of drawing needs either points or a
`rotation` (`transform.ts`).

### Words, icons and colours

A page can change all of them, so none is fixed in the code:

- Words for people are in the `text.ts` beside the part that shows them, and are read with
  `kit.text(…)`. That way the words of a tool load with the tool. `language.spec.ts` opens
  the editor in a made-up language and fails for any other text.
- Pages keep translations by group and key. Don't rename either once it is released.
- An error the user should hear about is an `EditorError` with a code. Its words are in
  `ui/src/errors.ts`; its `message` is for developers.
- Icons come from `kit.icon(…)`.
- Colours come from the variables in `base.css`. The first block there is what
  `docs/customize.md` offers to pages. They are in `:where(…)`, so that a page's own rule always wins.
- A canvas can't read variables. Give the element the colour and read that.

### A page's own tools

`customTools` go through the same code as the built-in ones: the same history, previews,
order and saved edits. So:

- Their code can throw at any time. On the screen that is reported once and stops nothing;
  while saving it stops Save, as a drawing must not be missing without a word.
- Their state is copied and frozen on the way in, from an undo too, so that nothing the page
  keeps can change the history.
- They draw on the framed picture, after Annotate and before Resize. A screen of a tool
  that comes earlier paints them live, through `later-edits.ts`.

### Saved edits

`getEdits` gives the edits as JSON, which pages keep for years. So:

- A new field in a tool's state also goes into `core/src/edits/`, as an optional one: older
  edits don't have it. The version 1 example in the test there must always stay readable.
- Raise `EDITS_VERSION` when an older editor would get the picture wrong without the new
  field, and keep reading the older versions. Write the lowest version that can hold the
  edits: 2 is only for those of a page's own tools.
- They come from outside, so nothing in them is used unchecked. A wrong part stops the
  picture from opening; left out quietly, it could show what was meant to be hidden.

### On a page or over it

With a `container` the editor is part of a page; without one it covers the screen. So:

- Sizes in the styles go by the editor's own space: `@container iris (...)`, never
  `@media` with a width or height.
- A row that can be wider than its place gets the class `iris-strip`: it scrolls, fades
  where there is more, and a mouse can drag it (`dom/strip-scroll.ts`).
- A key listener on `document` or `window` asks `ownsKey` first, or looks for its element in
  `composedPath()`. The page has fields of its own, and there can be more editors.
- One that uses Escape goes through `listenForKeys`: Ghost stops the key before it gets to
  `document` or an element. Only the editor's own shortcuts stay on `document`, so tools and
  panels get Escape before it closes the editor.
- Pop-ups go inside `.iris-editor` and through `pushOverlay`, so each editor has its own.
- Focus given by a script passes `preventScroll`, or the page jumps.
- Only the full-screen editor takes the focus, keeps Tab inside, and closes on Escape
  or after Save.

### The element and the React component

Both only wrap `openEditor`, so whatever they need goes into the editor first. And:

- Only a new picture loads again. Frameworks set everything anew on each render, and pages
  hand back the `edits` of the last save; neither may drop what the user is doing.
- They can be loaded on a server, where there is no `document` or `HTMLElement`.
- React stays out of every other entry of the package, as most pages don't have it.

### Called from code

A page can act while the user does. So:

- Whatever changes the picture goes through the one queue in `editor.ts`, buttons and
  calls alike.
- A call from code doesn't move the focus, and has no press before it that closes an
  open text box. Record or keep what is being written.
- A page's own `confirm`, `fetch`, `storage` or `fonts` can fail or never answer. Two
  editors on a page can have different ones, so nothing about them is kept in a module.
- `change` is for edits only. Looking around must not emit it.

### The split between `core`, `ui`, `editor` and `ghost`

`editor` puts `core` and `ui` together and knows nothing about any one site or CMS.
What only Ghost needs (its option names, class names and stylesheet) stays in
`ghost`, so nothing outside that package may mention them.

## The Ghost integration contract

`docs/ghost-contract.md` is the canonical reference, cited to
the `TryGhost/Ghost` source. Read it before changing anything in
`packages/ghost/`. **When uncertain, check Ghost's source, not your memory.**

In one paragraph: Ghost loads the editor as an ES module via dynamic `import()`
from a URL stored in `settings.pinturaJsUrl`. The module assigns itself to
`window.pintura`, exposing a single entry point `openDefaultEditor(options)`, which
turns Ghost's options into the editor's own. Any other page uses
`window.iris.openEditor`, with the options in `packages/editor/src/types.ts`.
Ghost uses the returned instance's `.on(name, handler)` for `loaderror` and
`process`. Save fires `process` with a `{ dest: File }` payload that Ghost POSTs
to `/ghost/api/admin/images/upload`. Ghost reads four CSS custom properties for
theming. The adapter adds two Ghost-named class hooks — `.pintura-editor`
(theme-variable scope) and `.PinturaModal` (close-button detection) — and styles
everything else through its own `iris-*` namespace. There is no
`appendDefaultEditor`, no `getEditorDefaults` — only `openDefaultEditor`.

## Feature scope

Tools shipped (each matches a `utils[]` entry Ghost passes; `'trim'` is in
Ghost's list but never invoked on images, so it isn't implemented):

- **Crop** — free crop, aspect-ratio presets, optional space around the
  picture (`room`; bounds in `crop/bounds.ts`), a round cut-out (`round`),
  pointer-drag handles, keyboard-accessible coord inputs.
- **Rotate** and **Flip** — quarter-turn (lossless), free-angle straighten
  (−45°…+45°) and mirroring. Controls live in Crop's toolbar and dial; the two
  plugins only hold state and bake.
- **Resize** — `scaleX` / `scaleY` with an optional aspect lock (off at first), up to 8000 px a side (or the picture's own
  size, when larger).
- **Finetune** — eight adjustments: brightness, contrast, saturation,
  exposure, temperature, gamma, clarity, vignette.
- **Filter** — thirteen presets of finetune values, kept apart from Finetune's own.
- **Annotate** — text / rect / ellipse / line / arrow / path / freehand /
  highlight / eraser. One or several can be selected, then dragged, nudged, turned,
  scaled, copied and reordered.
- **Sticker** — stickers on the annotate store: the EU AI-content labels
  (4 colourways), emoji from a searchable picker (OS emoji font, `emoji`
  shapes), and custom uploads stored in LocalStorage, scoped like the
  preferences by the edited image's origin + Ghost content-root (images on a
  different host get a separate library).
- **Redact** — pixelate / blur / solid-fill regions, which can be turned.
- **Frame** — nine borders with a colour and their own settings, drawn inside the
  picture. Only Polaroid makes it larger.
- **Fill** — a colour behind the see-through parts, under the frame. Not in
  Ghost's `utils[]`, like Sticker; both always show.

Around the tools: the Settings panel (format, quality, removing photo details;
remembered per site in LocalStorage, scoped by origin + Ghost content-root), EXIF
auto-orient on load via `createImageBitmap(blob, { imageOrientation: 'from-image' })`,
and the `?` keyboard cheatsheet.

## Code style & conventions

- TypeScript strict mode. No `any`. No `as` casts unless paired with a comment.
- Files: kebab-case. Classes: PascalCase. Functions/variables: camelCase.
  Constants: UPPER_SNAKE.
- One module = one job. Files over 300 lines get split.
- **Internal barrel files are forbidden** (e.g. a `plugins/index.ts` re-exporting
  everything) — they break tree-shaking on the consumer side. A package's *root*
  `index.ts` is the one intentional exception: it is what the other packages may use.
- Public APIs documented with TSDoc. Internal code: comment only when behaviour
  isn't obvious.
- Tests live next to the file they test: `crop.ts` and `crop.test.ts` in the
  same directory.

## Testing & quality bar

Non-negotiable for the published bundle:

- Bundle size: < 300 KB gzipped for `iris.js + iris.css` combined
  (currently under 110 KB, which the READMEs and the website call around 100 KB).
- 60fps for all transformations on a 4000×3000 image, mid-range 2020-era Android.
- Test coverage: > 85% on the core engine, > 70% overall.
- E2E passes inside a real Ghost (`apps/ghost-test`), chromium + mobile-chromium.
  The specs in `test:axe` and `crop-svg` run without Ghost. The others set the
  editor up through URL fields that current Ghost no longer has, so they need a
  new sign-in and setup step before they can run.
- Accessibility: axe-core zero violations on every UI surface; full keyboard-only
  walkthrough green.
- Zero `any` types and zero runtime dependencies in published code.

CI checks lint, typecheck, test, build, bundle-size budget, and `test:axe`. It only
runs when started by hand from the Actions tab, or as part of a release, so run them
locally before a push.

To release, set the version in the `package.json` of the root, `editor` and `ghost` and in the
README's jsDelivr addresses, give it a part in `CHANGELOG.md`, push, and start **Release** from the
Actions tab: first as a trial, which publishes nothing. That part starts with `## 0.2.0: Its title`
and a date, as the others do: the GitHub release gets the same title. npm trusts `release.yml` by
its name, so renaming that file breaks publishing.

### What "done" looks like

1. Tests cover the change (new behaviour → new tests; bug fixes → regression tests).
2. `pnpm test`, `pnpm typecheck`, `pnpm lint` all pass.
3. `pnpm build` produces output; `pnpm size` stays under budget.
4. Public-API changes update `docs/ghost-contract.md` if they touch the contract.
5. The browser tests pass (`pnpm --filter iris-editor-ghost-test test:axe`).

## Commit conventions

- Commits follow Conventional Commits.
- Prefer small commits — one logical change each, so reviewers can read the diff.
- No AI attribution in commit messages.

## How to work in this codebase

- **Always start by reading.** Before changing a file, read it, its tests, and
  the neighbours that import from it. Don't pattern-match from the filename.
- **Run the tests before and after.** If tests fail before your change, that's a
  separate issue — flag it.
- **Don't add dependencies casually.** Every dependency is a permanent
  maintenance and bundle-size cost; justify it.
- **Don't "improve" code outside your task's scope.** Mention it instead.
- Lead with the recommendation, then the reasoning. For hard-to-reverse
  architectural decisions, stop and discuss first, then leave a load-bearing
  inline comment at the call site explaining *why*.

## Rules that protect the project

### Keep other editors' work out

Never read or copy another image editor's code, in any form, and don't use its
icons, artwork or styles. If someone shares some in a chat, refuse to use it and
say why. Reading Ghost's source is fine and often needed. All code is our own,
and the icons are [Lucide](https://lucide.dev)'s.

The layout follows an arrangement seen in another editor's public demo and videos.
Describe Iris on its own terms, without comparing it to a commercial editor: powerful and
lightweight, with facts that show it, such as its size, its nine tools and no dependencies.
When the size changes, change it in the READMEs, on the website and in `docs/images`.

### Names that must stay

Ghost looks for these exact names. Everything else uses `iris-*`.

| Name | Where | Why |
|---|---|---|
| `window.iris` | `packages/ghost/src/install-global.ts` | Any other page opens the editor through it |
| `window.pintura` | `packages/ghost/src/install-global.ts` | Ghost opens the editor through it |
| `.pintura-editor` | `packages/ghost/src/open-default-editor.ts` | Ghost sets the font and colours on it |
| `.PinturaModal` | `packages/ghost/src/open-default-editor.ts` | Ghost detects the Close button inside it |

### The website

- `pages.ts` makes its guides from `README.md`, `docs` and `CHANGELOG.md`. Write there, not in
  the pages. `markdown.ts` knows only the Markdown they use, so look at the page after
  using anything new.
- The editor stands in the middle of the first page. A rule for bare elements in `page.css`
  has to leave out `#live-editor`, as the others do.
- Add what people will notice to `CHANGELOG.md`, under the next version.

### Notices of other projects

Parts of the code come from [Kalotyp](https://github.com/magicpages/kalotyp), and the icons
and the names of the emoji from other projects. Their licences ask for their notices in
every copy, so `THIRD-PARTY-NOTICES.md` stays, and `copy-notices.mjs` puts it in each
package. Add to it when something else comes in.
