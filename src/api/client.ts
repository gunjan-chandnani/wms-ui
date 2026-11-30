import type {
  Dashboard,
  LoadInput,
  Pallet,
  Role,
  Shuttle,
  Summary,
  User,
  WarehouseMap,
} from "./types";

const BASE_URL = __API_BASE_URL__.replace(/\/+$/, "");
const TOKEN_KEY = "wms.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Error from the API (or the network) with the pieces the UI needs to explain it. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = tokenStore.get();
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;

  // A 401 on an authenticated request means the session ended (logout elsewhere, access removed).
  if (response.status === 401 && token && path !== "/api/auth/login/") onUnauthorized();

  const fieldErrors: Record<string, string> = {};
  if (data && typeof data === "object") {
    for (const [key, value] of Object.entries(data)) {
      if (key !== "detail" && key !== "code" && Array.isArray(value)) fieldErrors[key] = String(value[0]);
    }
  }
  const message =
    (data && typeof data.detail === "string" && data.detail) ||
    Object.values(fieldErrors)[0] ||
    `Request failed (${response.status}).`;
  throw new ApiError(message, response.status, data?.code, fieldErrors);
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login/", "POST", { username, password }),
  logout: () => request<void>("/api/auth/logout/", "POST"),
  me: () => request<User>("/api/auth/me/"),
  setupStatus: () => request<{ needs_setup: boolean }>("/api/auth/setup/"),
  setup: (username: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/setup/", "POST", { username, password }),

  map: () => request<WarehouseMap>("/api/warehouse/map/"),
  shuttle: () => request<Shuttle>("/api/shuttle/"),
  dashboard: () => request<Dashboard>("/api/dashboard/"),
  load: (input: LoadInput) =>
    request<{ pallet: Pallet; summary: Summary }>("/api/pallets/load/", "POST", input),
  unload: (location: string, palletId: number) =>
    request<{ pallet: Pallet; summary: Summary }>(`/api/locations/${location}/unload/`, "POST", {
      pallet_id: palletId,
    }),

  users: () => request<User[]>("/api/users/"),
  createUser: (input: { username: string; password: string; role: Role }) =>
    request<User>("/api/users/", "POST", input),
  updateUser: (id: number, input: { role?: Role; is_active?: boolean }) =>
    request<User>(`/api/users/${id}/`, "PATCH", input),
  removeUser: (id: number) => request<void>(`/api/users/${id}/`, "DELETE"),
  resetPassword: (id: number, password: string) =>
    request<void>(`/api/users/${id}/reset-password/`, "POST", { password }),
};
