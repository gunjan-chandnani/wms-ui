# Design

## 1. Interpretation of the brief

A single-site warehouse floor of 25 cells (A–E × 1–5). A1 is a transfer point that never holds stock; the other 24 cells hold one pallet each. Operations are instantaneous: **Load** = palletise at A1 then move to a chosen free cell; **Unload** = return the pallet to A1, where it leaves stock (no tray-clear step, so nothing is stored for A1).

Three roles: **admin** (everything), **auditor** (read-only + dashboard), **technician** (load/unload). Everyone can see the map, pallet details and shuttle.

## 2. Architecture

```
React + TS (Vite)  ──HTTPS/JSON, Authorization: Token──▶  Django REST Framework  ──▶  SQLite (local) / Postgres (hosted)
  pages · polling hook · API client                       accounts app · warehouse app (services layer)
```

- **API** (`wms-api`): `accounts` (user model with `role`, login/logout, user admin) and `warehouse` (models, `services.py` for every state change, thin views). Permission classes `IsAdmin`, `CanOperate`, `CanAudit` are the actual enforcement; the roles are re-read from the database on each request, so role changes and access removal apply immediately.
- **UI** (`wms-ui`): `api/client.ts` (single fetch wrapper, typed errors), `auth/AuthContext` (session + `can` flags that mirror the backend), `hooks/usePolled` (polling), components (`WarehouseGrid`, `LoadDialog`, `UnloadDialog`, `OccupancyChart`, `Modal`) and one page per feature.
- **Auth**: DRF token auth. Chosen over cookies/JWT because the hosted UI and API are on different origins, it needs no CSRF handling, and tokens can be revoked server-side (deleted on logout, password reset, deactivation).

## 3. Data model

| Table | Key fields | Notes |
| --- | --- | --- |
| `User` | username, password hash, `role`, `is_active` | `is_active=false` is "access removed"; rows are kept for audit history. |
| `Location` | `code` (unique), column, row, `is_transfer_point` | 25 rows created by a data migration. |
| `Pallet` | pallet_number, barcode, item_name, quantity, `status` (in_stock/unloaded), `location` FK, loaded_by/at, unloaded_by/at | Unloaded pallets are **kept** as history. |
| `StockEvent` | kind (load/unload), pallet, location, performed_by, created_at | Append-only; feeds *Recent activity*. |
| `OccupancySnapshot` | `date` (unique), occupied, free, source (sample/recorded) | Feeds the 7-day chart. |
| `Shuttle` | identifier, status, battery_percent | One row, read-only in the app. |

Integrity is enforced by the database, not just code: **conditional unique constraints** on `Pallet` while `status='in_stock'` for `location`, `pallet_number` and `barcode`, plus `quantity >= 1`. "A storage location holds one pallet" therefore holds even under a race.

## 4. Workflows, validation and failure handling

**Load** (`POST /api/pallets/load/`, technician/admin): pallet number (letters/digits/`.`/`_`/`-`, ≤32, stored upper-case), barcode (same charset, 4–64), item name (1–100, trimmed), quantity (integer 1–100 000), destination (A1–E5). Inside one transaction the service: checks the shuttle is usable, locks the location row, then refuses with a specific `409` + code for: occupied location, duplicate in-stock pallet number, duplicate in-stock barcode. A race that slips past those checks hits the DB constraints and is reported as `concurrent_modification` (409). Targeting A1 → 400; unknown cell → 404/400. The dialog validates the same rules client-side, shows field errors, keeps the dialog open on failure, and refreshes the map after a 409 so the user sees what changed.

**Unload** (`POST /api/locations/<code>/unload/`): refuses A1 (400), empty location (409 `location_empty`), shuttle unavailable (503). The UI sends the `pallet_id` it displayed; if the pallet there has changed since (another session unloaded and reloaded), the server answers 409 `stale_pallet` instead of unloading someone else's pallet. Success marks the pallet `unloaded` (kept as history) and logs an event.

