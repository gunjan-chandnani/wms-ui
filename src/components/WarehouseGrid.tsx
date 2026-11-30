import type { Cell } from "../api/types";

interface Props {
  cells: Cell[];
  selected: string | null;
  onSelect: (code: string) => void;
}

const COLUMNS = ["A", "B", "C", "D", "E"];
const ROWS = [1, 2, 3, 4, 5];

const STATUS_TEXT = { free: "Free", occupied: "Occupied", transfer: "Transfer point" } as const;

/** The 5x5 floor. Colour is never the only cue: every cell also says Free / Occupied / Transfer. */
export function WarehouseGrid({ cells, selected, onSelect }: Props) {
  const byCode = new Map(cells.map((c) => [c.code, c]));
  return (
    <div className="grid-wrap">
      <div className="grid" role="group" aria-label="Warehouse floor, 5 by 5">
        <span className="axis" aria-hidden />
        {COLUMNS.map((c) => (
          <span key={c} className="axis" aria-hidden>
            {c}
          </span>
        ))}
        {ROWS.map((row) => (
          <RowCells key={row} row={row} byCode={byCode} selected={selected} onSelect={onSelect} />
        ))}
      </div>
    </div>
  );
}

function RowCells({
  row,
  byCode,
  selected,
  onSelect,
}: { row: number } & Pick<Props, "selected" | "onSelect"> & { byCode: Map<string, Cell> }) {
  return (
    <>
      <span className="axis" aria-hidden>
        {row}
      </span>
      {COLUMNS.map((col) => {
        const cell = byCode.get(`${col}${row}`);
        if (!cell) return <span key={col} className="cell cell-loading" />;
        const label = STATUS_TEXT[cell.status];
        const detail = cell.pallet ? `, pallet ${cell.pallet.pallet_number}` : "";
        return (
          <button
            key={col}
            type="button"
            className={`cell cell-${cell.status}${selected === cell.code ? " cell-selected" : ""}`}
            data-testid={`cell-${cell.code}`}
            data-status={cell.status}
            aria-pressed={selected === cell.code}
            aria-label={`${cell.code}: ${label}${detail}`}
            onClick={() => onSelect(cell.code)}
          >
            <span className="cell-code">{cell.code}</span>
            <span className="cell-state">{cell.status === "free" ? "Free" : cell.status === "occupied" ? "Occupied" : "A1 Transfer"}</span>
            {cell.pallet && <span className="cell-pallet">{cell.pallet.pallet_number}</span>}
          </button>
        );
      })}
    </>
  );
}

export function Legend() {
  return (
    <ul className="legend" aria-label="Legend">
      <li>
        <span className="swatch swatch-free" /> Free storage
      </li>
      <li>
        <span className="swatch swatch-occupied" /> Occupied storage
      </li>
      <li>
        <span className="swatch swatch-transfer" /> A1 transfer point
      </li>
    </ul>
  );
}
