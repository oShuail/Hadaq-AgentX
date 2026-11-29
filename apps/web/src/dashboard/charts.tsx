// Small SVG charts for the admin dashboard (owner: Omar). No chart library: a donut, horizontal bars, stacked columns,
// a wall heat grid and a line chart, all in the muted HUD palette. Numbers always sit next to the marks.
import type { CSSProperties, ReactNode } from "react";

import type { Escalation } from "../types/contracts";

/** One colour per escalation level, the same on every chart and chip (muted: rose, gold, stone, sage). */
export const ESC_COLOR: Record<Escalation, string> = {
  urgent: "#C07A7A",
  high: "#C9A24D",
  medium: "#9C8F78",
  low: "#6B9E78",
};
export const ESC_LEVELS: Escalation[] = ["urgent", "high", "medium", "low"];

export interface Part {
  label: string;
  value: number;
  color: string;
}

/** A donut with the total in the middle and a key with the numbers. */
export function Donut({ parts, center, sub }: { parts: Part[]; center: string; sub: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let at = 0;
  return (
    <div className="dz-donut">
      <svg viewBox="0 0 110 110" role="img" aria-label={`${center} ${sub}`}>
        <circle cx="55" cy="55" r={r} fill="none" stroke="rgba(255,240,220,0.07)" strokeWidth="14" />
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => {
              const len = (p.value / total) * c;
              const el = (
                <circle
                  key={p.label}
                  cx="55"
                  cy="55"
                  r={r}
                  fill="none"
                  stroke={p.color}
                  strokeWidth="14"
                  strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
                  strokeDashoffset={-at}
                  transform="rotate(-90 55 55)"
                />
              );
              at += len;
              return el;
            })}
        <text x="55" y="55" textAnchor="middle" className="dz-donut-n">
          {center}
        </text>
        <text x="55" y="71" textAnchor="middle" className="dz-donut-sub">
          {sub}
        </text>
      </svg>
      <ul className="dz-key">
        {parts.map((p) => (
          <li key={p.label}>
            <i style={{ background: p.color }} />
            <span>{p.label}</span>
            <b>{p.value}</b>
            <small>{total ? Math.round((p.value / total) * 100) : 0}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars, longest first as given; a row can be clicked. */
export function HBars({
  rows,
  unit = "",
  max,
  onRow,
}: {
  rows: { key: string; label: ReactNode; value: number; color: string; ghost?: number; note?: string }[];
  unit?: string;
  max?: number;
  onRow?: (key: string) => void;
}) {
  const top = max ?? Math.max(1, ...rows.map((r) => Math.max(r.value, r.ghost ?? 0)));
  return (
    <ul className="dz-hbars">
      {rows.map((r) => (
        <li key={r.key} className={onRow ? "click" : ""} onClick={onRow ? () => onRow(r.key) : undefined}>
          <span className="dz-hbar-label">{r.label}</span>
          <span className="dz-hbar-track">
            {r.ghost !== undefined && <i className="ghost" style={{ width: `${(r.ghost / top) * 100}%` }} />}
            <i style={{ width: `${(r.value / top) * 100}%`, background: r.color }} />
          </span>
          <b>
            {r.value}
            {unit}
          </b>
          {r.note && <small className="dz-hbar-note">{r.note}</small>}
        </li>
      ))}
    </ul>
  );
}

/** Stacked columns (one per date), urgent at the bottom. */
export function Columns({ groups, height = 130 }: { groups: { key: string; label: string; parts: Part[] }[]; height?: number }) {
  const max = Math.max(1, ...groups.map((g) => g.parts.reduce((s, p) => s + p.value, 0)));
  const w = 100 / Math.max(1, groups.length);
  return (
    <div className="dz-cols" style={{ height }}>
      {groups.map((g) => {
        const total = g.parts.reduce((s, p) => s + p.value, 0);
        return (
          <div key={g.key} className="dz-col" style={{ width: `${w}%` }}>
            <b>{total}</b>
            <div className="dz-col-stack" style={{ height: `${(total / max) * 100}%` }}>
              {g.parts
                .filter((p) => p.value > 0)
                .map((p) => (
                  <i key={p.label} title={`${p.label}: ${p.value}`} style={{ flexGrow: p.value, background: p.color }} />
                ))}
            </div>
            <span>{g.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export interface Cell {
  color: string;
  mark?: string; // a number or a short label on the cell
  title?: string;
  strong?: boolean; // outlined
}

/** The wall face as a grid: column 1 on the left, row 1 (the base) at the bottom, as you face the facade. */
export function WallHeat({
  rows,
  cols,
  cells,
  selected,
  onCell,
  empty = "rgba(217, 195, 160, 0.16)",
}: {
  rows: number;
  cols: number;
  cells: Record<string, Cell>;
  selected?: string | null;
  onCell?: (zone: string) => void;
  empty?: string;
}) {
  const order: string[] = [];
  for (let r = rows; r >= 1; r--) for (let c = 1; c <= cols; c++) order.push(`R${r}C${c}`);
  return (
    <div className="dz-wall" dir="ltr">
      <div className="dz-wall-parapet" aria-hidden="true" />
      <div className="dz-wall-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {order.map((z) => {
          const cell = cells[z];
          return (
            <button
              key={z}
              className={`dz-cell${cell?.strong ? " strong" : ""}${selected === z ? " sel" : ""}`}
              style={{ background: cell?.color ?? empty }}
              title={cell?.title ? `${z} · ${cell.title}` : z}
              onClick={onCell ? () => onCell(z) : undefined}
            >
              {cell?.mark ?? ""}
            </button>
          );
        })}
      </div>
      <div className="dz-wall-ground" aria-hidden="true" />
    </div>
  );
}

/** Lines over hours with an optional threshold, ticks once a day. */
export function Lines({
  series,
  threshold,
  ticks,
  height = 150,
}: {
  series: { label: string; color: string; values: number[] }[];
  threshold?: number;
  ticks: { at: number; label: string }[];
  height?: number;
}) {
  const n = Math.max(2, ...series.map((s) => s.values.length));
  const W = 600;
  const H = height;
  const pad = { l: 26, r: 8, t: 8, b: 20 };
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - Math.max(0, Math.min(1, v))) * (H - pad.t - pad.b);
  return (
    <div className="dz-lines" dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img">
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="grid" />
            <text x={pad.l - 4} y={y(v) + 3} textAnchor="end" className="axis">
              {Math.round(v * 100)}
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <g key={t.at}>
            <line x1={x(t.at)} x2={x(t.at)} y1={pad.t} y2={H - pad.b} className="grid day" />
            <text x={x(t.at) + 3} y={H - 6} className="axis">
              {t.label}
            </text>
          </g>
        ))}
        {threshold !== undefined && <line x1={pad.l} x2={W - pad.r} y1={y(threshold)} y2={y(threshold)} className="limit" />}
        {series.map((s) => (
          <polyline
            key={s.label}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            points={s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
          />
        ))}
      </svg>
      <div className="dz-lines-key">
        {series.map((s) => (
          <span key={s.label}>
            <i style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A KPI tile: the number big, a label, and an optional small visual under it. */
export function Kpi({ label, value, unit, tone, children }: { label: string; value: string; unit?: string; tone?: string; children?: ReactNode }) {
  return (
    <div className="dz-kpi" style={tone ? ({ "--tone": tone } as CSSProperties) : undefined}>
      <span className="dz-kpi-label">{label}</span>
      <span className="dz-kpi-value">
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {children}
    </div>
  );
}

/** A thin stacked bar (inside a KPI tile). */
export function Stack({ parts }: { parts: Part[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <span className="dz-stack" aria-hidden="true">
      {total > 0 && parts.filter((p) => p.value > 0).map((p) => <i key={p.label} style={{ flexGrow: p.value, background: p.color }} />)}
    </span>
  );
}

/** A card on the dashboard grid. */
export function Card({ title, extra, className = "", children }: { title: string; extra?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`dz-card ${className}`}>
      <header>
        <h3>{title}</h3>
        {extra}
      </header>
      {children}
    </section>
  );
}
