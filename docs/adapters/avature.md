# Avature adapter

Code: `src/adapters/avature/`. Tests: `tests/unit/avature.test.ts`, on Intuit's "Register"
page (`intuit.avature.net`), saved by the user on 2026-11-28 before filling, in
`tests/fixtures/avature/`.

## Form structure

Server-rendered. Each field is a `.fieldSpec` block (`isRequired` when required) with a
`<label for>`:

- Text, email, tel and URL inputs; real `<select>`s (country, state, degree, yes/no).
- Radio groups (`role=radiogroup`) whose question sits in `#<id>-description`, not the legend.
- `type=month` inputs for work dates (`YYYY-MM`).
- select2 search boxes (`AutoCompleteField`) for long server-side lists such as schools:
  open `.select2-selection`, type into `.select2-search__field`, pick a
  `.select2-results__option`.
- Repeatable sections (education, work) use ids `<section>-<field>-<n>`; `-sample` ids are
  hidden templates, and an outer `.fieldSpec` wraps each section.
- Some fields start `hidden` and appear after an earlier answer (a degree reveals the school
  box), so the page is re-scanned after each answer.

## What it fills

Preferred first and last name, email, mobile phone, LinkedIn, home country, state, city, zip;
education (degree, school, "did you graduate?" and "actively pursuing?" from the graduation
date); work (employer, title, current position, start and end months).

Never touched: passwords (the Register page creates an account), the privacy agreement,
the talent-community and text-message opt-ins.

## Not yet covered

- Avature also runs career sites on companies' own domains; only `*.avature.net` is matched.
- Pages after Register (questions, resume upload) haven't been seen yet.
- Only the first education and work entries are filled; more need the section's Add button.
