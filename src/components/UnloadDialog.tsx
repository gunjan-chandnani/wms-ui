import { useState } from "react";
import { ApiError, api } from "../api/client";
import type { Pallet } from "../api/types";
import { Modal } from "./Modal";

interface Props {
  pallet: Pallet;
  onClose: () => void;
  onUnloaded: (pallet: Pallet) => void;
  onConflict: () => void;
}

export function UnloadDialog({ pallet, onClose, onUnloaded, onConflict }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.unload(pallet.location, pallet.id);
      onUnloaded(result.pallet);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unexpected error. Please try again.");
      if (err instanceof ApiError && err.status === 409) onConflict();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Unload ${pallet.location}`} onClose={onClose} testId="unload-dialog">
      <p>
        The shuttle will return pallet <strong>{pallet.pallet_number}</strong> ({pallet.item_name}, qty{" "}
        {pallet.quantity}) from {pallet.location} to A1, and it will leave warehouse stock.
      </p>
      {error && (
        <p role="alert" className="alert alert-error" data-testid="unload-error">
          {error}
        </p>
      )}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy}>
          {busy ? "Unloading…" : "Confirm unload"}
        </button>
      </div>
    </Modal>
  );
}
