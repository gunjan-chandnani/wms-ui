import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, api } from "../api/client";
import type { Role, User } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Modal } from "../components/Modal";

const ROLES: Role[] = ["admin", "auditor", "technician"];

export function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<User | null>(null);

  const reload = useCallback(async () => {
    try {
      setUsers(await api.users());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void reload(), [reload]);

  async function act(action: () => Promise<unknown>, success: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    }
  }

  return (
    <div className="stack">
      <h1>User administration</h1>
      {notice && <p role="status" className="alert alert-success" data-testid="users-notice">{notice}</p>}
      {error && <p role="alert" className="alert alert-error" data-testid="users-error">{error}</p>}

      <CreateUserForm onCreated={(name) => { setNotice(`User ${name} created.`); void reload(); }} />

      <section className="card">
        <h2>Users</h2>
        {loading ? <p role="status">Loading…</p> : (
          <div className="table-wrap">
            <table className="table" data-testid="user-table">
              <thead><tr><th>Username</th><th>Role</th><th>Access</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((u) => {
                  const self = u.id === me?.id;
                  return (
                    <tr key={u.id} data-testid={`user-row-${u.username}`}>
                      <td>{u.username}{self && <span className="muted"> (you)</span>}</td>
                      <td>
                        <select
                          aria-label={`Role for ${u.username}`}
                          value={u.role}
                          disabled={self}
                          onChange={(e) => void act(() => api.updateUser(u.id, { role: e.target.value as Role }), `Role for ${u.username} updated.`)}
                        >
                          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                        </select>
                      </td>
                      <td>{u.is_active ? <span className="tag tag-free">Active</span> : <span className="tag tag-occupied">Removed</span>}</td>
                      <td className="row-actions">
                        <button type="button" className="btn btn-small" disabled={self} onClick={() => setResetFor(u)}>Reset password</button>
                        {u.is_active ? (
                          <button type="button" className="btn btn-small btn-danger" disabled={self}
                            onClick={() => void act(() => api.removeUser(u.id), `Access removed for ${u.username}.`)}>
                            Remove access
                          </button>
                        ) : (
                          <button type="button" className="btn btn-small" onClick={() => void act(() => api.updateUser(u.id, { is_active: true }), `Access restored for ${u.username}.`)}>
                            Restore access
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {resetFor && (
        <ResetPasswordDialog
          user={resetFor}
          onClose={() => setResetFor(null)}
          onDone={() => { setNotice(`Password reset for ${resetFor.username}. They must sign in again.`); setResetFor(null); }}
        />
      )}
    </div>
  );
}

function CreateUserForm({ onCreated }: { onCreated: (username: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("technician");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      await api.createUser({ username: username.trim(), password, role });
      onCreated(username.trim());
      setUsername("");
      setPassword("");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit} noValidate aria-labelledby="create-heading">
      <h2 id="create-heading">Create user</h2>
      <div className="form-row">
        <div className="field">
          <label htmlFor="new-username">Username</label>
          <input id="new-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" aria-invalid={!!errors.username} />
          {errors.username && <p className="field-error">{errors.username}</p>}
        </div>
        <div className="field">
          <label htmlFor="new-password">Password (min 10 characters)</label>
          <input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" aria-invalid={!!errors.password} />
          {errors.password && <p className="field-error">{errors.password}</p>}
        </div>
        <div className="field">
          <label htmlFor="new-role">Role</label>
          <select id="new-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Creating…" : "Create user"}</button>
      </div>
      {formError && !errors.username && !errors.password && <p role="alert" className="alert alert-error">{formError}</p>}
    </form>
  );
}

function ResetPasswordDialog({ user, onClose, onDone }: { user: User; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.resetPassword(user.id, password);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? (err.fieldErrors.password ?? err.message) : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Reset password: ${user.username}`} onClose={onClose} testId="reset-dialog">
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="reset-password">New password</label>
          <input id="reset-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </div>
        {error && <p role="alert" className="alert alert-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>Set password</button>
        </div>
      </form>
    </Modal>
  );
}
