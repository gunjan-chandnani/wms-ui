import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { Layout } from "./components/Layout";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { MapPage } from "./pages/MapPage";
import { SetupPage } from "./pages/SetupPage";
import { ShuttlePage } from "./pages/ShuttlePage";
import { UsersPage } from "./pages/UsersPage";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status" className="page">Loading…</p>;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}

/** UI mirror of the backend permission: the API still enforces it independently. */
function RequirePermission({ allow, children }: { allow: "audit" | "administer"; children: ReactNode }) {
  const { can } = useAuth();
  if (!can[allow]) {
    return (
      <section className="card narrow" role="alert" data-testid="forbidden">
        <h1>Not permitted</h1>
        <p>Your role does not have access to this page.</p>
      </section>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/setup" element={<SetupPage />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route index element={<MapPage />} />
            <Route path="shuttle" element={<ShuttlePage />} />
            <Route path="dashboard" element={<RequirePermission allow="audit"><DashboardPage /></RequirePermission>} />
            <Route path="users" element={<RequirePermission allow="administer"><UsersPage /></RequirePermission>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
