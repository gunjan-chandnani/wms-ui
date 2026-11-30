import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { ApiError, api } from "../api/client";
import { useAuth } from "../auth/AuthContext";

/** First-time setup: create the first admin. The API only allows this while no user exists. */
export function SetupPage() {
  const { user, setup } = useAuth();
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.setupStatus().then((r) => setNeedsSetup(r.needs_setup)).catch(() => setNeedsSetup(false));
  }, []);

  if (user) return <Navigate to="/" replace />;
  if (needsSetup === null) return <p role="status" className="page">Checking…</p>;

  if (!needsSetup) {
    return (
      <main className="login">
        <section className="card" data-testid="setup-closed">
          <h1>Setup already complete</h1>
          <p className="muted">An administrator account already exists.</p>
          <Link to="/login">Go to sign in</Link>
        </section>
      </main>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    if (password !== confirm) {
      setErrors({ confirm: "Passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      await setup(username.trim(), password);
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
    <main className="login">
      <form className="card" onSubmit={submit} noValidate data-testid="setup-form">
        <h1>First-time setup</h1>
        <p className="muted">Create the first administrator account. This page closes once it exists.</p>
        <div className="field">
          <label htmlFor="setup-username">Admin username</label>
          <input id="setup-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" aria-invalid={!!errors.username} />
          {errors.username && <p className="field-error">{errors.username}</p>}
        </div>
        <div className="field">
          <label htmlFor="setup-password">Password (min 10 characters)</label>
          <input id="setup-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" aria-invalid={!!errors.password} />
          {errors.password && <p className="field-error">{errors.password}</p>}
        </div>
        <div className="field">
          <label htmlFor="setup-confirm">Confirm password</label>
          <input id="setup-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" aria-invalid={!!errors.confirm} />
          {errors.confirm && <p className="field-error">{errors.confirm}</p>}
        </div>
        {formError && !errors.username && !errors.password && <p role="alert" className="alert alert-error">{formError}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Creating…" : "Create admin account"}
        </button>
      </form>
    </main>
  );
}
