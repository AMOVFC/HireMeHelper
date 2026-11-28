# Ashby adapter

Code: `src/adapters/ashby/`. Tests: `tests/unit/ashby.test.ts`, on forms captured from
live postings (Sierra, Etched, Commure) on 2026-11-28 in `tests/fixtures/ashby/`.

## Form structure

One page at `jobs.ashbyhq.com/<company>/<job id>/application`, rendered by React. No sign-in.

- Each question is a `[data-field-path]` block with a `.ashby-application-form-question-title`
  label. A required question's title has a `_required…` class.
- Built-in fields have fixed paths: `_systemfield_name` (full name), `_systemfield_email`,
  `_systemfield_resume`, `_systemfield_eeoc_gender`, `_systemfield_eeoc_race`,
  `_systemfield_eeoc_veteran_status`. Custom questions have UUID paths and are matched by
  their title.
- Control types: text, email, tel and number inputs; textareas; Yes/No button pairs
  (`.ashby-application-form-input-yesno`, `aria-pressed`); radio and checkbox groups in a
  fieldset; a date picker (`.ashby-application-form-input-date`, typed as MM/DD/YYYY); an
  autocomplete (`input[role=combobox]`, results `[role=option]` in the listbox named by
  `aria-controls`); file uploads.
- The unlabeled file input at the top is "Autofill from resume", which overwrites answers.
  The resume goes only into `#_systemfield_resume`.

## Checked live (2026-11-28, test profile, nothing submitted)

| Form    | Filled              | Left for the user                                   |
| ------- | ------------------- | --------------------------------------------------- |
| Etched  | 15, resume attached | term choice, 3 essays, SAT score                    |
| Commure | 8, resume attached  | none                                                |
| Sierra  | 14, resume attached | essays, name pronunciation, office choice, consents |

Notes from those runs:

- Each company keeps its own school list (Sierra lists "NYU", not "New York University").
  The school fallbacks in the profile cover this.
- React sets a Yes/No button's `aria-pressed` a moment after the click, so the adapter waits
  for it before counting the answer.
- Consent boxes ("I confirm…", AI note-taker consent) are never ticked; required ones are
  outlined.
- A graduation date is filled only when the profile's graduation has a month (`2027-05`).
  A year alone is left for the user rather than guessing a month.
