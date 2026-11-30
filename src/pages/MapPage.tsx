import { useState } from "react";
import { api } from "../api/client";
import type { Cell, Pallet } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { usePolled } from "../hooks/usePolled";
import { LoadDialog } from "../components/LoadDialog";
import { Legend, WarehouseGrid } from "../components/WarehouseGrid";
import { UnloadDialog } from "../components/UnloadDialog";

const POLL_MS = 3000; // < 5 s requirement for seeing other sessions' changes

const fmt = (iso: string) => new Date(iso).toLocaleString();

export function MapPage() {
  const { can } = useAuth();
  const { data, error, loading, lastUpdated, refresh } = usePolled(api.map, POLL_MS);
  const [selected, setSelected] = useState<string | null>(null);
  const [loadFor, setLoadFor] = useState<string | null>(null); // location preselected, "" = none
  const [unloadPallet, setUnloadPallet] = useState<Pallet | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  if (loading && !data) return <p role="status">Loading warehouse…</p>;
  if (!data) return <p role="alert" className="alert alert-error">{error ?? "Unable to load the warehouse."}</p>;

  // Always read the selection from the freshest data so another session's change shows here too.
  const cell: Cell | undefined = data.locations.find((c) => c.code === selected);
  const { summary } = data;

  return (
    <div className="map-layout">
      <section aria-labelledby="map-heading">
        <div className="section-head">
          <h1 id="map-heading">Warehouse map</h1>
          {can.operate && (
            <button type="button" className="btn btn-primary" data-testid="open-load" onClick={() => setLoadFor(cell?.status === "free" ? cell.code : "")}>
              Load pallet
            </button>
          )}
        </div>

        <p className="stats" data-testid="summary">
          <span data-testid="count-occupied"><strong>{summary.occupied}</strong> occupied</span>
          <span data-testid="count-free"><strong>{summary.free}</strong> free</span>
          <span className="muted">of {summary.storage_total} storage locations</span>
        </p>

        {notice && (
          <p role="status" className={`alert alert-${notice.kind}`} data-testid="notice">
            {notice.text}
          </p>
        )}
        {error && <p role="alert" className="alert alert-warn">Connection problem — showing the last known state. {error}</p>}

        <WarehouseGrid cells={data.locations} selected={selected} onSelect={setSelected} />
        <Legend />
        <p className="muted small" aria-live="off">
          Updates automatically{lastUpdated ? ` · last refreshed ${lastUpdated.toLocaleTimeString()}` : ""}
        </p>
      </section>

      <aside className="card details" aria-labelledby="details-heading" data-testid="details-panel">
        <h2 id="details-heading">{cell ? `Location ${cell.code}` : "Location details"}</h2>
        {!cell && <p className="muted">Select a location on the map to see its details.</p>}
        {cell?.status === "transfer" && (
          <p>A1 is the transfer point. Pallets enter and leave the warehouse here; it never stores stock.</p>
        )}
        {cell?.status === "free" && (
          <>
            <p><span className="tag tag-free">Free</span> This storage location is empty.</p>
            {can.operate && (
              <button type="button" className="btn btn-primary" data-testid="load-here" onClick={() => setLoadFor(cell.code)}>
                Load a pallet here
              </button>
            )}
          </>
        )}
        {cell?.status === "occupied" && cell.pallet && (
          <>
            <p><span className="tag tag-occupied">Occupied</span></p>
            <dl className="kv" data-testid="pallet-details">
              <dt>Pallet number</dt><dd>{cell.pallet.pallet_number}</dd>
              <dt>Barcode</dt><dd>{cell.pallet.barcode}</dd>
              <dt>Item</dt><dd>{cell.pallet.item_name}</dd>
              <dt>Quantity</dt><dd>{cell.pallet.quantity}</dd>
              <dt>Loaded</dt><dd>{fmt(cell.pallet.loaded_at)}{cell.pallet.loaded_by ? ` by ${cell.pallet.loaded_by}` : ""}</dd>
            </dl>
            {can.operate && (
              <button type="button" className="btn btn-danger" data-testid="unload" onClick={() => setUnloadPallet(cell.pallet)}>
                Unload pallet
              </button>
            )}
          </>
        )}
      </aside>

      {loadFor !== null && (
        <LoadDialog
          cells={data.locations}
          initialLocation={loadFor}
          onClose={() => setLoadFor(null)}
          onConflict={() => void refresh()}
          onLoaded={(pallet) => {
            setLoadFor(null);
            setSelected(pallet.location);
            setNotice({ kind: "success", text: `Pallet ${pallet.pallet_number} loaded to ${pallet.location}.` });
            void refresh();
          }}
        />
      )}
      {unloadPallet && (
        <UnloadDialog
          pallet={unloadPallet}
          onClose={() => setUnloadPallet(null)}
          onConflict={() => void refresh()}
          onUnloaded={(pallet) => {
            setUnloadPallet(null);
            setNotice({ kind: "success", text: `Pallet ${pallet.pallet_number} unloaded from ${pallet.location} to A1.` });
            void refresh();
          }}
        />
      )}
    </div>
  );
}
