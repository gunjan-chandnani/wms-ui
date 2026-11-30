import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "../api/client";
import type { Role, User } from "../api/types";

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  setup: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Mirrors the backend rules so the UI hides what the API would refuse. */
  can: { operate: boolean; audit: boolean; administer: boolean };
}

const AuthContext = createContext<AuthState | null>(null);

const hasRole = (user: User | null, ...roles: Role[]) => !!user && roles.includes(user.role);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const clearSession = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    if (!tokenStore.get()) return;
    api
      .me()
      .then(setUser)
      .catch(() => {}) // a 401 already cleared the session
      .finally(() => setLoading(false));
  }, [clearSession]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.login(username, password);
    tokenStore.set(result.token);
    setUser(result.user);
  }, []);

  const setup = useCallback(async (username: string, password: string) => {
    const result = await api.setup(username, password);
    tokenStore.set(result.token);
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Even if the server is unreachable, drop the local session.
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      login,
      setup,
      logout,
      can: {
        operate: hasRole(user, "admin", "technician"),
        audit: hasRole(user, "admin", "auditor"),
        administer: hasRole(user, "admin"),
      },
    }),
    [user, loading, login, setup, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
