# Workday adapter

Code: `src/adapters/workday/`. Tests: `tests/unit/workday.test.ts`.

## How it works for the user

Workday's apply flow is one step per page: My Information, My Experience, Application
Questions, Voluntary Disclosures, sometimes Self Identify, then Review. Workday requires an
account per company, so the user signs in and picks **Apply Manually** first. Then, on each
step: **Fill this step** in the side panel → review → **Save and Continue** (the user's click)
→ Fill again. The extension never presses Save and Continue or Submit.

## What it fills

| Step                  | Fields                                                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| My Information        | How did you hear (search prompt, nested categories), previously worked here, country (first, since it redraws the address), name, address, state, postal code, phone type, country phone code, phone number without the country code |
| My Experience         | Adds work and education entries to match the profile, then fills title, company, "I currently work here", from/to dates, description; school, degree, field of study, GPA, graduation year; resume upload; LinkedIn                  |
| Application Questions | Matched by question text: work authorization, sponsorship, relocation, on-site, then saved answers                                                                                                                                   |
| Voluntary Disclosures | Gender, Hispanic/Latino, race/ethnicity, veteran status (default: decline)                                                                                                                                                           |
| Self Identify         | Name, today's date, disability status (default: decline)                                                                                                                                                                             |

Names: the Legal Name section gets the profile's legal name (every given name and surname);
"I have a preferred name" is ticked when the user goes by another name, and the preferred
fields it reveals get that name.

Never touched: terms and consent boxes (outlined if required, the user ticks them),
SMS/marketing opt-ins, phone extension, local-script names.

## Widget behavior

Workday's markup and quirks were not observed here first-hand: Workday needs a signed-in
account to reach the form. They come from open-source projects that drove live tenants in
Oct–Nov 2026, notably
[ShahaanK/workday-autopilot `docs/WORKDAY_DOM.md`](https://github.com/ShahaanK/workday-autopilot/blob/main/docs/WORKDAY_DOM.md)
and [shbernal/atsfill `docs/adapters/workday.md`](https://github.com/shbernal/atsfill/blob/main/docs/adapters/workday.md).

- Fields sit in `[data-automation-id^="formField-"]` wrappers; `data-fkit-id` is the field id
  (`name--legalName--firstName`). Entry fields carry a page-wide counter
  (`workExperience-12--jobTitle`), which the adapter turns into an entry index.
- Dropdown: `button[aria-haspopup=listbox]`; click, wait for `li[role=option]` in the element
  named by `aria-controls`, click the option.
- Prompt: native value setter, then Enter with `keyCode` forced to 13 (Workday checks it);
  results are `[data-automation-id=promptOption]`, possibly categories whose children appear
  after a click; picks show as `[data-automation-id=selectedItem]`.
- Dates: year first, then month (re-queried), since setting the year re-renders the section.
- Resume: `DataTransfer` into `input[data-automation-id=file-upload-input-ref]`.

## Checked on real pages

- **My Information** (NVIDIA, 2026-11-28): the user ran the extension while applying and saved
  the page. All fields mapped as expected. Two required questions were outlined: "How did you
  hear about us" and "previously worked for NVIDIA". That exposed a bug: a picked chip in
  another prompt field (Country Phone Code) uses the same `promptOption` markup as search
  results, and was taken for a result. The search now only counts rows in the open list.
  The page, with personal details replaced, is `tests/fixtures/workday/nvidia-my-information.html`.
- **My Experience** (NVIDIA, 2026-11-28, saved by the user): Degree dropdowns failed because
  their buttons don't name their list (no `aria-controls`) and the code fell back to the first
  `role=listbox` on the page, which was Field of Study's picked chips. Only a list that opens
  after the click counts now. A work "From" date stayed empty; dates are now checked against
  Workday's "current value is …" note and typed digit by digit if a pasted value didn't take.
  Education "From" years (required here) now come from the profile's education start.
  The page, with every value blanked, is `tests/fixtures/workday/nvidia-my-experience.html`.
- Not yet seen for real: Application Questions, Voluntary Disclosures, Self
  Identify. Their tests still use the stand-in in `tests/unit/workday.test.ts`. When a field
  fills wrong, save that step's page (Ctrl+S) and add it under `tests/fixtures/workday/`.
