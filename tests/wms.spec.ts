import { expect, test } from "@playwright/test";
import {
  API_URL,
  apiGet,
  apiPost,
  apiToken,
  cell,
  cleanupTestPallets,
  creds,
  forgetToken,
  fillLoadDialog,
  freeLocations,
  loadPayload,
  roleToken,
  uiLogin,
  uiLoginAs,
  uniqueTag,
} from "./helpers";

// Every test talks to the real running UI and API. Pallets created here use an "E2E-" prefix and are
// removed after each test, so the suite can be re-run against the same database.
test.afterEach(async ({ request }) => {
  await cleanupTestPallets(request);
});

test.describe("authentication", () => {
  test("wrong password is rejected with a clear message and no session", async ({ page }) => {
    await uiLogin(page, creds("technician").username, "definitely-not-the-password");
    await expect(page.getByTestId("login-error")).toHaveText("Invalid username or password.");
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem("wms.token"))).toBeNull();
  });

  test("unauthenticated visitor is sent to the login page; API refuses anonymous calls", async ({ page, request }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    expect((await request.get(`${API_URL}/api/warehouse/map/`)).status()).toBe(401);
  });

  test("first-time setup is closed once accounts exist, in the UI and the API", async ({ page, request }) => {
    expect((await (await request.get(`${API_URL}/api/auth/setup/`)).json()).needs_setup).toBe(false);
    const attempt = await request.post(`${API_URL}/api/auth/setup/`, {
      data: { username: "intruder_admin", password: "Sup3r-secret-pass" },
    });
    expect(attempt.status()).toBe(409);
    await page.goto("/setup");
    await expect(page.getByTestId("setup-closed")).toBeVisible();
    await page.goto("/login");
    await expect(page.getByText("Run first-time setup")).toHaveCount(0);
  });

  test("session survives a reload and ends on logout", async ({ page }) => {
    await uiLoginAs(page, "auditor");
    await page.reload();
    await expect(page.getByTestId("current-user")).toBeVisible();
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    forgetToken("auditor");
  });
});

