# HireMeHelper

A free, open-source Chrome extension that fills job applications in one click.
**You always click Submit.**

- Fills Greenhouse, Workday and Ashby forms; Lever and iCIMS are next (see [docs/ROADMAP.md](docs/ROADMAP.md))
- Attaches your resume
- Highlights anything it couldn't answer
- Private by design: your profile stays in your browser. No server, no account.

## Develop

Requires Node 22+.

```sh
npm install
npm run dev      # Vite dev server with hot reload
```

Then load the extension in Chrome:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `dist/` folder.

| Command            | What it does                                |
| ------------------ | ------------------------------------------- |
| `npm run dev`      | Dev build with HMR into `dist/`             |
| `npm run build`    | Typecheck and production build into `dist/` |
| `npm test`         | Unit tests (Vitest)                         |
| `npm run test:e2e` | Loads `dist/` in Chromium (Playwright)      |
| `npm run lint`     | ESLint                                      |
| `npm run format`   | Prettier                                    |

## Layout

```
src/
  background/   service worker (opens the side panel)
  content/      content script: finds an adapter and fills the page
  adapters/     one module per tracking system + registry
  matcher/      generic label to profile-key matching
  core/         profile types, storage, messages
  sidepanel/    React side panel UI
  options/      React profile editor
tests/
  unit/         Vitest
  e2e/          Playwright
  fixtures/     saved HTML forms per tracking system
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). New tracking systems are welcome.

## License

[MIT](LICENSE)
