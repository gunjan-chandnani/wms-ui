import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function Layout() {
  const { user, can, logout } = useAuth();
  return (
    <>
      <header className="topbar">
        <span className="brand">Warehouse&nbsp;Manager</span>
        <nav aria-label="Main">
          <NavLink to="/" end>
            Map
          </NavLink>
          <NavLink to="/shuttle">Shuttle</NavLink>
          {can.audit && <NavLink to="/dashboard">Dashboard</NavLink>}
          {can.administer && <NavLink to="/users">Users</NavLink>}
        </nav>
        <div className="who">
          <span data-testid="current-user">
            {user?.username} <span className={`badge badge-${user?.role}`}>{user?.role}</span>
          </span>
          <button type="button" className="btn btn-small" onClick={() => void logout()}>
            Log out
          </button>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
