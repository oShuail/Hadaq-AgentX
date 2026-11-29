// One wall zone at a glance (owner: Omar), on the building page and in the map's side panel: where it is, how risky,
// what damage is there and the first thing to do. Only what is known is shown: no "none", no formulas.
import { useT } from "../i18n";
import { RISK_NAMES, sensorLabel } from "../names";
import { RISK_COLORS } from "../twin/colors";
import type { RiskLevel, SensorSpec } from "../types/contracts";

export interface ZoneDamage {
  name_ar: string;
  name_en: string;
  active?: boolean;
  step_ar?: string;
  step_en?: string;
}

interface Props {
  zoneId: string;
  risk?: RiskLevel | null;
  moisture?: number; // 0..1, peak in the latest run
  sensors?: SensorSpec[];
  damage?: ZoneDamage[];
}

const ROW_AR: Record<number, string> = { 1: "القاعدة", 4: "أعلى الجدار" };
const ROW_EN: Record<number, string> = { 1: "base", 4: "top of the wall" };

/** "the base, column 4" from B01-W01-R1C4. */
export function zonePlace(zoneId: string, ar: boolean): string {
  const m = zoneId.match(/R(\d+)C(\d+)$/);
  if (!m) return "";
  const r = Number(m[1]);
  const c = Number(m[2]);
  return ar ? `${ROW_AR[r] ?? `الصف ${r}`} · العمود ${c}` : `${ROW_EN[r] ?? `row ${r}`} · column ${c}`;
}

/** The first clause of a treatment: "Find the moisture source" out of a paragraph. */
export function firstStep(step: string | undefined): string | null {
  if (!step) return null;
  const s = step.split(/[،,.؛;:]/)[0]?.trim();
  return s ? s : null;
}

export default function ZoneCard({ zoneId, risk, moisture, sensors = [], damage = [] }: Props) {
  const { t, ar } = useT();
  const short = zoneId.split("-").pop() ?? zoneId;
  const step = firstStep(ar ? damage[0]?.step_ar : damage[0]?.step_en);
  const wet = moisture !== undefined && moisture >= 0.3;
  return (
    <div className="zcard">
      <div className="zcard-head">
        <b dir="ltr">{short}</b>
        <span className="muted">{zonePlace(zoneId, ar)}</span>
        {risk && (
          <span className="zchip risk" style={{ color: RISK_COLORS[risk], borderColor: RISK_COLORS[risk] }}>
            {ar ? RISK_NAMES[risk].ar : RISK_NAMES[risk].en}
          </span>
        )}
      </div>
      {(damage.length > 0 || wet || sensors.length > 0) && (
        <div className="zchips">
          {damage.map((d, i) => (
            <span key={i} className="zchip dmg">
              {ar ? d.name_ar : d.name_en}
              {d.active ? <small>{t(" · growing", " · يتزايد")}</small> : null}
            </span>
          ))}
          {wet && <span className="zchip wet">{t(`moisture ${Math.round(moisture! * 100)}%`, `رطوبة ${Math.round(moisture! * 100)}%`)}</span>}
          {sensors.map((s) => (
            <span key={s.id} className="zchip">{sensorLabel(s, ar)}</span>
          ))}
        </div>
      )}
      {step && (
        <p className="zstep">
          <span>{t("First step:", "أول خطوة:")}</span> {step}
        </p>
      )}
      {risk === "low" && !damage.length && !wet && <p className="zstep muted">{t("Nothing to worry about here.", "ما فيه شي يقلق هنا.")}</p>}
    </div>
  );
}
