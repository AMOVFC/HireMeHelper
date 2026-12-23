# HireMeHelper

Manifest V3 Chrome extension (TypeScript, Vite + CRXJS, React) that autofills job
applications. Plan and phase checklist: `docs/ROADMAP.md`.

## Rules

- The extension never clicks Submit or submits a form. Fill, highlight, stop.
- No backend, no network calls with user data. The one exception is AI drafting, which talks
  only to the user's own Ollama at `127.0.0.1:11434` (`src/ai/ollama.ts`).
- AI drafts are never inserted without a click, and never answer legal, pay, visa or EEO
  questions (`USER_ONLY` in `src/apply/questions.ts`).
- Each tracking system is an `Adapter` (`src/adapters/types.ts`) with fixture tests.
- Keep manifest permissions minimal; update `docs/PERMISSIONS.md` when they change.
- TypeScript is pinned to 6.0 because typescript-eslint does not support 7.x yet.

## Commands

`npm run dev` · `npm run build` · `npm test` · `npm run test:e2e` · `npm run lint`
