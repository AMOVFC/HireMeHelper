# Contributing

Bug reports are welcome too. For a form that filled badly, link the job posting and say which
field was wrong. Leave out your own details: issues are public.

## House rules

- The extension never clicks Submit, and never ticks a consent box for the user.
- A wrong answer is worse than a blank one. If a question could mean two things, leave it.
- No servers and no network calls with user data. The only exception is the user's own Ollama.
- Every bug found on a live form gets a test.

## Adding a tracking system

Company sites without an adapter already go through `src/adapters/generic/`. Write an adapter
when a system is common and the generic one gets it wrong.

1. Copy `src/adapters/template/` to `src/adapters/<name>/`, and `tests/unit/template.test.ts`
   to `tests/unit/<name>.test.ts`. The comments in the template say what usually changes.
2. Save a real form under `tests/fixtures/<name>/`, cleaned as described in
   [tests/fixtures/README.md](tests/fixtures/README.md), and test against it.
3. Register the adapter in `src/adapters/registry.ts`.
4. Add its host to `content_scripts.matches` in `manifest.config.ts` and to
   [docs/PERMISSIONS.md](docs/PERMISSIONS.md).
5. Try it on two or three live forms, without submitting, and write down what you learned in
   `docs/adapters/<name>.md`.

What tends to go wrong:

- Setting `.value` alone doesn't register with React. Use `setInputValue` from `src/core/dom.ts`.
- Many dropdowns open only on key-up or mouse-up, so send the whole sequence.
- Some pages rebuild the form while it is being filled. `fillUntilItStays` handles that.

## Fixing a label that isn't recognized

Short labels go in `SYNONYMS` and full questions in `QUESTION_PATTERNS`, both in
`src/matcher/synonyms.ts`. Add the wording to `tests/unit/matcher.test.ts`, along with a similar
question that should _not_ match.

## Before opening a PR

```sh
npm run lint && npm run format:check && npm test && npm run build && npm run test:e2e
```

CI runs the same checks.
