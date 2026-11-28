// Damage map: the Damage and Treatment agent's latest report drawn on the photo it came from.
// One colour per damage family with a fixed legend; every mark is numbered and named, so identity never
// rests on colour alone. Click a mark, a legend entry or a list row to see the treatment, materials and tools.
import { useMemo, useState } from "react";

import { API_URL } from "../config";
import { useT } from "../i18n";
import { DAMAGE_FAMILIES, type DamageItem, type DamageReportEvent, FAMILY_ORDER, familyOf } from "../twin/damage";
import { RISK_COLORS } from "../twin/colors";

interface Props {
  damage: DamageReportEvent | null;
  wallBox: number[] | null; // [x0, y0, x1, y1] of the wall face in the photo (camera entry of the registry)
  rows: number;
  cols: number;
}

const PRIORITY_RANK = { low: 0, medium: 1, high: 2 } as const;
const PRIORITY_COLOR = { low: RISK_COLORS.low, medium: RISK_COLORS.medium, high: RISK_COLORS.high } as const;

const shortZone = (zoneId: string) => zoneId.split("-").pop() ?? zoneId;
const colorOf = (item: DamageItem) => DAMAGE_FAMILIES[familyOf(item.damage_type)].color;
const pct = (value: number, total: number) => `${(value / total) * 100}%`;

const PRIORITY_AR = { low: "منخفضة", medium: "متوسطة", high: "مرتفعة" } as const;
const SEVERITY_AR: Record<string, string> = { light: "خفيف", minor: "خفيف", moderate: "متوسط", medium: "متوسط", severe: "شديد" };

function detail(item: DamageItem, ar = false): string {
  const sev = item.severity ? (ar ? SEVERITY_AR[item.severity] ?? item.severity : item.severity) : "";
  const mm = item.crack_width_mm != null ? ` ${item.crack_width_mm} ${ar ? "مم" : "mm"}` : "";
  const parts = [sev ? `${sev}${mm}` : "", item.active ? (ar ? "يتزايد" : "growing") : ""];
  return parts.filter(Boolean).join(ar ? "، " : ", ");
}

