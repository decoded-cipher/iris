# Contributing to Iris

## Keep other editors' work out

- Never read or copy another image editor's code, in any form, and don't use its icons, artwork or styles. Reading Ghost's source is fine and often needed.
- The current layout follows an arrangement seen in another editor's public demo and videos. All the code is our own and the icons are [Lucide](https://lucide.dev)'s. Iris gets its own look before a release.
- Kalotyp's rules don't allow following another editor's layout, so don't send layout changes there.

## Making a change

- Keep each pull request to one thing, and each commit to one logical change.
- Use [Conventional Commits](https://www.conventionalcommits.org/), such as `fix(core): prevent canvas leak on destroy`.
- Add tests for new behaviour, and a test that fails without your fix for bugs.
- Don't add runtime dependencies.
- Before opening the pull request, run:

  ```bash
  pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm size
  ```

## Names that must stay

Ghost looks for these exact names, so they can't be renamed. Everything else uses `iris-*`.

| Name | Where | Why |
|---|---|---|
| `window.pintura` | `packages/ghost/src/install-global.ts` | Ghost opens the editor through it |
| `.pintura-editor` | `packages/ui/src/dom/build-shell-dom.ts` | Ghost sets the font and colours on it |
| `.PinturaModal` | `packages/ui/src/dom/build-shell-dom.ts` | Ghost detects the Close button inside it |

They're Ghost's names for its image-editor setting, not a link to the editor of that name.

## Updates from Kalotyp

Iris is a fork, and most names and files differ, so merge updates locally and resolve the conflicts by hand. Don't let GitHub's **Sync fork** button discard our commits. Keep Kalotyp's copyright line in `LICENSE`, and the old `CHANGELOG.md` files, which are its history.
