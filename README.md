# Warehouse Management System: UI

React + TypeScript (Vite) front end for a 5×5 warehouse: live map, load/unload, shuttle status, auditor dashboard and user administration, with role-based access enforced by the Django REST API.

| | |
| --- | --- |
| UI repository | https://github.com/gunjan-chandnani/wms-ui (this repo) |
| API repository | https://github.com/gunjan-chandnani/wms-api (setup README: `README.md` there) |
| Hosted UI | https://wms-ui-blue.vercel.app |
| Hosted API | https://wms-api-lwtw.onrender.com (health check: `/health/`) |
| Browser login URL | https://wms-ui-blue.vercel.app/login |
| Documents | [DESIGN.md](DESIGN.md) · [AI_USAGE.md](AI_USAGE.md) |

**Runtimes:** Node.js 20+ (tested on 22.15), npm 10; API needs Python 3.11+ (tested on 3.13).
**Demo users:** `demo_admin`, `demo_auditor`, `demo_technician` (passwords are supplied separately in the submission form and are not stored in this repo).

## Run locally

**Prerequisites:** Node.js 20+ and Python 3.11+. Choose your own disposable demo passwords (12-128 characters, no whitespace). They are read from environment variables and are never stored in the repository.

1. **API** (from the API repository; see its README for details):

```bash
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export EVAL_ADMIN_PASSWORD='<password-1>' EVAL_AUDITOR_PASSWORD='<password-2>' EVAL_TECHNICIAN_PASSWORD='<password-3>'
python manage.py migrate --noinput
python manage.py seed_demo
python manage.py runserver 127.0.0.1:8000 --noreload
```

2. **UI** (this repository):

```bash
npm install
VITE_API_BASE_URL=http://127.0.0.1:8000 npm start      # http://127.0.0.1:5173
```

3. Open http://127.0.0.1:5173/login and sign in as `demo_admin`, `demo_auditor` or `demo_technician` with the passwords from step 1.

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

### Recorded results

Run on my machine (Windows 11, Node 22.15, Python 3.13, API on SQLite) on 2026-12-01:

| Suite | Command | Result |
| --- | --- | --- |
| Playwright end-to-end (Chromium) | `npm test` | **17/17 passed locally**, 0 failed, 0 skipped. Re-run several times on the same database; the final runs each passed 17/17. (An earlier 16-test version, before the setup page was added, also passed 16/16.) |
| Django API tests | `python manage.py test` (in the API repo) | **11/11 passed locally** |

**Hosted Playwright tests were NOT run.** The suite was executed only against the local UI and local API (SQLite). It was deliberately not pointed at the hosted deployment, because it creates and removes pallets and users, which would leave test activity in the hosted demo data. The hosted deployment was checked only with read-only requests (health check, CORS preflight, and signing in as each role in a browser) and should be checked by hand.

## Known limitations

- **Free-tier cold start:** the hosted API runs on Render's free plan, which spins the service down after about 15 minutes of inactivity. The first request after a pause (including the first sign-in) can take 50 seconds or more while it wakes up; the UI may show "Cannot reach the server" until it does, and a reload fixes it. The hosted database is a free external Postgres. Once awake, polling resumes automatically.
- Hosted data is persistent (Postgres), but anyone with the demo logins can change it, so the stock may differ from the seeded sample values.
- Local runs use SQLite and the hosted API uses Postgres; the Playwright suite has only been run against SQLite.
- Sync is polling (map every 3 s, dashboard/shuttle every 5 s), not WebSockets.
- Auth token is stored in `localStorage` and has no expiry (it is revoked on logout, password reset and access removal). A hardened deployment would use short-lived tokens or HttpOnly cookies.
- No password self-service, no audit-log screen beyond *Recent activity*, no shuttle status editing (out of scope per the brief).
- Playwright covers Chromium only. Shuttle-fault blocking is covered by the Django tests, not by an E2E test.
- See [DESIGN.md](DESIGN.md) for deferred work.
