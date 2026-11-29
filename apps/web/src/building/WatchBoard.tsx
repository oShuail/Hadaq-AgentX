// Wall zones that need attention, as tiles (owner: Omar): a small drawing of the facade with the zone lit, the zone,
// its level and why. Most urgent first; a click selects the zone (grid, 3D model, zone facts).
import { useT } from "../i18n";
import { ATTENTION_COLORS, type AttentionItem, type AttentionLevel } from "../twin/WallZones";

const LEVEL: Record<AttentionLevel, [string, string]> = {
  critical: ["Critical", "حرجة"],
  high: ["High", "مرتفعة"],
  watch: ["Watch", "متابعة"],
};
const ORDER: AttentionLevel[] = ["critical", "high", "watch"];

interface Props {
  items: AttentionItem[];
  rows: number;
  cols: number;
  selected: string | null;
  onPick: (zoneId: string) => void;
}

export default function WatchBoard({ items, rows, cols, selected, onPick }: Props) {
  const { t } = useT();
  const counts = ORDER.map((l) => ({ l, n: items.filter((i) => i.level === l).length })).filter((c) => c.n);
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level));

  return (
    <div className="watch">
      <div className="watch-head">
        <span className="watch-title">{t("Zones to watch", "مناطق تحتاج متابعة")}</span>
        <span className="watch-counts">
          {counts.map(({ l, n }) => (
            <span key={l} style={{ ["--c" as string]: ATTENTION_COLORS[l] }}>
              <i />
              <b>{n}</b> {t(...LEVEL[l])}
            </span>
          ))}
        </span>
      </div>
      <div className="watch-grid">
        {sorted.map((a) => {
          const m = a.zoneId.match(/R(\d+)C(\d+)$/);
          const row = m ? Number(m[1]) : 0;
          const col = m ? Number(m[2]) : 0;
          const color = ATTENTION_COLORS[a.level];
          return (
            <button
              key={a.zoneId}
              className={`watch-tile${selected === a.zoneId ? " sel" : ""}`}
              style={{ ["--c" as string]: color }}
              onClick={() => onPick(a.zoneId)}
              aria-pressed={selected === a.zoneId}
            >
              <MiniWall row={row} col={col} rows={rows} cols={cols} color={color} />
              <span className="watch-zone">
                <b dir="ltr">{a.zoneId.split("-").pop()}</b>
                <span className="watch-lvl">{t(...LEVEL[a.level])}</span>
              </span>
              {a.reasons[0] && <span className="watch-why">{a.reasons[0]}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The facade drawn small: parapet on top, the grid, the zone filled in. Column 1 on the left, row 1 at the base. */
function MiniWall({ row, col, rows, cols, color }: { row: number; col: number; rows: number; cols: number; color: string }) {
  const W = 96;
  const H = 40;
  const top = 8;
  const cw = W / cols;
  const rh = (H - top) / rows;
  return (
    <svg className="miniwall" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ direction: "ltr" }}>
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M${i * 8} ${top} v-3 h2 l2 -4 l2 4 h2 v3z`} fill="#8a6345" />
      ))}
      <rect x="0" y={top} width={W} height={H - top} fill="#a9774f" />
      {Array.from({ length: rows * cols }, (_, k) => {
        const r = Math.floor(k / cols) + 1;
        const c = (k % cols) + 1;
        const on = r === row && c === col;
        return (
          <rect
            key={k}
            x={(c - 1) * cw + 0.5}
            y={top + (rows - r) * rh + 0.5}
            width={cw - 1}
            height={rh - 1}
            fill={on ? color : "transparent"}
            stroke={on ? "#fff4e2" : "rgba(255,244,226,0.28)"}
            strokeWidth={on ? 1.2 : 0.5}
          />
        );
      })}
    </svg>
  );
}