**Shuttle**: if its status is *maintenance* or *fault*, load/unload return 503 (`shuttle_unavailable`): a shuttle that cannot move cannot move pallets. Other statuses and the battery level do not block. Status/battery are not editable in the app (per brief); they live in the database and can be changed with Django tooling.

**Identifier reuse**: after a pallet is unloaded its number/barcode and location become reusable (constraints apply only to in-stock rows), matching real life where a pallet number returns after being emptied.

**Users**: admin creates users (username 3–30 chars, case-insensitively unique; password ≥10 chars with Django's common/numeric checks), changes roles, resets passwords (revokes the user's token), removes access (deactivation + token revoked, `DELETE`) or restores it. An admin **cannot** change, reset or remove their own account, which guarantees there is always an active admin. The login endpoint returns one generic message for unknown user, wrong password and removed user, and is rate-limited.

**Permissions matrix** (enforced in the API; the UI only hides what the API would reject):

| | Map/pallets/shuttle | Load/Unload | Dashboard | Users |
| --- | --- | --- | --- | --- |
| admin | ✔ | ✔ | ✔ | ✔ |
| auditor | ✔ | ✘ 403 | ✔ | ✘ 403 |
| technician | ✔ | ✔ | ✘ 403 | ✘ 403 |

**Freshness**: the map polls every 3 s (requirement: ≤5 s) while the tab is visible and refreshes immediately when it becomes visible again; the dashboard and shuttle poll every 5 s. Requests never overlap; on a network error the last known state stays on screen with a warning.

**Accessibility/responsive**: cells print "Free" / "Occupied" / "A1 Transfer" in addition to colour (A1 also has a dashed border); dialogs use native `<dialog>` (focus trap, Esc); the grid scales to 375 px wide screens and the layout stacks the details panel under the map on phones.

## 5. What the history chart means

Each bar is one **calendar day** (in `APP_TIME_ZONE`, default Asia/Kolkata) showing **end-of-day** counts of occupied and free storage locations; they always sum to 24.

- **Today** is the *live* count (the day is not over).
- Every load/unload updates today's stored snapshot, so the last operation of a day becomes that day's end-of-day value (`source = recorded`).
- A past day with no snapshot (nothing happened, or the free-tier server was asleep) **carries forward** the previous day's value, which is correct because occupancy only changes through operations.
- **The six days before the first run are synthetic sample data** (`source = sample`: 3, 5, 7, 6, 9, 10 occupied), seeded reproducibly by `seed_demo`. They are *not* derived from the 8 sample pallets' load times, so the history does not reconcile with those pallets' timestamps. From the first real operation on, history is genuine. The chart's "Show as table" view labels each value's type.

## 6. Trade-offs

- **Polling over WebSockets**: simplest thing that meets the 5 s rule, works on free hosting and behind proxies. Cost: constant small request load (one ~5 KB request / 3 s per open map).
- **Snapshot table over deriving history from events**: cheap to read and lets the brief's "sample history" exist; cost is that real snapshots only exist for days on which something happened (handled by carry-forward).
- **Token in localStorage**: simplest cross-origin option; vulnerable to XSS exfiltration (mitigated by React escaping and no raw HTML rendering). No expiry.
- **Soft-delete users**: keeps `loaded_by` history valid; usernames stay reserved.
- **No UI component library / chart library**: small hand-written CSS and an SVG chart keep the bundle tiny and the behaviour easy to explain; cost is more CSS to maintain.
- **SQLite vs Postgres**: `select_for_update` is a no-op on SQLite (writers are serialised anyway); on Postgres it provides the per-location lock. Constraints protect both.

## 7. Deferred work

Token expiry/refresh and HttpOnly cookies; WebSocket or SSE push; audit-log page with filtering and pagination (API caps lists at 200); pallet search page; E2E test for the shuttle-fault 503 path and for the password-reset dialog; cross-browser test runs; CI pipeline; admin tooling to change shuttle status.
