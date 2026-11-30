# Warehouse Management System: UI

React + TypeScript (Vite) front end for a 5×5 warehouse: live map, load/unload, shuttle status, auditor dashboard and user administration, with role-based access enforced by the Django REST API.

| | |
| --- | --- |
| UI repository | <UI_REPO_URL> (this repo) |
| API repository | <API_REPO_URL> (setup README: `README.md` there) |
| Hosted UI / API / login | <HOSTED_UI_URL> · <HOSTED_API_URL> · <HOSTED_UI_URL>/login *(fill in after deployment)* |
| Documents | [DESIGN.md](DESIGN.md) · [AI_USAGE.md](AI_USAGE.md) |

**Runtimes:** Node.js 20+ (tested on 22.15), npm 10; API needs Python 3.11+ (tested on 3.13).
**Demo users:** `demo_admin`, `demo_auditor`, `demo_technician` (passwords are supplied out-of-band, not stored in this repo).

## Run locally

1. Start the API (see the API README): `migrate`, `seed_demo`, `runserver 127.0.0.1:8000 --noreload`.
2. Start the UI:

```bash
npm install
npm start            # http://127.0.0.1:5173
```

| Variable | Used by | Meaning |
| --- | --- | --- |
| `VITE_API_BASE_URL` / `REACT_APP_API_BASE_URL` / `API_BASE_URL` | UI build/dev server (first one set wins) | API origin, default `http://127.0.0.1:8000` |
| `HOST`, `PORT` | dev server | default `127.0.0.1`, `5173` (fails fast if the port is taken) |
| `UI_BASE_URL` / `BASE_URL` | Playwright | UI origin to test, default `http://127.0.0.1:5173` |
| `API_BASE_URL` | Playwright | API origin, default `http://127.0.0.1:8000` |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | Playwright | demo logins (usernames default to `demo_*`; passwords required) |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | Playwright | JSON report path, default `playwright-report/results.json` |

Because the API URL is compiled into the bundle by Vite, set it before `npm start` / `npm run build`.

## Tests (Playwright, Chromium)

The suite drives the real UI against the real API and database; nothing is mocked. The UI and API must already be running (the config has no `webServer`, as required).

```bash
npx playwright install chromium     # once
export EVAL_ADMIN_PASSWORD=... EVAL_AUDITOR_PASSWORD=... EVAL_TECHNICIAN_PASSWORD=...   # same values the API was seeded with
export API_BASE_URL=http://127.0.0.1:8000 UI_BASE_URL=http://127.0.0.1:5173
npm test
```

**What it covers (17 tests):** login failure and redirect; first-time setup closed once accounts exist; session persistence/logout; technician load → map/details → unload with the database checked through the API; dialog validation and server-side conflicts (duplicate pallet number, occupied location, invalid values, A1, unknown cell); backend 403s for auditor/technician; UI hiding of forbidden pages; shuttle page matches the DB for all three roles; dashboard counts, 7-bar chart and live updates; two browser sessions seeing each other's changes within 5 s; stale-screen unload; admin creating, re-roling and removing a user (token revoked, login blocked) and the self-removal guard; a 375 px mobile layout (no horizontal scroll, tappable cells).

**Isolation:** tests create pallets named `E2E-…` and unload them in `afterEach`, so the suite is repeatable on one database. Tests that create users leave them deactivated (users are never deleted, to keep history). Do not point the suite at a database whose demo data you care about; the *Recent activity* list will contain the test loads/unloads.

**Recorded results** (my machine, Windows 11, Node 22.15, Python 3.13, API on SQLite, run on 2026-12-01):

| Run | Result |
| --- | --- |
| 1 | 16 passed (before the setup page was added; ≈1.0 min) |
| 2 (after adding first-time setup; re-run on the same database) | 17 passed, 0 failed, 0 skipped (≈46 s) |

Backend unit/API tests: `python manage.py test` → 9 passed. Results against the **hosted** deployment have not been recorded yet.

## Known limitations

- Hosted free tiers sleep when idle (first request after a pause can take up to a minute); polling resumes automatically.
- Sync is polling (map every 3 s, dashboard/shuttle every 5 s), not WebSockets.
- Auth token is stored in `localStorage` and has no expiry (it is revoked on logout, password reset and access removal). A hardened deployment would use short-lived tokens or HttpOnly cookies.
- No password self-service, no audit-log screen beyond *Recent activity*, no shuttle status editing (out of scope per the brief).
- Playwright covers Chromium only. Shuttle-fault blocking is covered by the Django tests, not by an E2E test.
- See DESIGN.md for deferred work.
