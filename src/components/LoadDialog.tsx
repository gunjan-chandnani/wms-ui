import { useState, type FormEvent } from "react";
import { ApiError, api } from "../api/client";
import type { Cell, Pallet } from "../api/types";
import { Modal } from "./Modal";

interface Props {
  cells: Cell[];
  initialLocation: string;
  onClose: () => void;
  onLoaded: (pallet: Pallet) => void;
  onConflict: () => void;
}

const CODE_RE = /^[A-Za-z0-9._-]+$/;

interface Fields {
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: string;
  location: string;
}

function validate(f: Fields): Record<string, string> {
  const errors: Record<string, string> = {};
  const number = f.pallet_number.trim();
  const barcode = f.barcode.trim();
  const quantity = Number(f.quantity);
  if (!number) errors.pallet_number = "Pallet number is required.";
  else if (number.length > 32 || !CODE_RE.test(number))
    errors.pallet_number = "Use letters, digits, dot, underscore or hyphen (max 32).";
  if (!barcode) errors.barcode = "Barcode is required.";
  else if (barcode.length < 4 || barcode.length > 64 || !CODE_RE.test(barcode))
    errors.barcode = "Use letters, digits, dot, underscore or hyphen (4-64).";
  if (!f.item_name.trim()) errors.item_name = "Item name is required.";
  else if (f.item_name.trim().length > 100) errors.item_name = "Item name is limited to 100 characters.";
  if (!f.quantity.trim()) errors.quantity = "Quantity is required.";
  else if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000)
    errors.quantity = "Enter a whole number from 1 to 100000.";
  if (!f.location) errors.location = "Choose a destination location.";
  return errors;
}

export function LoadDialog({ cells, initialLocation, onClose, onLoaded, onConflict }: Props) {
  const [fields, setFields] = useState<Fields>({
    pallet_number: "",
    barcode: "",
    item_name: "",
    quantity: "",
    location: initialLocation,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const storage = cells.filter((c) => !c.is_transfer_point);
  const freeCount = storage.filter((c) => c.status === "free").length;
  const set = (name: keyof Fields) => (e: { target: { value: string } }) =>
    setFields((prev) => ({ ...prev, [name]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const found = validate(fields);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const result = await api.load({
        pallet_number: fields.pallet_number.trim(),
        barcode: fields.barcode.trim(),
        item_name: fields.item_name.trim(),
        quantity: Number(fields.quantity),
        location: fields.location,
      });
      onLoaded(result.pallet);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setFormError(err.message);
        if (err.status === 409) onConflict(); // refresh the map so the user sees what changed
      } else {
        setFormError("Unexpected error. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  const field = (name: keyof Fields, label: string, props: Record<string, unknown> = {}) => (
    <div className="field">
      <label htmlFor={`load-${name}`}>{label}</label>
      <input
        id={`load-${name}`}
        name={name}
        value={fields[name]}
        onChange={set(name)}
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `load-${name}-error` : undefined}
        autoComplete="off"
        {...props}
      />
      {errors[name] && (
        <p id={`load-${name}-error`} className="field-error">
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <Modal title="Load pallet" onClose={onClose} testId="load-dialog">
      <form onSubmit={submit} noValidate>
        <p className="muted">
          The pallet is palletised at A1 and the shuttle moves it to the destination. {freeCount} free location
          {freeCount === 1 ? "" : "s"}.
        </p>
        {field("pallet_number", "Pallet number", { maxLength: 32 })}
        {field("barcode", "Barcode", { maxLength: 64 })}
        {field("item_name", "Item / product name", { maxLength: 100 })}
        {field("quantity", "Quantity", { inputMode: "numeric" })}
        <div className="field">
          <label htmlFor="load-location">Destination location</label>
          <select
            id="load-location"
            name="location"
            value={fields.location}
            onChange={set("location")}
            aria-invalid={!!errors.location}
          >
            <option value="">Select a location…</option>
            {storage.map((c) => (
              <option key={c.code} value={c.code} disabled={c.status === "occupied"}>
                {c.code}
                {c.status === "occupied" ? " (occupied)" : ""}
              </option>
            ))}
          </select>
          {errors.location && <p className="field-error">{errors.location}</p>}
        </div>
        {formError && (
          <p role="alert" className="alert alert-error" data-testid="load-error">
            {formError}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Loading…" : "Load pallet"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
