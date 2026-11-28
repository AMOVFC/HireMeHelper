# Test fixtures

Saved HTML snapshots of real application forms, one folder per tracking system
(`greenhouse/`, `lever/`, `ashby/`, `workday/`). Adapter tests load these offline,
so a site change that breaks an adapter shows up in CI once a fresh snapshot is saved.

Before committing a snapshot, strip anything personal and any tracking scripts.
