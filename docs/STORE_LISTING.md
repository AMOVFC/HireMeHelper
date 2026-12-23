# Chrome Web Store listing

Copy for the developer dashboard. Permission justifications: [PERMISSIONS.md](PERMISSIONS.md).

**Name:** HireMeHelper

**Summary** (132 characters at most):
Free, open-source Chrome extension that fills job applications in one click. You always click Submit.
(This comes from `description` in `package.json`.)

**Category:** Workflow & Planning. **Language:** English.

**Single purpose:** Fills in job application forms with the user's own saved answers.

## Description

Job applications ask for the same things every time. HireMeHelper fills them in from a profile
you write once.

Click Fill, and it answers what it knows, attaches your resume, and outlines the required
questions it couldn't answer. Then it stops. You check the form and click Submit yourself.

WHERE IT WORKS
• Greenhouse, Workday, Ashby, Lever, iCIMS and Avature
• Most other company career sites: click the toolbar icon on the application page

WHAT IT DOES
• Fills contact details, education, work history, work authorization and your saved answers
• Declines self-identification questions unless you choose otherwise
• Shows which answer each field got, so you can correct it. It remembers for that site
• Keeps a list of where you applied, which you can export as a spreadsheet
• Optional: drafts written answers and cover letters with Ollama, a free AI app that runs on
your own computer. You read and edit every draft before it goes in

WHAT IT NEVER DOES
• Submit an application
• Tick a consent box, or fill in a password
• Send your data to us. There is no server and no account

Free and open source: https://github.com/AMOVFC/HireMeHelper

## Privacy tab

- **Remote code:** No.
- **Data collected by the developer:** none. The dashboard also counts data that is only handled
  on the user's device, so disclose: personally identifiable information, and website content
  (application forms and job descriptions). Self-identification answers may count as health
  information (disability status), so disclose that too.
- **Certify:** not sold to third parties; not used for unrelated purposes; not used for
  creditworthiness or lending.
- **Privacy policy URL:** https://github.com/AMOVFC/HireMeHelper/blob/main/PRIVACY.md

## Images

`npm run build && npm run screenshots` writes them to `docs/images/`, using a made-up applicant
and company. The store wants 1280×800 screenshots.

## Notes for the reviewer

No sign-in is needed. Open any job on `job-boards.greenhouse.io`, click the toolbar icon, choose
**Edit profile**, enter a name and email, save, and click **Fill this application**.