test.describe("technician stock operations (UI + API + DB)", () => {
  test("load a pallet, see it on the map, then unload it", async ({ page, request }) => {
    const token = await roleToken(request, "technician");
    const [location] = await freeLocations(request, token);
    const pallet = loadPayload(location);

    await uiLoginAs(page, "technician");
    await expect(cell(page, "A1")).toHaveAttribute("data-status", "transfer");
    await expect(cell(page, location)).toHaveAttribute("data-status", "free");
    const occupiedBefore = Number(await page.getByTestId("count-occupied").locator("strong").innerText());

    await page.getByTestId("open-load").click();
    await fillLoadDialog(page, pallet);
    await page.getByTestId("load-dialog").getByRole("button", { name: "Load pallet" }).click();

    // success feedback + map reflects the new state + details of the selected location
    await expect(page.getByTestId("notice")).toContainText(`Pallet ${pallet.pallet_number} loaded to ${location}`);
    await expect(cell(page, location)).toHaveAttribute("data-status", "occupied");
    await expect(page.getByTestId("count-occupied").locator("strong")).toHaveText(String(occupiedBefore + 1));
    const details = page.getByTestId("pallet-details");
    await expect(details).toContainText(pallet.pallet_number);
    await expect(details).toContainText(pallet.barcode);
    await expect(details).toContainText(pallet.item_name);
    await expect(details).toContainText("7");

    // persisted in the database, visible through the API
    const stored = await apiGet<any[]>(request, token, `/api/pallets/?search=${pallet.pallet_number}`);
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ location, status: "in_stock", quantity: 7 });

    await page.getByTestId("unload").click();
    await page.getByTestId("unload-dialog").getByRole("button", { name: "Confirm unload" }).click();
    await expect(page.getByTestId("notice")).toContainText(`Pallet ${pallet.pallet_number} unloaded from ${location}`);
    await expect(cell(page, location)).toHaveAttribute("data-status", "free");
    await expect(page.getByTestId("count-occupied").locator("strong")).toHaveText(String(occupiedBefore));

    const after = await apiGet<any[]>(request, token, `/api/pallets/?status=all&search=${pallet.pallet_number}`);
    expect(after[0].status).toBe("unloaded");
  });

  test("load dialog validates input and explains server-side conflicts", async ({ page, request }) => {
    const token = await roleToken(request, "technician");
    const [first, second] = await freeLocations(request, token);
    const existing = loadPayload(first);
    expect((await apiPost(request, token, "/api/pallets/load/", existing)).status()).toBe(201);

    await uiLoginAs(page, "technician");
    await page.getByTestId("open-load").click();
    const dialog = page.getByTestId("load-dialog");

    // empty submit: every field is flagged, nothing is sent
    await dialog.getByRole("button", { name: "Load pallet" }).click();
    await expect(dialog.locator(".field-error")).toHaveCount(5);

    // the occupied location cannot even be picked
    await expect(dialog.getByLabel("Destination location").locator(`option[value="${first}"]`)).toBeDisabled();

    // reusing a pallet number that is already in the warehouse is refused by the server
    const duplicate = { ...loadPayload(second), pallet_number: existing.pallet_number };
    await fillLoadDialog(page, duplicate);
    await dialog.getByRole("button", { name: "Load pallet" }).click();
    await expect(page.getByTestId("load-error")).toContainText("already in the warehouse");
    await expect(dialog).toBeVisible(); // stays open so the user can correct it
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(cell(page, second)).toHaveAttribute("data-status", "free");
  });

  test("API rejects invalid and conflicting loads without changing stock", async ({ request }) => {
    const token = await roleToken(request, "technician");
    const [location] = await freeLocations(request, token);
    const before = (await apiGet(request, token, "/api/warehouse/map/")).summary.occupied;

    expect((await apiPost(request, token, "/api/pallets/load/", { ...loadPayload(location), quantity: 0 })).status()).toBe(400);
    expect((await apiPost(request, token, "/api/pallets/load/", { ...loadPayload("A1") })).status()).toBe(400);
    expect((await apiPost(request, token, "/api/pallets/load/", { ...loadPayload("Z9") })).status()).toBe(400);

    const ok = loadPayload(location);
    expect((await apiPost(request, token, "/api/pallets/load/", ok)).status()).toBe(201);
    const clash = await apiPost(request, token, "/api/pallets/load/", loadPayload(location));
    expect(clash.status()).toBe(409);
    expect((await clash.json()).code).toBe("location_occupied");

    expect((await apiGet(request, token, "/api/warehouse/map/")).summary.occupied).toBe(before + 1);
  });
});

test.describe("role enforcement", () => {
  test("auditor is read-only in the UI and blocked by the API", async ({ page, request }) => {
    const techToken = await roleToken(request, "technician");
    const [location] = await freeLocations(request, techToken);
    await apiPost(request, techToken, "/api/pallets/load/", loadPayload(location));

    await uiLoginAs(page, "auditor");
    await expect(page.getByTestId("open-load")).toHaveCount(0);
    await cell(page, location).click();
    await expect(page.getByTestId("pallet-details")).toBeVisible(); // can inspect
    await expect(page.getByTestId("unload")).toHaveCount(0); // cannot operate

    const auditorToken = await roleToken(request, "auditor");
    const load = await apiPost(request, auditorToken, "/api/pallets/load/", loadPayload(location));
    expect(load.status()).toBe(403);
    const unload = await apiPost(request, auditorToken, `/api/locations/${location}/unload/`);
    expect(unload.status()).toBe(403);
    expect((await apiGet(request, techToken, "/api/warehouse/map/")).locations.find((c: any) => c.code === location).status).toBe("occupied");
    expect((await request.get(`${API_URL}/api/users/`, { headers: { Authorization: `Token ${auditorToken}` } })).status()).toBe(403);
  });

  test("technician has no dashboard or user admin, in the UI or the API", async ({ page, request }) => {
    await uiLoginAs(page, "technician");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Users" })).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(page.getByTestId("forbidden")).toBeVisible();
    await page.goto("/users");
    await expect(page.getByTestId("forbidden")).toBeVisible();

    const token = await roleToken(request, "technician");
    for (const path of ["/api/dashboard/", "/api/users/"]) {
      const response = await request.get(`${API_URL}${path}`, { headers: { Authorization: `Token ${token}` } });
      expect(response.status(), path).toBe(403);
    }
  });

  test("every role can see the shuttle page with database-backed values", async ({ page, request }) => {
    const token = await roleToken(request, "auditor");
    const shuttle = await apiGet(request, token, "/api/shuttle/");
    for (const role of ["technician", "auditor", "admin"] as const) {
      await page.context().clearCookies();
      await page.goto("/login");
      await page.evaluate(() => localStorage.clear());
      await uiLoginAs(page, role);
      await page.getByRole("link", { name: "Shuttle" }).click();
      await expect(page.getByTestId("shuttle-id")).toHaveText(shuttle.identifier);
      await expect(page.getByTestId("shuttle-status")).toContainText(shuttle.status_label);
      await expect(page.getByTestId("shuttle-battery")).toHaveText(`${shuttle.battery_percent}%`);
    }
  });
});

