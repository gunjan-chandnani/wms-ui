# AI usage

## Tools

**Claude Code** (Anthropic's coding agent, model Claude Sonnet 5.5) was used for essentially all of the work in both repositories: reading the brief and drafting the specification/architecture, writing the Django API, the React UI, the Playwright tests, the deployment files and these documents. No other AI tools were used for the code.

## What the tools did

| Task | AI role |
| --- | --- |
| Interpreting the brief, choosing the data model, constraints and API shape | proposed; decisions recorded in DESIGN.md |
| Django models, services, permissions, serializers, seed command, migrations | generated |
| React pages/components, polling hook, CSS | generated |
| First-time setup page and endpoint | generated |
| Playwright suite (17 tests) and Django tests (11 tests) | generated |
| README/DESIGN/AI_USAGE, `render.yaml`, `evaluation.json` | generated |
| Deployment (Neon Postgres, Render API, Vercel UI) | the agent gave step-by-step instructions, read the deploy logs I pasted, and ran read-only checks against the hosted URLs; the actions in the Render/Vercel/Neon dashboards and the GitHub pushes were done by me |

## How the output was checked

- **Executed, not assumed (local).** `python manage.py test` → **11/11 passed**. `npm test` (Playwright, Chromium, real UI + real API + SQLite) → **17/17 passed**, re-run several times on the same database to confirm repeatability (JSON stats: 17 expected, 0 unexpected, 0 skipped, 0 flaky; the report files are git-ignored). An earlier 16-test suite also passed before the setup page was added.
- **Fresh-database flow** was run as the assignment describes: `migrate --noinput`, `seed_demo` twice (counts stayed at 3 users / 8 pallets / 25 locations / 7 snapshots, i.e. idempotent), then `runserver --noreload`. The first-time setup flow was also exercised in a browser against a separate empty database.
- **Manual API probing with curl:** health endpoint, login, dashboard payload, auditor POST to load → 403.
- **Visual check:** screenshots of the map (desktop and 375 px) and the dashboard were opened and inspected.
- Tests assert behaviour at the API/DB level too (e.g. after a UI load, the pallet is fetched through the API; after removing a user, their old token returns 401), so they do not merely check that elements exist.
- **Hosted deployment (read-only checks):** `/health/` returned ok; an anonymous API call returned 401; all three demo accounts logged in; a CORS preflight from the Vercel origin was first seen to be *rejected* and, after `CORS_ALLOWED_ORIGINS` was set, to be allowed; a headless browser then signed in on the hosted UI as technician (map loaded), auditor (7-bar dashboard, no Load button) and admin (Users table). The hosted UI bundle was confirmed to point at the hosted API.

## Problems found and corrected during the work

- A shell heredoc containing quotes silently failed and left the accounts app half-written; files were re-created with the file-writing tool and verified present.
- The first Django test run errored because `force_authenticate(None)` touches the session framework, which this project deliberately does not install; the test was rewritten to use separate `APIClient` instances.
- The UI's Vite config maps three possible API-URL variable names (`VITE_`, `REACT_APP_`, `API_BASE_URL`) because the assignment's evaluator supplies more than one; confirmed with a production build using `REACT_APP_API_BASE_URL`.
- After adding the first-time setup page, 7 of 17 Playwright tests failed: the setup-status call on the login page and the tests' repeated logins were exhausting the 60/min login rate limit. Fixed by rate-limiting only the setup POST and caching one token per role in the test helpers (with an explicit cache reset after the logout test). Re-run: 17/17.
- The first Render deploy failed. The log showed `EVAL_ADMIN_PASSWORD must be 12-128 characters with no whitespace`: the seed command's validation rejected the value that had been entered. Correcting the environment variable fixed it. The initial `DJANGO_ALLOWED_HOSTS` guess also had to be corrected to the real Render hostname.

## Remaining uncertainty / not verified

- **Hosted Playwright tests were not run** (see README). Local test results do not prove the hosted deployment works end to end.
- Locally everything ran on **SQLite**. On the hosted Postgres, migrations, seeding, login and read endpoints were confirmed working, but load/unload writes there were not verified by an automated test, and `select_for_update` row locking (meaningful only on Postgres) was not stress-tested.
- No load/concurrency stress test was run; the race protection relies on DB constraints and is exercised only by reasoning and the sequential conflict tests.
- The hosted demo passwords were generated with the AI agent during the chat session; they are not stored in either repository.
- The author must read and be able to explain the code before submission; the interview may be AI-free. *(Author: confirm here once you have reviewed the code.)*
