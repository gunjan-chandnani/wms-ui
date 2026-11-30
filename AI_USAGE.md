# AI usage

## Tools

**Claude Code** (Anthropic's coding agent, model Claude Sonnet 5.5) was used for essentially all of the work in both repositories: reading the brief and drafting the specification/architecture, writing the Django API, the React UI, the Playwright tests, the deployment files and these documents. No other AI tools were used.

## What the tools did

| Task | AI role |
| --- | --- |
| Interpreting the brief, choosing the data model, constraints and API shape | proposed; decisions recorded in DESIGN.md |
| Django models, services, permissions, serializers, seed command, migrations | generated |
| React pages/components, polling hook, CSS | generated |
| Playwright suite (16 tests) and Django tests (9 tests) | generated |
| README/DESIGN/AI_USAGE, `render.yaml`, `evaluation.json` | generated |

## How the output was checked

- **Executed, not assumed.** `python manage.py test` → 9 passed. `npm test` (Playwright, Chromium, real UI + real API + SQLite) → 16 passed, run twice in a row on the same database to confirm repeatability (JSON stats of the second run: expected 16, unexpected 0, skipped 0, flaky 0; the report file is git-ignored).
- **Fresh-database flow** was run as the assignment describes: `migrate --noinput`, `seed_demo` twice (counts stayed at 3 users / 8 pallets / 25 locations / 7 snapshots, i.e. idempotent), then `runserver --noreload`.
- **Manual API probing with curl:** health endpoint, login, dashboard payload, auditor POST to load → 403.
- **Visual check:** screenshots of the map (desktop and 375 px), and dashboard were opened and inspected.
- Tests assert behaviour at the API/DB level too (e.g. after a UI load, the pallet is fetched through the API; after removing a user, their old token returns 401), so they do not merely check that elements exist.

## Problems found and corrected during the work

- A shell heredoc containing quotes silently failed and left the accounts app half-written; files were re-created with the file-writing tool and verified present.
- The first Django test run errored because `force_authenticate(None)` touches the session framework, which this project deliberately does not install; the test was rewritten to use separate `APIClient` instances.
- The UI repository's Vite config had to map three possible API-URL variable names (`VITE_`, `REACT_APP_`, `API_BASE_URL`) because the assignment's evaluator supplies more than one; confirmed by building with the variable set.

## Remaining uncertainty / not verified

- **Hosted deployment** (Render/Postgres/static host) is prepared (`render.yaml`, `DATABASE_URL` support, SPA rewrites) but was **not** executed in this session; the Postgres code path (`DATABASE_URL`, `select_for_update`) has not been run here. Tests were run only against SQLite and Chromium.
- No load/concurrency stress test was run; the race protection relies on DB constraints and is exercised only by reasoning and the sequential conflict tests.
- The author must read and be able to explain the code before submission; the interview may be AI-free. *(Author: confirm here once you have reviewed the code.)*
