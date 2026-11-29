// The agent's damage answer as cards (owner: Omar): one card per finding it cites, with a 3D picture of the wall zone
// taken from the real Qasr Salwa model on the map (twin3d/zoneShots.ts), the type, priority, detector confidence,
// the treatment as short steps, and the materials and tools as chips. The first card is open; the rest open on a
// click. A click on the picture flies the map to that zone. The full answer text stays one click away in AgentChat.
import { useEffect, useState } from "react";

import { useT } from "../i18n";
import { zoneShot } from "../twin3d/zoneShots";
import type { ChatDamage, ChatDamageItem } from "../types/contracts";

export const PRIORITY_COLOR: Record<ChatDamageItem["priority"], string> = { high: "#c07a7a", medium: "#c9a24d", low: "#6b9e78" };
const PRIORITY_AR: Record<ChatDamageItem["priority"], string> = { high: "عالية", medium: "متوسطة", low: "منخفضة" };
const PRIORITY_EN: Record<ChatDamageItem["priority"], string> = { high: "High", medium: "Medium", low: "Low" };

interface Props {
  damage: ChatDamage;
  onZone?: (zoneId: string) => void;
  onEvidence?: (id: string) => void;
  onReport?: () => void; // ask the agent to send the damage report to the expert (and save the PDF)
  onPdf?: () => void; // save the PDF again
  pdfBusy?: boolean;
  reportSent?: boolean;
}

/** "a, then b. c" -> ["a", "b", "c"]; sentences that only say what to avoid are dropped (the avoid chips show them). */
function steps(text: string, ar: boolean): string[] {
  return text
    .split(/\.\s+|،\s*ثم\s+|,\s*then\s+|;\s+/)
    .map((s) => s.replace(/\.$/, "").trim())
    .filter((s) => s && !(ar ? /^و?يُ?تجنب/.test(s) : /^avoid/i.test(s)))
    .map((s) => (ar ? s : s[0].toUpperCase() + s.slice(1)));
}

export default function DamageCards({ damage, onZone, onEvidence, onReport, onPdf, pdfBusy, reportSent }: Props) {
  const { t, ar } = useT();
  const [open, setOpen] = useState<string | null>(damage.items[0]?.detection_id ?? null);
  const counts = (["high", "medium", "low"] as const)
    .map((p) => ({ p, n: damage.items.filter((i) => i.priority === p).length }))
    .filter((c) => c.n);

  return (
    <div className="dcards">
      <div className="dcards-head">
        <span className="dcards-title">
          <b>{damage.items.length}</b> {ar ? (damage.items.length === 1 ? "نتيجة" : "نتائج") : damage.items.length === 1 ? "finding" : "findings"}
          <span className="dcards-sub">{t("latest wall photo", "آخر صورة للجدار")}</span>
        </span>
        <span className="dcards-counts">
          {counts.map(({ p, n }) => (
            <span key={p} className="pdot" style={{ ["--c" as string]: PRIORITY_COLOR[p] }}>
              <i />
              {n} {ar ? PRIORITY_AR[p] : PRIORITY_EN[p].toLowerCase()}
            </span>
          ))}
        </span>
      </div>

      {damage.items.map((item, i) => (
        <DamageCard
          key={item.detection_id}
          n={i + 1}
          item={item}
          rows={damage.rows}
          cols={damage.cols}
          open={open === item.detection_id}
          onToggle={() => setOpen((o) => (o === item.detection_id ? null : item.detection_id))}
          onZone={onZone}
          onEvidence={onEvidence}
        />
      ))}

      {onReport && !reportSent && (
        <button className="dreport" onClick={onReport} disabled={pdfBusy}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />
          </svg>
          {pdfBusy ? t("Preparing the PDF…", "جاري تجهيز ملف PDF…") : t("Send the damage report to the expert", "أرسل تقرير التلف للمختص")}
        </button>
      )}
      {onPdf && reportSent && (
        <button className="dpdf" onClick={onPdf} disabled={pdfBusy}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
          </svg>
          {pdfBusy ? t("Preparing the PDF…", "جاري تجهيز ملف PDF…") : t("Download the report (PDF)", "تنزيل التقرير PDF")}
        </button>
      )}
    </div>
  );
}

