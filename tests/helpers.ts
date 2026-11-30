import { expect, type APIRequestContext, type Page } from "@playwright/test";

export type Role = "admin" | "auditor" | "technician";

export const API_URL = (
  process.env.API_BASE_URL ||
  process.env.VITE_API_BASE_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const ENV_PREFIX: Record<Role, string> = {
  admin: "EVAL_ADMIN",
  auditor: "EVAL_AUDITOR",
  technician: "EVAL_TECHNICIAN",
};

/** Demo credentials come only from the environment; nothing is hard-coded or committed. */
export function creds(role: Role) {
  const prefix = ENV_PREFIX[role];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!password) throw new Error(`${prefix}_PASSWORD is not set. See README.md > Running the tests.`);
  return { username: process.env[`${prefix}_USERNAME`] || `demo_${role}`, password };
}

export const uniqueTag = () => `E2E-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();

export async function apiToken(request: APIRequestContext, username: string, password: string) {
  const response = await request.post(`${API_URL}/api/auth/login/`, { data: { username, password } });
  expect(response.ok(), `API login for ${username}`).toBeTruthy();
  return (await response.json()).token as string;
}

// One API login per role per run: tokens are reused so the suite stays far below the login rate limit.
const tokenCache = new Map<Role, string>();

export async function roleToken(request: APIRequestContext, role: Role) {
  const cached = tokenCache.get(role);
  if (cached) return cached;
  const { username, password } = creds(role);
  const token = await apiToken(request, username, password);
  tokenCache.set(role, token);
  return token;
}

/** Call after a UI logout: the server deleted that token, so the cached copy is dead. */
export const forgetToken = (role: Role) => tokenCache.delete(role);

const auth = (token: string) => ({ Authorization: `Token ${token}` });

export async function apiGet<T = any>(request: APIRequestContext, token: string, path: string) {
  const response = await request.get(`${API_URL}${path}`, { headers: auth(token) });
  expect(response.ok(), `GET ${path}`).toBeTruthy();
  return (await response.json()) as T;
}

export async function apiPost(request: APIRequestContext, token: string, path: string, data: unknown = {}) {
  return request.post(`${API_URL}${path}`, { headers: auth(token), data });
}

/** Free storage locations right now, last-first so tests avoid the seeded pallets at the top. */
export async function freeLocations(request: APIRequestContext, token: string): Promise<string[]> {
  const map = await apiGet(request, token, "/api/warehouse/map/");
  return map.locations.filter((c: any) => c.status === "free").map((c: any) => c.code).reverse();
}

export function loadPayload(location: string, tag = uniqueTag()) {
  return { pallet_number: tag, barcode: `BC-${tag}`, item_name: `Test item ${tag}`, quantity: 7, location };
}

/** Removes every pallet this suite created (all use the E2E- prefix), whatever the test outcome. */
export async function cleanupTestPallets(request: APIRequestContext) {
  const token = await roleToken(request, "technician");
  const pallets = await apiGet<any[]>(request, token, "/api/pallets/?search=E2E-");
  for (const pallet of pallets) {
    await apiPost(request, token, `/api/locations/${pallet.location}/unload/`);
  }
}

export async function uiLogin(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function uiLoginAs(page: Page, role: Role) {
  const { username, password } = creds(role);
  await uiLogin(page, username, password);
  await expect(page.getByTestId("current-user")).toContainText(username);
}

export const cell = (page: Page, code: string) => page.getByTestId(`cell-${code}`);

export async function fillLoadDialog(page: Page, p: ReturnType<typeof loadPayload>) {
  const dialog = page.getByTestId("load-dialog");
  await dialog.getByLabel("Pallet number").fill(p.pallet_number);
  await dialog.getByLabel("Barcode").fill(p.barcode);
  await dialog.getByLabel("Item / product name").fill(p.item_name);
  await dialog.getByLabel("Quantity").fill(String(p.quantity));
  await dialog.getByLabel("Destination location").selectOption(p.location);
  return dialog;
}
