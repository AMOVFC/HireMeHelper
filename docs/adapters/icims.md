# iCIMS adapter

Code: `src/adapters/icims/`. Tests: `tests/unit/icims.test.ts`.

## How it works for the user

iCIMS portals live at `<portal>.icims.com` (usually `careers-<company>`). The form runs in
an iframe, `#icims_content_iframe`, which the content script reaches because it runs in all
frames on `*.icims.com`.

1. **Email step** ("Enter Your Information"): the extension fills the email. You tick the
   consent box and press Next, which runs an hCaptcha. The extension never touches either.
2. **Candidate Profile**: creates your account on that portal. Click Fill once: it uploads
   your resume first, because iCIMS reloads the page on upload and wipes anything typed.
   When the page is back, click Fill again for the rest. You type the password yourself.
3. **Question pages and EEO**: Fill on each. The Submit button appears on a question page
   with no review page after it, so check before pressing it.

## What it fills

Contact details, address, state (through iCIMS's searchable dropdown, and always the
underlying `<select>` that the form posts), phone, yes/no and multiple-choice questions by
their wording, EEO answers (default: decline), and saved answers.

Never touched: passwords, consent and privacy boxes, SMS/marketing opt-ins, the captcha,
the job-search box on the same page.

## Verified live vs. not

- Live, 2026-11-28 (careers-americansystems.icims.com): the job page, its iframe, the Apply
  link, and the email step. With the built extension, the side panel detected the step
  inside the iframe, filled the email, and left the consent box outlined.
- Not yet verified: the Candidate Profile and question pages, which sit behind the hCaptcha
  and an account. Their handling follows open-source notes from live runs (Oct–Nov 2026)
  ([shbernal/atsfill](https://github.com/shbernal/atsfill/blob/main/docs/adapters/icims.md),
  [OjasMishra32/applytwin](https://github.com/OjasMishra32/applytwin/blob/main/playbooks/icims.md),
  [feder-cr/Jobs_Applier_AI_Agent](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/main/src/aihawk/plugins/icims.md)),
  and the tests use `candidate-profile.synthetic.html`. Save a real profile page while
  applying (Ctrl+S, "Webpage, Single File") to replace it.
