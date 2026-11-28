# Roadmap

Source of truth: the "HireMeHelper Roadmap" doc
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
- [x] Push to GitHub and see CI go green
- [x] Toolbar icons (16/32/48/128 px) in `public/icons/`, wired into the manifest (`npm run icons`)

**Gate:** CI passes and the extension loads unpacked.

### 2. Greenhouse MVP (Dec 8 to 21)

- [x] Profile editor in the options page (contact, education, work, authorization, EEO)
- [x] JSON export and import in the options page
- [x] Resume stored in IndexedDB, served to the content script by the background worker
- [x] Greenhouse adapter: `scanFields`, `fill`, `attachResume` (via `DataTransfer`)
- [x] Dropdowns that register on live forms (see "Learned on live forms" below)
- [x] EEO answers default to decline; unfilled required fields outlined red
- [x] Fallback answers per field, tried in order when a dropdown lacks the main one
- [x] Relocation, on-site and "already live there" kept as separate answers
- [x] Greenhouse fixture in `tests/fixtures/greenhouse/` with adapter tests
- [x] Content script runs in iframes, for career sites that embed Greenhouse
- [ ] Try it on the older `boards.greenhouse.io/embed/job_app` form and add a fixture
- [ ] Cover letter attach (separate file in the profile)

**Gate:** fills the Addepar and PDT forms end to end. Use it on your own applications.
Checked 2026-11-28 on PDT job 8290904 with a test profile: 16 fields filled, resume
attached, only the two essay questions left (outlined). Addepar has no open Greenhouse
jobs right now.

#### Learned on live forms

- Greenhouse's dropdowns open only when a key-up or mouse-up arrives, so synthetic
  presses send key-down and key-up. Setting `.value` alone never registers.
- Typing to filter, then Enter on the first match, works. Moving down with ArrowDown is
  unreliable, so any other option is clicked (mousedown, mouseup, click).
- Discipline lists vary (some have no "Software Engineering"), hence fallback answers.
- On-site questions come in several wordings, and "willing to relocate" is not the same
  answer as "already live there".

### 3. More tracking systems (Dec 22 to Jan 18)

Ordered by how often each system appears in the 2027 college job lists (see "Which systems
matter" below).

- [x] Workday adapter, one step at a time (see [docs/adapters/workday.md](adapters/workday.md))
- [x] Profile: street address, state, postal code, phone type, how did you hear, worked here before
- [x] Built-in answer synonyms (Mobile/Cellular, United States/United States of America, degrees)
- [x] Saved answers also match when one question contains the other
- [x] Workday My Information checked on a real NVIDIA page (fixture saved)
- [x] Workday My Experience checked on a real NVIDIA page (fixture saved)
- [ ] Workday questions and disclosures checked on real pages
- [x] Ashby adapter + fixtures from three live forms, checked live (see [docs/adapters/ashby.md](adapters/ashby.md))
- [x] iCIMS adapter (see [docs/adapters/icims.md](adapters/icims.md)); email step checked live
- [ ] iCIMS Candidate Profile and question pages checked live, with saved pages as fixtures
- [x] Lever adapter + fixtures from three live forms, checked live (see [docs/adapters/lever.md](adapters/lever.md))

- [x] Avature adapter (Intuit's Register page, saved by the user; see [docs/adapters/avature.md](adapters/avature.md))

**Gate:** Greenhouse, Workday, Ashby and iCIMS, each with fixture tests in CI. Lever follows
if time allows.

#### Which systems matter

Share of application links in [speedyapply/2027-SWE-College-Jobs](https://github.com/speedyapply/2027-SWE-College-Jobs)
and [speedyapply/2027-AI-College-Jobs](https://github.com/speedyapply/2027-AI-College-Jobs),
counted 2026-11-28. The rest (59–69%) are company career sites and homepages, which the
generic matcher in Phase 4 covers.

| System          | SWE intern | SWE new grad | AI/ML |
| --------------- | ---------- | ------------ | ----- |
| Workday         | 19%        | 15%          | 19%   |
| Greenhouse      | 7%         | 5%           | 5%    |
| Ashby           | 5%         | 2%           | 2%    |
| iCIMS           | 4%         | 4%           | 3%    |
| Lever           | 2%         | 1%           | 1%    |
| SmartRecruiters | 1%         | 1%           | 1%    |

#### Where fixtures come from

The same lists link hundreds of live Greenhouse, Ashby and Lever forms that open without
signing in, so fixtures for those are saved straight from them. Workday and iCIMS need a
signed-in session, so their fixtures come from pages the user saves while applying.
The lists have no license: link to them and read them, never copy their contents into
this repo.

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

Notes for its job feed:

- The speedyapply 2027 lists are Markdown on GitHub, updated daily, and safer to read than
  scraping job boards. They have no license, so ask the maintainers before building on them.
  SpeedyApply also sells its own autofill extension.
- [JobSpy](https://github.com/speedyapply/JobSpy) (MIT, Python) scrapes LinkedIn, Indeed,
  Glassdoor and others through proxies to avoid blocking. That breaks those sites' terms,
  the risk this roadmap rules out for a paid product, so don't use it.
