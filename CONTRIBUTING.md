# Contributing

## Adding a tracking system

1. Copy `src/adapters/greenhouse/` to `src/adapters/<name>/`.
2. Implement the `Adapter` interface in `src/adapters/types.ts`:
   `detect`, `scanFields`, `fill`, `attachResume`. Never click Submit.
3. Register it in `src/adapters/registry.ts`.
4. Add the host to `content_scripts.matches` in `manifest.config.ts`.
5. Save a cleaned HTML snapshot under `tests/fixtures/<name>/` and add tests.

## Before opening a PR

```sh
npm run lint && npm run format:check && npm test && npm run build
```

CI runs the same checks plus the Playwright load test.
