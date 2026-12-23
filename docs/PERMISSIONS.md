# Permission justifications (for the Chrome Web Store listing)

| Permission                            | Why                                                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                             | Saves the profile, saved answers, corrections and application list on the user's computer.                                       |
| `sidePanel`                           | The main UI lives in the side panel, next to the application form.                                                               |
| `activeTab`                           | Lets the extension fill a form on any other career site, only in the tab where the user clicks the toolbar icon.                 |
| `scripting`                           | Loads the form filler into that tab after the click.                                                                             |
| Host matches                          | Runs automatically only on the application sites below.                                                                          |
| `http://127.0.0.1:11434/*` (optional) | AI drafting with the user's own Ollama on the same computer. Asked for only when they turn it on, removed when they turn it off. |

## Host matches

- Greenhouse: `boards.greenhouse.io`, `job-boards.greenhouse.io`, and both under `eu.greenhouse.io`
- Lever: `jobs.lever.co`, `jobs.eu.lever.co`
- Ashby: `jobs.ashbyhq.com`
- Workday: `*.myworkdayjobs.com`, `*.myworkdaysite.com`
- iCIMS: `*.icims.com`
- Avature: `*.avature.net`

`all_frames` is on because many companies embed their Greenhouse form in their own site.

## Why there is no "all sites" permission

Chrome grants `activeTab` when the user clicks the toolbar icon, and it ends when the tab moves
to another site. The background worker handles that click itself (rather than using
`openPanelOnActionClick`), opens the side panel and loads the filler. The extension therefore
cannot see any other page until it is asked to.
