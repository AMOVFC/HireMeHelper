# Roadmap

Source of truth: the "Job Autofill Extension Roadmap" doc
(https://claude.ai/artifact/SXWV3KxirbnpEUKK5dQKbT). This file mirrors it for the repo.

**Goal:** ship v1.0 to the Chrome Web Store by **2027-02-09**. About 8 hours a week.
Each phase ends with a gate you can demo.

## Principles

- **The human clicks Submit.** The extension fills, highlights what it couldn't answer, and stops.
- **Private by design.** Profile and resume stay in the browser. No backend, no account.
- **Adapters, not hacks.** One small, tested module per tracking system.
- **Works on every page.** Unsupported sites fall back to generic label matching.

## Phases

### 1. Setup (Dec 1 to 7)

- [x] Repo, MIT license, README
- [x] Vite + CRXJS scaffold, MV3 manifest, empty side panel and options page
- [x] Adapter interface, profile types, field-matcher stub
- [x] Vitest unit tests, Playwright extension-load test
- [x] GitHub Actions: lint, format, test, build, e2e on PRs; zip on tags
- [ ] Push to GitHub and see CI go green
- [ ] Toolbar icons (16/32/48/128 px) in `public/icons/`, wired into the manifest

**Gate:** CI passes and the extension loads unpacked.

### 2. Greenhouse MVP (Dec 8 to 21)

- [ ] Profile editor in the options page (contact, education, work, authorization, EEO)
- [ ] JSON export and import in the options page
- [ ] Resume PDF stored in IndexedDB
- [ ] Greenhouse adapter: `scanFields`, `fill`, `attachResume` (via `DataTransfer`)
- [ ] Real input events for React-style selects (not just `value =`)
- [ ] EEO answers default to decline; unfilled fields outlined red
- [ ] Greenhouse fixtures in `tests/fixtures/greenhouse/` with adapter tests

**Gate:** fills the Addepar and PDT forms end to end. Use it on your own applications.

### 3. More tracking systems (Dec 22 to Jan 18)

- [ ] Lever adapter + fixtures
- [ ] Ashby adapter + fixtures
- [ ] Workday adapter: multi-step state machine + fixtures
- [ ] Saved-answers bank (sponsorship, start date, relocation, ...)

**Gate:** 4 adapters, each with fixture tests in CI.

### 4. Generic matcher and tracker (Jan 19 to Feb 1)

- [ ] Fuzzy label matching over label, name and placeholder
- [ ] Per-site corrections remembered locally
- [ ] On-demand injection on unsupported sites (`activeTab` + `scripting`)
- [ ] Local application tracker (job, date, site) logged on Submit, CSV export

**Gate:** fills at least 70% of fields on 10 random company career pages.

### 5. AI answers, optional (Feb 2 to 8)

- [ ] Bring-your-own API key, stored locally
- [ ] Draft essay answers from profile + job description into the field for editing
- [ ] Never submits on its own

**Gate:** drafted answers stay under each question's word limit.

### 6. v1.0 launch (Feb 9)

- [ ] README with a 20-second GIF, install steps and a supported-sites table
- [ ] Privacy policy page (no data leaves the device)
- [ ] Chrome Web Store listing: screenshots, minimal permissions, justification for each
- [ ] CONTRIBUTING guide plus adapter template
- [ ] Project page on andrecardoso.me
- [ ] Posts on Show HN, r/cscareerquestions, r/csMajors
- [ ] Add to resume with real numbers: installs, stars, supported sites

## Later: paid desktop app

Out of scope for v1. A batch-review tool (the user approves each batch), never a
hidden auto-submit bot. See the roadmap doc for the reasoning and pricing.