function DamageCard(p: {
  n: number;
  item: ChatDamageItem;
  rows: number;
  cols: number;
  open: boolean;
  onToggle: () => void;
  onZone?: (zoneId: string) => void;
  onEvidence?: (id: string) => void;
}) {
  const { item, open } = p;
  const { t, ar } = useT();
  const color = PRIORITY_COLOR[item.priority];
  const shot = useZoneShot(item.zone_id, color);
  const L = (a: string | null | undefined, e: string | null | undefined) => (ar ? a : e) ?? "";
  const list = (a: string[], e: string[]) => (ar ? a : e);
  const confidence = item.confidence !== null ? Math.round(item.confidence * 100) : null;
  const treatment = steps(L(item.step_ar, item.step_en), ar);
  const first = L(item.first_step_ar, item.first_step_en);
  const avoid = list(item.avoid_ar, item.avoid_en);

  const flags: { key: string; label: string; tone: "water" | "warn" | "test" }[] = [];
  if (item.fix_moisture_source_first) flags.push({ key: "water", label: t("Moisture source first", "الرطوبة أولاً"), tone: "water" });
  if (item.growing) flags.push({ key: "grow", label: item.growth_pct !== null ? t(`Growing ${item.growth_pct}%`, `يكبر ${item.growth_pct}%`) : t("Growing", "يكبر"), tone: "warn" });
  if (item.needs_review)
    flags.push({
      key: "review",
      label: `${t("Expert to confirm", "يحتاج تأكيد المختص")}${list(item.alternatives_ar, item.alternatives_en).length ? ` (${t("or", "أو")} ${list(item.alternatives_ar, item.alternatives_en).join(ar ? "، " : ", ")})` : ""}`,
      tone: "warn",
    });
  if (item.refer_to_engineer) flags.push({ key: "eng", label: t("Structural engineer", "مهندس إنشائي"), tone: "warn" });
  if (item.test_on_small_area_first) flags.push({ key: "test", label: t("Test a small area first", "جرّب على مساحة صغيرة"), tone: "test" });

  return (
    <article className={`dcard2${open ? " open" : ""}`} style={{ ["--c" as string]: color }}>
      <button
        className="dshot"
        onClick={() => p.onZone?.(item.zone_id)}
        title={t("Show this zone on the 3D model", "اعرض المنطقة على المجسم")}
        aria-label={`${item.zone} · ${t("Show on the 3D model", "اعرض على المجسم")}`}
      >
        {shot ? <img src={shot} alt="" /> : <ZoneSketch row={item.row} col={item.col} rows={p.rows} cols={p.cols} color={color} loading={shot === undefined} />}
        <span className="dzone" dir="ltr">{item.zone}</span>
        <span className="dshot-hint">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M12 2l9 5v10l-9 5-9-5V7z" />
            <path d="M12 22V12M21 7l-9 5-9-5" />
          </svg>
          {t("On the model", "على المجسم")}
        </span>
      </button>

      <button className="dhead" onClick={p.onToggle} aria-expanded={open}>
        <span className="num" style={{ ["--c" as string]: color }}>{p.n}</span>
        <span className="dname">{L(item.name_ar, item.name_en)}</span>
        <span className="prio" style={{ color }}>{ar ? PRIORITY_AR[item.priority] : PRIORITY_EN[item.priority]}</span>
        <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <div className="dstats">
        {confidence !== null && (
          <span className="dconf" title={t("How sure the detection model is that this damage is really here", "مدى تأكد نموذج الكشف أن هذا التلف موجود فعلاً")}>
            <span className="lbl">{t("AI certainty", "ثقة الكشف")}</span>
            <span className="bar"><i style={{ width: `${confidence}%` }} /></span>
            <b dir="ltr">{confidence}%</b>
          </span>
        )}
        {item.crack_width_mm !== null && (
          <span className="dstat" dir="auto">
            {t("Width", "العرض")} <b dir="ltr">{item.crack_width_mm} mm</b>
            {item.severity && <> · {L(item.severity_ar, item.severity)}</>}
          </span>
        )}
      </div>

      {flags.length > 0 && (
        <div className="dflags">
          {flags.map((f) => (
            <span key={f.key} className={`dflag ${f.tone}`}>
              <FlagIcon tone={f.tone} />
              {f.label}
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="ddetail">
          {first && <p className="dfirst">{first}</p>}
          <ol className="dsteps">
            {treatment.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <Chips label={t("Materials", "المواد")} items={list(item.materials_ar, item.materials_en)} />
          <Chips label={t("Tools", "الأدوات")} items={list(item.tools_ar, item.tools_en)} />
          {avoid.length > 0 && <Chips label={t("Avoid", "تجنّب")} items={avoid} tone="avoid" />}
          <div className="dfoot">
            <span className={`dsrc ${item.source === "team_proposal" ? "team" : ""}`}>{L(item.source_label_ar, item.source_label_en)}</span>
            {p.onEvidence && (
              <button className="dev" onClick={() => p.onEvidence!(item.detection_id)} title={t("Open the record behind this", "افتح السجل")} dir="ltr">
                {item.detection_id}
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function Chips({ label, items, tone = "" }: { label: string; items: string[]; tone?: string }) {
  if (!items.length) return null;
  return (
    <div className={`dchips ${tone}`}>
      <span className="dlabel">{label}</span>
      {items.map((x) => (
        <span key={x} className="dchip">{x}</span>
      ))}
    </div>
  );
}

function FlagIcon({ tone }: { tone: "water" | "warn" | "test" }) {
  const common = { width: 12, height: 12, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (tone === "water") return <svg {...common}><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></svg>;
  if (tone === "test") return <svg {...common}><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /></svg>;
  return <svg {...common}><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></svg>;
}

/** undefined while the picture is being taken, null when there is none (no map or no model), else the data URL. */
function useZoneShot(zoneId: string, color: string): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setUrl(undefined);
    zoneShot(zoneId, color).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [zoneId, color]);
  return url;
}

/** The fallback picture: the facade drawn flat with its parapet, the grid, and the zone filled in. */
function ZoneSketch({ row, col, rows, cols, color, loading }: { row: number | null; col: number | null; rows: number; cols: number; color: string; loading: boolean }) {
  const W = 320;
  const H = 150;
  const x0 = 14;
  const top = 34;
  const wallW = W - 2 * x0;
  const wallH = H - top - 12;
  const cw = wallW / cols;
  const rh = wallH / rows;
  const teeth = Array.from({ length: Math.round(wallW / 16) }, (_, i) => i);
  return (
    <svg className={`zsketch${loading ? " loading" : ""}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ direction: "ltr" }}>
      <rect width={W} height={H} fill="#20160f" />
      <rect x="0" y={H - 12} width={W} height="12" fill="#2c1f15" />
      {teeth.map((i) => (
        <path key={i} d={`M${x0 + i * 16} ${top} l0 -8 l4 0 l4 -8 l4 8 l4 0 l0 8z`} fill="#9a6a45" />
      ))}
      <rect x={x0} y={top} width={wallW} height={wallH} fill="#b07a50" />
      {Array.from({ length: rows * cols }, (_, k) => {
        const r = Math.floor(k / cols) + 1; // 1 = base
        const c = (k % cols) + 1; // 1 = left
        const on = r === row && c === col;
        return (
          <rect
            key={k}
            x={x0 + (c - 1) * cw + 1}
            y={top + (rows - r) * rh + 1}
            width={cw - 2}
            height={rh - 2}
            fill={on ? color : "transparent"}
            fillOpacity={on ? 0.75 : 0}
            stroke={on ? "#fff4e2" : "rgba(255,244,226,0.35)"}
            strokeWidth={on ? 2 : 0.8}
          />
        );
      })}
    </svg>
  );
}