test.describe("auditor dashboard", () => {
  test("shows live counts and a seven-day history consistent with the API", async ({ page, request }) => {
    const token = await roleToken(request, "auditor");
    const dashboard = await apiGet(request, token, "/api/dashboard/");
    expect(dashboard.history).toHaveLength(7);

    await uiLoginAs(page, "auditor");
    await page.getByRole("link", { name: "Dashboard" }).click();
    await expect(page.getByTestId("stat-occupied")).toHaveText(String(dashboard.summary.occupied));
    await expect(page.getByTestId("stat-free")).toHaveText(String(dashboard.summary.free));
    expect(dashboard.summary.occupied + dashboard.summary.free).toBe(24);

    const bars = page.getByTestId("chart-bar");
    await expect(bars).toHaveCount(7);
    const last = bars.last();
    await expect(last).toHaveAttribute("data-occupied", String(dashboard.summary.occupied)); // today = live count
    await expect(page.getByTestId("pallet-table").locator("tbody tr")).toHaveCount(dashboard.pallets.length);
  });

  test("today's chart bar follows a load made by a technician", async ({ page, request }) => {
    const techToken = await roleToken(request, "technician");
    const [location] = await freeLocations(request, techToken);
    await uiLoginAs(page, "auditor");
    await page.getByRole("link", { name: "Dashboard" }).click();
    const before = Number(await page.getByTestId("stat-occupied").innerText());
    await apiPost(request, techToken, "/api/pallets/load/", loadPayload(location));
    // the dashboard polls; no reload needed
    await expect(page.getByTestId("stat-occupied")).toHaveText(String(before + 1), { timeout: 8_000 });
    await expect(page.getByTestId("chart-bar").last()).toHaveAttribute("data-occupied", String(before + 1));
    await expect(page.getByTestId("activity")).toContainText(location);
  });
});

test.describe("multi-session behaviour", () => {
  test("a change made in one session appears in another within five seconds", async ({ browser, request }) => {
    const techToken = await roleToken(request, "technician");
    const [location] = await freeLocations(request, techToken);
    const pallet = loadPayload(location);

    const watcherContext = await browser.newContext();
    const watcher = await watcherContext.newPage();
    await uiLoginAs(watcher, "auditor");
    await expect(cell(watcher, location)).toHaveAttribute("data-status", "free");

    const operatorContext = await browser.newContext();
    const operator = await operatorContext.newPage();
    await uiLoginAs(operator, "technician");
    await operator.getByTestId("open-load").click();
    await fillLoadDialog(operator, pallet);
    await operator.getByTestId("load-dialog").getByRole("button", { name: "Load pallet" }).click();
    await expect(operator.getByTestId("notice")).toBeVisible();

    await expect(cell(watcher, location)).toHaveAttribute("data-status", "occupied", { timeout: 5_000 });

    await operator.getByTestId("unload").click();
    await operator.getByTestId("unload-dialog").getByRole("button", { name: "Confirm unload" }).click();
    await expect(cell(watcher, location)).toHaveAttribute("data-status", "free", { timeout: 5_000 });

    await watcherContext.close();
    await operatorContext.close();
  });

  test("stale screen: unloading a pallet another session already removed fails cleanly", async ({ browser, request }) => {
    const techToken = await roleToken(request, "technician");
    const [location] = await freeLocations(request, techToken);
    await apiPost(request, techToken, "/api/pallets/load/", loadPayload(location));

    const context = await browser.newContext();
    const page = await context.newPage();
    await uiLoginAs(page, "technician");
    await cell(page, location).click();
    await page.getByTestId("unload").click(); // dialog open on the stale view

    await apiPost(request, techToken, `/api/locations/${location}/unload/`); // someone else got there first
    await page.getByTestId("unload-dialog").getByRole("button", { name: "Confirm unload" }).click();
    await expect(page.getByTestId("unload-error")).toContainText("already empty");
    await context.close();
  });
});

