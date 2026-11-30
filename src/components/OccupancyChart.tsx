import type { HistoryPoint } from "../api/types";

const SOURCE_LABEL: Record<string, string> = {
  live: "live count for today",
  sample: "seeded sample value",
  recorded: "recorded end-of-day value",
  carried_forward: "carried forward from the previous day",
  no_data: "no data",
};

/**
 * Stacked bars, one per day: occupied (bottom) + free (top) always add up to the storage total.
 * Values are printed on the bars so the chart does not rely on colour alone, and a data table
 * below gives screen readers the same information.
 */
export function OccupancyChart({ history, total }: { history: HistoryPoint[]; total: number }) {
  const W = 640;
  const H = 260;
  const pad = { top: 16, right: 12, bottom: 34, left: 34 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const slot = innerW / history.length;
  const barW = Math.min(52, slot * 0.62);
  const y = (v: number) => pad.top + innerH - (v / total) * innerH;
  const ticks = [0, total / 2, total];

  return (
    <figure className="chart" data-testid="occupancy-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Occupied and free storage locations for the last ${history.length} days`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} className="chart-grid" />
            <text x={pad.left - 6} y={y(t) + 4} textAnchor="end" className="chart-axis">
              {t}
            </text>
          </g>
        ))}
        {history.map((p, i) => {
          const x = pad.left + slot * i + (slot - barW) / 2;
          const occH = (p.occupied / total) * innerH;
          const freeH = (p.free / total) * innerH;
          return (
            <g key={p.date} data-testid="chart-bar" data-date={p.date} data-occupied={p.occupied} data-free={p.free}>
              <title>{`${p.date}: ${p.occupied} occupied, ${p.free} free (${SOURCE_LABEL[p.source] ?? p.source})`}</title>
              <rect x={x} y={y(p.occupied) } width={barW} height={occH} className="bar-occupied" />
              <rect x={x} y={y(total)} width={barW} height={freeH} className="bar-free" />
              {occH > 14 && (
                <text x={x + barW / 2} y={y(p.occupied) + occH / 2 + 4} textAnchor="middle" className="bar-label bar-label-light">
                  {p.occupied}
                </text>
              )}
              {freeH > 14 && (
                <text x={x + barW / 2} y={y(total) + freeH / 2 + 4} textAnchor="middle" className="bar-label">
                  {p.free}
                </text>
              )}
              <text x={x + barW / 2} y={H - 12} textAnchor="middle" className="chart-axis">
                {p.date.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="legend" aria-hidden>
        <li>
          <span className="swatch swatch-occupied" /> Occupied
        </li>
        <li>
          <span className="swatch swatch-free" /> Free
        </li>
      </ul>
      <details>
        <summary>Show as table</summary>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Occupied</th>
              <th>Free</th>
              <th>Value type</th>
            </tr>
          </thead>
          <tbody>
            {history.map((p) => (
              <tr key={p.date}>
                <td>{p.date}</td>
                <td>{p.occupied}</td>
                <td>{p.free}</td>
                <td>{SOURCE_LABEL[p.source] ?? p.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
