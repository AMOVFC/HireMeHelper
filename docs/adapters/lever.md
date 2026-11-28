# Lever adapter

Code: `src/adapters/lever/`. Tests: `tests/unit/lever.test.ts`, on forms captured from
live postings (BestEgg, CesiumAstro, SimbeRobotics) on 2026-11-28 in
`tests/fixtures/lever/`.

## Form structure

One server-rendered page at `jobs.lever.co/<company>/<posting id>/apply`. No sign-in.

- Each question is an `.application-question` with an `.application-label`; required ones
  carry a `.required` marker (✱).
- Fixed fields by name: `name` (full name), `email`, `phone`, `location`, `org` (current
  company), `urls[LinkedIn]`, `urls[GitHub]`, `urls[Portfolio]`, `urls[Twitter]`,
  `urls[Other]`, and EEO `eeo[gender]`, `eeo[race]`, `eeo[veteran]`, `eeo[disability]`,
  `eeo[disabilitySignature]`, `eeo[disabilitySignatureDate]` (MM/DD/YYYY).
- Custom questions are `cards[<uuid>][fieldN]`: radios, checkboxes, selects, text, textareas,
  matched by their label.

## Behavior found on live forms

- **Resume first.** Attaching the resume makes Lever read it ("Analyzing resume...") and
  pre-fill fields. The extension attaches it first, waits for Lever to finish, then fills
  only what is still empty, so your profile never overwrites what you corrected and Lever
  never overwrites the profile.
- **Location.** The box searches `/searchLocations` and stores the pick in a hidden
  `selectedLocation`. The search starts only on a keydown with a real `keyCode`, which the
  extension sends; it then clicks the best result ("New York, NY, USA").
- **Commuting questions** ("within commuting distance to our Wilmington, DE office?") are
  answered like "do you live there": Yes only when the question names your city.
- Consent cards ("I certify… I acknowledge and agree") are never ticked; required ones are
  outlined.

## Checked live (2026-11-28, test profile, nothing submitted)

| Form          | Filled                               | Left for the user                                           |
| ------------- | ------------------------------------ | ----------------------------------------------------------- |
| CesiumAstro   | 15, resume attached, location picked | U.S. Person question, family member, certification consents |
| SimbeRobotics | 11, resume attached                  | internship term                                             |
| BestEgg       | 11, resume attached                  | EAD/OPT/CPT question, commute distance, rising senior       |