export default function DamageMap({ damage, wallBox, rows, cols }: Props) {
  const { t, ar, date } = useT();
  const name = (item: DamageItem) => (ar ? item.name_ar : item.name_en);
  const list = (xs: string[]) => xs.join(ar ? "، " : ", ");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [showZones, setShowZones] = useState(false);

  const items = useMemo(() => damage?.report.items ?? [], [damage]);
  const families = useMemo(
    () =>
      FAMILY_ORDER.map((family) => {
        const own = items.map((item, index) => ({ item, index })).filter(({ item }) => familyOf(item.damage_type) === family);
        const types = new Map<string, { name: string; count: number; first: number }>();
        for (const { item, index } of own) {
          const entry = types.get(item.damage_type) ?? { name: ar ? item.name_ar : item.name_en, count: 0, first: index };
          entry.count += 1;
          types.set(item.damage_type, entry);
        }
        return { family, types: [...types.values()] };
      }).filter((f) => f.types.length > 0),
    [items, ar],
  );

  if (!damage) {
    return (
      <p className="placeholder">
        {t(
          "No damage report yet. When the camera sends a photo with new or grown damage, the agent maps it here on its own.",
          "لا يوجد تقرير تلف بعد. عندما ترسل الكاميرا صورة فيها تلف جديد أو متزايد، يرسمه الوكيل هنا تلقائياً.",
        )}
      </p>
    );
  }

  const mostUrgent = items.reduce((best, item, i) => (PRIORITY_RANK[item.priority] > PRIORITY_RANK[items[best].priority] ? i : best), 0);
  const selected = picked ?? (items.length ? mostUrgent : null);
  const current = selected !== null ? items[selected] : null;
  const synthetic = damage.report.photo_provenance === "synthetic";

  return (
    <div className="damage">
      <div className="dmeta small">
        <span className="badge warn">{t("Waiting for expert approval", "بانتظار اعتماد المختص")}</span>
        <span className="prio" style={{ color: PRIORITY_COLOR[damage.priority] }}>{ar ? `أولوية ${PRIORITY_AR[damage.priority]}` : `${damage.priority} priority`}</span>
        <span className="muted">
          {date(damage.ts, { timeStyle: "medium" })} · {ar ? `${items.length} نتيجة` : `${items.length} finding${items.length === 1 ? "" : "s"}`}
          {synthetic ? t(" · simulated photo", " · صورة محاكاة") : ""}
        </span>
        <label className="ztoggle">
          <input type="checkbox" checked={showZones} onChange={(e) => setShowZones(e.target.checked)} /> {t("Zones", "المناطق")}
        </label>
      </div>

      <div className="dmap">
        <img
          src={`${API_URL}/photos/${damage.report.photo_id}/file`}
          alt={t("Wall photo the damage report was made from", "صورة الجدار التي بُني عليها التقرير")}
          onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        />
        {size && showZones && wallBox && (
          <div
            className="zones"
            dir="ltr"
            style={{
              left: pct(wallBox[0], size.w),
              top: pct(wallBox[1], size.h),
              width: pct(wallBox[2] - wallBox[0], size.w),
              height: pct(wallBox[3] - wallBox[1], size.h),
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gridTemplateRows: `repeat(${rows}, 1fr)`,
            }}
            aria-hidden="true"
          >
            {Array.from({ length: rows }, (_, i) => rows - i).map((r) =>
              Array.from({ length: cols }, (_, c) => <span key={`${r}-${c}`}>R{r}C{c + 1}</span>),
            )}
          </div>
        )}
        {size &&
          items.map((item, i) => {
            if (!item.bbox_xyxy || item.bbox_xyxy.length !== 4) return null;
            const [x0, y0, x1, y1] = item.bbox_xyxy;
            const family = DAMAGE_FAMILIES[familyOf(item.damage_type)];
            return (
              <button
                key={item.detection_id}
                className={`dmark ${family.dashed ? "dashed" : ""} ${selected === i ? "sel" : ""}`}
                style={{ ["--c" as string]: family.color, left: pct(x0, size.w), top: pct(y0, size.h), width: pct(x1 - x0, size.w), height: pct(y1 - y0, size.h) }}
                onClick={() => setPicked(i)}
                aria-label={`${i + 1}. ${name(item)} ${t("at", "في")} ${shortZone(item.zone_id)}`}
                title={`${i + 1}. ${name(item)} · ${shortZone(item.zone_id)}`}
              >
                <span className="num" style={{ ["--c" as string]: family.color }}>{i + 1}</span>
              </button>
            );
          })}
      </div>

      <div className="dlegend" aria-label={t("Colour key", "مفتاح الألوان")}>
        {families.map(({ family, types }) => {
          const f = DAMAGE_FAMILIES[family];
          return (
            <div key={family} className="fam">
              <i className={`sw ${f.dashed ? "dashed" : ""}`} style={{ ["--c" as string]: f.color }} />
              <span>
                <b>{ar ? f.labelAr : f.label}</b>{" "}
                {types.map((ty) => (
                  <button key={ty.name} className="linkish" onClick={() => setPicked(ty.first)}>
                    {ty.name} ×{ty.count}
                  </button>
                ))}
              </span>
            </div>
          );
        })}
      </div>

      <ol className="dlist">
        {items.map((item, i) => (
          <li key={item.detection_id}>
            <button className={selected === i ? "sel" : ""} onClick={() => setPicked(i)}>
              <span className="num" style={{ ["--c" as string]: colorOf(item) }}>{i + 1}</span>
              <span className="grow">
                {name(item)} <span className="muted" lang={ar ? "en" : "ar"}>{ar ? item.name_en : item.name_ar}</span>
                <span className="muted"> · {shortZone(item.zone_id)}{detail(item, ar) ? ` · ${detail(item, ar)}` : ""}</span>
              </span>
              <span className="prio" style={{ color: PRIORITY_COLOR[item.priority] }}>{ar ? PRIORITY_AR[item.priority] : item.priority}</span>
            </button>
          </li>
        ))}
      </ol>

      {current && selected !== null && (
        <div className="dcard">
          <div className="dcard-head">
            <span className="num" style={{ ["--c" as string]: colorOf(current) }}>{selected + 1}</span>
            <strong>{name(current)}</strong>
            <span className="muted" lang={ar ? "en" : "ar"}>{ar ? current.name_en : current.name_ar}</span>
          </div>
          <div className="muted small">
            {current.zone_id}{!ar && current.position_en ? ` · ${current.position_en}` : ""}
          </div>
          {current.needs_review && <div className="review small">{t("Type to be confirmed by the expert.", "النوع يحتاج تأكيد المختص.")}</div>}
          <dl>
            {detail(current, ar) && (
              <>
                <dt>{t("Severity", "الشدة")}</dt>
                <dd>{detail(current, ar)}</dd>
              </>
            )}
            <dt>{t("Treatment", "المعالجة")}</dt>
            <dd>{ar ? current.step_ar : current.step_en}</dd>
            {(current.refer_to_engineer || current.fix_moisture_source_first || current.test_on_small_area_first) && (
              <>
                <dt>{t("First", "أولاً")}</dt>
                <dd>
                  {[
                    current.refer_to_engineer && t("a structural engineer checks it before any filling", "يفحصه مهندس إنشائي قبل أي ملء"),
                    current.fix_moisture_source_first && t("treat the moisture source", "معالجة مصدر الرطوبة"),
                    current.test_on_small_area_first && t("test on a small area", "التجربة على مساحة صغيرة"),
                  ]
                    .filter(Boolean)
                    .join(ar ? "؛ " : "; ")}
                </dd>
              </>
            )}
            <dt>{t("Materials", "المواد")}</dt>
            <dd>{list(ar ? current.materials_ar : current.materials_en)}</dd>
            <dt>{t("Tools", "الأدوات")}</dt>
            <dd>{list(ar ? current.tools_ar : current.tools_en)}</dd>
            {current.avoid_en.length > 0 && (
              <>
                <dt>{t("Avoid", "تجنّب")}</dt>
                <dd>{current.avoid_en.join(", ")}</dd>
              </>
            )}
            <dt>{t("Source", "المصدر")}</dt>
            <dd>
              {current.source_label_en}
              {current.source === "team_proposal" ? t(", a conservator must confirm it", "، يحتاج تأكيد مختص الترميم") : ""}
            </dd>
          </dl>
        </div>
      )}

      {damage.report.first_steps_en.length > 0 && (
        <p className="dfirst small">
          {t("Before any repair:", "قبل أي ترميم:")} {(ar ? damage.report.first_steps_ar : damage.report.first_steps_en).join(ar ? "؛ " : "; ")}.
        </p>
      )}
    </div>
  );
}