test.describe("user administration", () => {
  test("admin creates a user, who can sign in until the admin removes their access", async ({ page, request }) => {
    const username = `e2e_${uniqueTag().toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 28);
    const password = "Temp-Passw0rd-e2e!";
    const adminToken = await roleToken(request, "admin");

    await uiLoginAs(page, "admin");
    await page.getByRole("link", { name: "Users" }).click();
    await page.getByLabel("Username", { exact: true }).fill(username);
    await page.getByLabel("Password (min 10 characters)").fill(password);
    await page.locator("#new-role").selectOption("auditor");
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(page.getByTestId("users-notice")).toContainText(`User ${username} created`);
    const row = page.getByTestId(`user-row-${username}`);
    await expect(row.getByLabel(`Role for ${username}`)).toHaveValue("auditor");

    // the new account really works, with the role the admin assigned
    const userToken = await apiToken(request, username, password);
    expect((await apiGet(request, userToken, "/api/auth/me/")).role).toBe("auditor");

    // admin reassigns the role: backend enforcement changes immediately
    await row.getByLabel(`Role for ${username}`).selectOption("technician");
    await expect(page.getByTestId("users-notice")).toContainText("updated");
    const [location] = await freeLocations(request, adminToken);
    const load = await apiPost(request, userToken, "/api/pallets/load/", loadPayload(location));
    expect(load.status()).toBe(201);

    // removing access kills the existing session and blocks new logins
    await row.getByRole("button", { name: "Remove access" }).click();
    await expect(page.getByTestId("users-notice")).toContainText(`Access removed for ${username}`);
    expect((await request.get(`${API_URL}/api/auth/me/`, { headers: { Authorization: `Token ${userToken}` } })).status()).toBe(401);
    const retry = await request.post(`${API_URL}/api/auth/login/`, { data: { username, password } });
    expect(retry.status()).toBe(401);
  });

  test("admin cannot remove or demote their own account", async ({ page, request }) => {
    const { username } = creds("admin");
    await uiLoginAs(page, "admin");
    await page.getByRole("link", { name: "Users" }).click();
    const row = page.getByTestId(`user-row-${username}`);
    await expect(row.getByRole("button", { name: "Remove access" })).toBeDisabled();
    await expect(row.getByLabel(`Role for ${username}`)).toBeDisabled();

    // and the API refuses it independently of the UI
    const token = await roleToken(request, "admin");
    const me = await apiGet(request, token, "/api/auth/me/");
    const response = await request.delete(`${API_URL}/api/users/${me.id}/`, { headers: { Authorization: `Token ${token}` } });
    expect(response.status()).toBe(409);
  });
});

test.describe("mobile layout", () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test("map fits a phone screen and remains operable", async ({ page, request }) => {
    const token = await roleToken(request, "technician");
    const [location] = await freeLocations(request, token);
    await apiPost(request, token, "/api/pallets/load/", loadPayload(location));

    await uiLoginAs(page, "technician");
    for (const code of ["A1", "E5", location]) await expect(cell(page, code)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0); // no sideways scrolling

    const box = await cell(page, location).boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44); // comfortably tappable

    await cell(page, location).click();
    await expect(page.getByTestId("pallet-details")).toBeVisible();
    await expect(page.getByTestId("unload")).toBeVisible();
  });
});
