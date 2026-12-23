# HireMeHelper

A free, open-source Chrome extension that fills job applications in one click.
**You always click Submit.**

![Filling a job application with HireMeHelper](docs/images/demo.gif)

- Fills contact details, education, work history, work authorization and your saved answers
- Attaches your resume
- Outlines required questions it couldn't answer, and lets you correct any match
- Keeps a list of where you applied, with CSV export
- Drafts written answers and cover letters with [Ollama](https://ollama.com) on your own computer (optional)
- Private by design: your profile stays in your browser. No server, no account.
  See the [privacy policy](PRIVACY.md).

## Supported sites

| Site                                  | What it fills                             | Checked on live forms            |
| ------------------------------------- | ----------------------------------------- | -------------------------------- |
| Greenhouse, also inside company sites | The whole form                            | Yes                              |
| Ashby                                 | The whole form                            | Yes                              |
| Lever                                 | The whole form                            | Yes                              |
| Workday                               | One step at a time                        | My Information and My Experience |
| iCIMS                                 | One step at a time                        | Email step only                  |
| Avature                               | The Register page                         | On a saved page                  |
| Any other career site                 | What it recognizes, after a toolbar click | Yes, results vary                |

On career sites it had never seen, it answered 68% of the questions on average (38 forms,
December 2026). Most of the rest were essays, salary questions and questions about one company.
Sites that ask you to sign in or pass a bot check first need you to do that part.

## Install

It isn't in the Chrome Web Store yet. To install it from a release:

1. Download the zip from [Releases](https://github.com/AMOVFC/HireMeHelper/releases) and unzip it.
   If there's no release yet, build it as described under [Develop](#develop).
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.

Then:

1. Click the HireMeHelper icon, choose **Edit profile**, fill it in and click **Save**.
2. Open a job application, click the icon, and click **Fill this application**.
3. Check every answer, finish what's outlined in red, and submit it yourself.

## AI drafting

1. Install Ollama and a model, and start it.
2. In the extension, open **Edit profile**, fill in **Background for AI drafts** and save.
3. Under **AI drafting**, click **Connect to Ollama**. Ollama refuses extensions by default, so
   the page shows a command that allows this one. Run it, restart Ollama and connect again.
4. On an application, the side panel lists the open questions. Draft, check, edit, insert.

Models do make things up, so read every draft. The extension's ID changes if you load it from
another folder, and Ollama then has to allow the new one.

## Develop

Requires Node 22+.

```sh
npm install
npm run dev      # Vite dev server with hot reload
```

Then load the extension in Chrome:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick the `dist/` folder.

| Command               | What it does                                |
| --------------------- | ------------------------------------------- |
| `npm run dev`         | Dev build with HMR into `dist/`             |
| `npm run build`       | Typecheck and production build into `dist/` |
| `npm test`            | Unit tests (Vitest)                         |
| `npm run test:e2e`    | Loads `dist/` in Chromium (Playwright)      |
| `npm run lint`        | ESLint                                      |
| `npm run format`      | Prettier                                    |
| `npm run screenshots` | Store screenshots, from the built extension |

## Layout

```
src/
  background/   service worker (opens the side panel, loads the filler on other sites)
  content/      content script: finds an adapter and fills the page
  ai/           Ollama client, prompts, checks, cover letter PDF
  apply/        finds open questions and the job description, inserts drafts
  adapters/     one module per tracking system, a generic one, and a template
  applications/ the list of jobs applied to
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
