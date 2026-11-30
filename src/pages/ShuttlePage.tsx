import { api } from "../api/client";
import { usePolled } from "../hooks/usePolled";

export function ShuttlePage() {
  const { data, error, loading } = usePolled(api.shuttle, 5000);
  if (loading && !data) return <p role="status">Loading shuttle…</p>;
  if (!data) return <p role="alert" className="alert alert-error">{error ?? "Shuttle unavailable."}</p>;

  const level = data.battery_percent;
  return (
    <section className="card narrow" data-testid="shuttle-card">
      <h1>Shuttle status</h1>
      <dl className="kv">
        <dt>Identifier</dt>
        <dd data-testid="shuttle-id">{data.identifier}</dd>
        <dt>Status</dt>
        <dd data-testid="shuttle-status">
          <span className={`tag tag-shuttle-${data.status}`}>{data.status_label}</span>
        </dd>
        <dt>Battery</dt>
        <dd>
          <div className="battery" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level} aria-label="Battery level">
            <div className={`battery-fill${level < 20 ? " low" : ""}`} style={{ width: `${level}%` }} />
          </div>
          <span data-testid="shuttle-battery">{level}%</span>
        </dd>
        <dt>Last updated</dt>
        <dd>{new Date(data.updated_at).toLocaleString()}</dd>
      </dl>
      <p className="muted small">Read-only: values come from the database; no hardware is connected.</p>
    </section>
  );
}
