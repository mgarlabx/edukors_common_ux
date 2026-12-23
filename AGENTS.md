# Edukors Common UX: instructions for AI agents

The shared foundation of the Edukors desktop apps (Text, Slides and Graph Editors): shell, files, formatting, icons,
translations, document package, Electron host and AI assistant. Plain JavaScript, no build step.

**Every commit on `main` reaches the next release of every app.** There are no versions or tags. Before changing
something shared, look for its uses in the three editors, and keep the contract with the apps compatible.

## Commands

Node.js 22.12 or later.

```sh
npm install
npm test             # all tests (node --test); no account needed
npm run dev          # the demo in a browser, with a fake AI service
npm run desktop      # the demo in an Electron window
```

To try a change in an app, run `npm link ../edukors_common_ux` in that app's folder, with both side by side.

## Where things are

| Path | What |
| --- | --- |
| `src/shell/` | Page, toolbar, tabs, panels, Settings, Help; `boot.js` loads everything in order |
| `src/files/`, `desktop/` | Save, open, drafts, updates; the Electron host |
| `src/ai/` | The assistant: runtime, protocol, screens |
| `src/package/` | The document package (`.etex`, `.eslx`, `.egrx`) |
| `src/i18n/translations.js` | Interface texts |
| `demo/` | A sample app that follows the same contract |

## Rules

- Apps receive only `src/` and `desktop/`: nothing there may depend on other folders.
- Page code never calls Electron directly; it goes through `EdukorsDesktop`.
- Everything works on macOS, Windows and Linux. Labels never name one platform's tool.
- Every interface text exists in every language of `translations.js`, with the same keys.
- Automated tests that drive the AI use `--data-dir` with an empty folder, never real accounts.
- Documentation and comments in English. Update the matching document in the same change.

## Read before changing

| Subject | Document |
| --- | --- |
| Rules for every app, translations, releases | `README.md` |
| Shell and the contract with the apps | `docs/common-shell.md` |
| AI assistant; its runtime | `docs/ai.md`; `src/ai/runtime/README.md` |
| Document package and notes | `docs/document-package.md` |
| Icons | `src/icons/README.md` |
