import { useMemo, useState } from "react";
import { api } from "../api/client";
import { usePolled } from "../hooks/usePolled";
import { OccupancyChart } from "../components/OccupancyChart";

const fmt = (iso: string) => new Date(iso).toLocaleString();

export function DashboardPage() {
  const { data, error, loading } = usePolled(api.dashboard, 5000);
  const [filter, setFilter] = useState("");

  const pallets = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!data) return [];
    if (!q) return data.pallets;
    return data.pallets.filter((p) =>
      [p.pallet_number, p.barcode, p.item_name, p.location].some((v) => v.toLowerCase().includes(q)),
    );
  }, [data, filter]);

  if (loading && !data) return <p role="status">Loading dashboard…</p>;
  if (!data) return <p role="alert" className="alert alert-error">{error ?? "Dashboard unavailable."}</p>;
  const { summary } = data;

  return (
    <div className="stack">
      <h1>Auditor dashboard</h1>
      <div className="cards" data-testid="dashboard-summary">
        <div className="card stat"><span className="stat-n" data-testid="stat-occupied">{summary.occupied}</span><span>Occupied</span></div>
        <div className="card stat"><span className="stat-n" data-testid="stat-free">{summary.free}</span><span>Free</span></div>
        <div className="card stat"><span className="stat-n">{summary.occupancy_percent}%</span><span>Occupancy</span></div>
        <div className="card stat"><span className="stat-n">{summary.total_quantity}</span><span>Units in stock</span></div>
      </div>

      <section className="card">
        <h2>Occupancy — last 7 days</h2>
        <p className="muted small">
          Each bar is the end-of-day count of occupied vs free storage locations; today shows the live count.
        </p>
        <OccupancyChart history={data.history} total={summary.storage_total} />
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Pallets in stock ({data.pallets.length})</h2>
          <input type="search" aria-label="Filter pallets" placeholder="Filter by pallet, barcode, item, location" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <div className="table-wrap">
          <table className="table" data-testid="pallet-table">
            <thead>
              <tr><th>Location</th><th>Pallet</th><th>Barcode</th><th>Item</th><th>Qty</th><th>Loaded</th></tr>
            </thead>
            <tbody>
              {pallets.map((p) => (
                <tr key={p.id}>
                  <td>{p.location}</td><td>{p.pallet_number}</td><td>{p.barcode}</td><td>{p.item_name}</td><td>{p.quantity}</td>
                  <td>{fmt(p.loaded_at)}{p.loaded_by ? ` · ${p.loaded_by}` : ""}</td>
                </tr>
              ))}
              {pallets.length === 0 && <tr><td colSpan={6} className="muted">No pallets match.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Recent activity</h2>
        <ul className="activity" data-testid="activity">
          {data.recent_events.map((ev) => (
            <li key={ev.id}>
              <span className={`tag tag-${ev.kind}`}>{ev.kind === "load" ? "Loaded" : "Unloaded"}</span>{" "}
              {ev.pallet_number} ({ev.item_name} × {ev.quantity}) at {ev.location}
              <span className="muted"> · {ev.performed_by ?? "unknown"} · {fmt(ev.created_at)}</span>
            </li>
          ))}
          {data.recent_events.length === 0 && <li className="muted">No activity yet.</li>}
        </ul>
      </section>

      {data.shuttle && (
        <p className="muted">
          Shuttle {data.shuttle.identifier}: {data.shuttle.status_label}, battery {data.shuttle.battery_percent}%.
        </p>
      )}
    </div>
  );
}
