// The conservator's review page (O4), /inspection/<id>: the rectified photo with numbered marks, the urgent banner
// with DGDA's action text, one row per finding (Accept, Correct, Reject), Approve and Print. Reloads on the core's
// live messages for this inspection. The printed report is its own block (print only) and shows every correction.
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";

import { connectLive } from "../api/client";
import { CoreError, core } from "../api/core";
import Brand from "../Brand";
import { CORE_WS } from "../config";
import { LangSwitch, useT } from "../i18n";
import { WALL_NAMES_AR } from "../names";
import { DAMAGE_FAMILIES, FAMILY_ORDER, familyOf } from "../twin/damage";
import type { Finding, Inspection, Registry, WorkOrderDraft } from "../types/contracts";
import { ESCALATION_NAMES_AR, ESCALATION_NAMES_EN, SEVERITY_NAMES_AR, SEVERITY_NAMES_EN } from "../types/contracts";
import FindingRow from "./FindingRow";
import {
  CLOSING_AR,
  REVIEW_NAMES_AR,
  REVIEW_NAMES_EN,
  damageName,
  roleName,
  URGENT_ACTION_AR,
  URGENT_ACTION_EN,
  buildingName,
  effectiveSeverity,
  effectiveType,
  mainCapture,
  numbered,
  pendingCount,
  roleAr,
  shortZone,
  urgentOpen,
  wallOf,
} from "./model";
import WallPhoto from "./WallPhoto";
import "./review.css";

interface Props {
  inspectionId: string;
  onBack: () => void;
}

const RELOAD_ON = new Set(["finding", "review", "inspection", "work_order", "capture"]);


export default function InspectionPage({ inspectionId, onBack }: Props) {
  const { t, ar, dir, date: when } = useT();
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [showZones, setShowZones] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      core
        .inspection(inspectionId)
        .then((i) => {
          setInspection(i);
          setError(null);
        })
        .catch((e) =>
          setError(
            e instanceof CoreError && e.status === 404
              ? t("There is no inspection with this id", "ما فيه فحص بهذا الرقم")
              : `${t("The server did not answer:", "الخادم ما رد:")} ${(e as Error).message}`,
          ),
        ),
    [inspectionId, t],
  );

  useEffect(() => {
    load();
    core.registry().then(setRegistry).catch(() => setRegistry(null));
    let timer: number | undefined;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(load, 300);
    };
    // the core's v2 channels; only messages about this inspection (or a new capture) trigger a reload
    const stop = connectLive(
      CORE_WS,
      (m) => {
        if (!RELOAD_ON.has(m.channel)) return;
        const id = (m.data as { inspection_id?: string | null }).inspection_id;
        if (!id || id === inspectionId) soon();
      },
      (up) => up && soon(),
    );
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [inspectionId, load]);

  const items = useMemo(() => numbered(inspection?.findings ?? []), [inspection]);
  const numberOf = useMemo(() => new Map(items.map(({ n, finding }) => [finding.finding_id, n])), [items]);

  const replace = (updated: Finding) =>
    setInspection((i) => (i ? { ...i, findings: i.findings.map((f) => (f.finding_id === updated.finding_id ? updated : f)) } : i));

  const approve = async () => {
    if (!inspection) return;
    setApproving(true);
    setApproveError(null);
    try {
      setInspection(await core.approve(inspection.inspection_id));
    } catch (e) {
      setApproveError(
        e instanceof CoreError && e.status === 409
          ? t("Review every finding first", "راجع كل النتائج أولاً")
          : `${t("Not approved:", "ما تم الاعتماد:")} ${(e as Error).message}`,
      );
    } finally {
      setApproving(false);
    }
  };

  if (!inspection) {
    return (
      <div className="ipage" dir={dir}>
        <TopBar onBack={onBack} title={t("Inspection review", "مراجعة الفحص")} />
        <p className="iempty">{error ?? t("Loading...", "جاري التحميل...")}</p>
      </div>
    );
  }

  const wall = wallOf(registry, inspection.building_id, inspection.wall_id);
  const name = buildingName(registry, inspection.building_id);
  const capture = mainCapture(inspection);
  const imageUrl = capture?.rectified_url ?? null;
  const urgent = urgentOpen(inspection.findings);
  const summary = latestSummary(inspection, ar);
  const pending = pendingCount(inspection);
  const approved = inspection.status === "approved";
  const title = `${ar ? name.ar : name.en} · ${inspection.wall_id}`;

  return (
    <div className="ipage" dir={dir}>
      <div className="iscreen">
        <TopBar onBack={onBack} title={title}>
          <span className={`badge ${approved ? "ok" : "warn"}`}>{approved ? t("Approved", "معتمد") : t("Draft, waiting for the specialist's approval", "مسودة بانتظار اعتماد المختص")}</span>
          <span className={`conn ${error ? "" : "up"}`}>
            <i />
            {error ? t("Offline", "غير متصل") : t("Live", "مباشر")}
          </span>
        </TopBar>

        {urgent.length > 0 && (
          <div className="iurgent" role="alert">
            <strong>
              {t("Urgent", "عاجل")} ({urgent.length}): {urgent.map((f) => `D${numberOf.get(f.finding_id)} ${shortZone(f.zone_id)}`).join(ar ? "، " : ", ")}
            </strong>
            <span>{ar ? URGENT_ACTION_AR : URGENT_ACTION_EN}</span>
            <small>
              {ar
                ? "(أسئلة الهيئة، س14) الوكيل يصنّف ويرفع الحالة، والقرار لمهندس الترميم ثم مدير الموقع."
                : "(DGDA Q14) The agent classifies and escalates; the conservation engineer, then the site manager, decides."}
            </small>
          </div>
        )}

        {summary && (
          <div className="isummary">
            <strong>{t("The agent's summary", "ملخص الوكيل")}</strong>
            <p>{summary}</p>
          </div>
        )}

        <main className="imain">
          <section className="iview">
            <div className="ivhead">
              <span>
                {wall ? `${ar ? WALL_NAMES_AR[wall.id] ?? wall.name : wall.name} · ${wall.width_m} × ${wall.height_m} ${t("m", "م")}` : inspection.wall_id}
                {capture ? ` · ${t("photo", "صورة")} ${when(capture.captured_at)}` : ""}
                {capture?.scale === "relative" ? t(" · relative scale", " · قياس نسبي") : ""}
              </span>
              <label className="ztoggle">
                <input type="checkbox" checked={showZones} onChange={(e) => setShowZones(e.target.checked)} /> {t("Zone grid", "شبكة المناطق")}
              </label>
            </div>
            {wall ? (
              <WallPhoto wall={wall} imageUrl={imageUrl} items={items} selected={selected} onSelect={setSelected} showZones={showZones} />
            ) : (
              <p className="iempty">
                {t(
                  "The wall record did not come from the server, so the marks cannot be drawn. The list works.",
                  "ما وصل سجل الجدار من الخادم، فما نقدر نرسم العلامات. القائمة تعمل.",
                )}
              </p>
            )}
            <Legend findings={inspection.findings} />
            <p className="inote">
              {ar
                ? `النتائج من نموذج الكشف (${inspection.findings[0]?.model ?? "غير متاح"}). أوزان الأولوية مفترضة. أوامر العمل مسودات تحتاج فحصاً ميدانياً.`
                : `Findings are model output (${capture?.provenance ?? "model_output"} photo, detector ${inspection.findings[0]?.model ?? "n/a"}). Priority weights are ASSUMED. Work orders are drafts that need a field check.`}
            </p>
          </section>

          <aside className="iside">
            <div className="ihead">
              <h2>{title}</h2>
              <p className="muted">
                {ar
                  ? `${inspection.findings.length} نتيجة · ${pending ? `${pending} بانتظار المراجعة` : "كل النتائج مراجعة"}`
                  : `${inspection.findings.length} findings · ${pending ? `${pending} pending review` : "every finding reviewed"}`}
                {approved
                  ? ar
                    ? ` · اعتمده ${roleAr(inspection.approved_by)} ${when(inspection.approved_at)}`
                    : ` · approved by the ${roleName(inspection.approved_by, false).toLowerCase()} ${when(inspection.approved_at)}`
                  : ""}
              </p>
            </div>
            <div className="ilist">
              {items.length === 0 && <p className="iempty">{t("No findings in this inspection.", "ما فيه نتائج في هذا الفحص.")}</p>}
              {items.map(({ n, finding }) => (
                <FindingRow
                  key={`${finding.finding_id}:${finding.review.status}:${finding.review.at ?? ""}`}
                  n={n}
                  finding={finding}
                  selected={selected === finding.finding_id}
                  locked={approved}
                  onSelect={() => setSelected(finding.finding_id)}
                  onReviewed={replace}
                />
              ))}
            </div>
            <div className="iactions">
              {!approved && (
                <button className="approve" disabled={approving || pending > 0} onClick={approve}>
                  {pending > 0 ? t(`Approve the inspection (${pending} left)`, `اعتماد الفحص (باقي ${pending})`) : t("Approve the inspection", "اعتماد الفحص")}
                </button>
              )}
              <button onClick={() => window.print()}>{t("Print the report", "طباعة التقرير")}</button>
              {approveError && <p className="ferr">{approveError}</p>}
            </div>
          </aside>
        </main>
      </div>

      <PrintReport inspection={inspection} title={title} wallLabel={wall ? (ar ? WALL_NAMES_AR[wall.id] ?? wall.name : wall.name) : inspection.wall_id} wall={wall} imageUrl={imageUrl} />
    </div>
  );
}

// colour key: one colour per damage family (as on the building page), dashed = suspected or past repair
function Legend({ findings }: { findings: Finding[] }) {
  const { t, ar } = useT();
  const families = FAMILY_ORDER.filter((fam) => findings.some((f) => familyOf(effectiveType(f)) === fam));
  return (
    <ul className="ilegend">
      {families.map((fam) => (
        <li key={fam}>
          <i style={{ borderColor: DAMAGE_FAMILIES[fam].color, borderStyle: DAMAGE_FAMILIES[fam].dashed ? "dashed" : "solid" }} />
          {ar ? DAMAGE_FAMILIES[fam].labelAr : DAMAGE_FAMILIES[fam].label}
        </li>
      ))}
      {findings.some((f) => f.suspected) && (
        <li>
          <i className="dash" />
          {t("suspected", "اشتباه")}
        </li>
      )}
      {findings.some((f) => f.review.status === "rejected") && (
        <li>
          <i className="rej" />
          {t("rejected", "مرفوض")}
        </li>
      )}
    </ul>
  );
}

function TopBar({ onBack, title, children }: { onBack: () => void; title: string; children?: ReactNode }) {
  const { t } = useT();
  return (
    <header className="topbar">
      <button className="back" onClick={onBack} aria-label={t("Back", "رجوع")}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t("Back", "رجوع")}
      </button>
      <Brand title={title} />
      <div className="top-right">
        {children}
        <LangSwitch />
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- the printed report (print only)

function PrintReport({
  inspection,
  title,
  wallLabel,
  wall,
  imageUrl,
}: {
  inspection: Inspection;
  title: string;
  wallLabel: string;
  wall: ReturnType<typeof wallOf>;
  imageUrl: string | null;
}) {
  const { t, ar, date: when } = useT();
  const sev = ar ? SEVERITY_NAMES_AR : SEVERITY_NAMES_EN;
  const esc = ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN;
  const sep = ar ? "، " : ", ";
  const items = numbered(inspection.findings);
  const numberOf = new Map(items.map(({ n, finding }) => [finding.finding_id, n]));
  const urgent = urgentOpen(inspection.findings);
  const summary = latestSummary(inspection, ar);
  const kept = inspection.work_orders.filter((o) => o.status !== "rejected");
  const approved = inspection.status === "approved";

  return (
    <section className="ireport" aria-hidden="true">
      <h1>{t("Inspection report:", "تقرير فحص:")} {title}</h1>
      <p>
        {wallLabel} · {t("inspection", "الفحص")} {inspection.inspection_id} · {t("started", "بدأ")} {when(inspection.started_at)} ·{" "}
        {approved
          ? `${t("approved by", "معتمد من")} ${roleName(inspection.approved_by, ar)} ${when(inspection.approved_at)}`
          : t("draft, not approved", "مسودة غير معتمدة")}
      </p>
      {summary && (
        <p className="rsummary">
          {t("The agent's summary:", "ملخص الوكيل:")} {summary}
        </p>
      )}
      {urgent.length > 0 && (
        <p className="rurgent">
          {t("Urgent:", "عاجل:")} {urgent.map((f) => `D${numberOf.get(f.finding_id)}`).join(sep)}. {ar ? URGENT_ACTION_AR : URGENT_ACTION_EN}.
        </p>
      )}
      {wall && <WallPhoto wall={wall} imageUrl={imageUrl} items={items} selected={null} />}
      <Legend findings={inspection.findings} />

      <h2>{t("Damage map and priority list", "خريطة التلف وقائمة الأولويات")}</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>{t("Zone", "المنطقة")}</th>
            <th>{t("Type and severity", "النوع والشدة")}</th>
            <th>{t("Priority", "الأولوية")}</th>
            <th>{t("Reason", "السبب")}</th>
            <th>{t("Review", "المراجعة")}</th>
          </tr>
        </thead>
        <tbody>
          {items.map(({ n, finding: f }) => (
            <tr key={f.finding_id} className={f.review.status === "rejected" ? "rejected" : ""}>
              <td>D{n}</td>
              <td>{shortZone(f.zone_id)}</td>
              <td>
                {damageName(effectiveType(f), ar)} ({sev[effectiveSeverity(f)]}){f.suspected ? t(", suspected", "، اشتباه") : ""}
                {ar && f.lookalike?.note_ar && <div className="small">{f.lookalike.note_ar}</div>}
              </td>
              <td>{f.priority ? `${esc[f.priority.escalation]} (${f.priority.score})` : ""}</td>
              <td>{ar ? f.priority?.reason_ar : f.priority?.reason_en ?? f.priority?.reason_ar}</td>
              <td>
                {(ar ? REVIEW_NAMES_AR : REVIEW_NAMES_EN)[f.review.status]}
                {f.review.status === "corrected" && (
                  <div className="small">
                    {t("corrected from", "صُحح من")} {damageName(f.damage_type, ar)} ({sev[f.severity]}) {t("to", "إلى")}{" "}
                    {damageName(effectiveType(f), ar)} ({sev[effectiveSeverity(f)]})
                  </div>
                )}
                {f.review.note && <div className="small">{f.review.note}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>{t("Draft work orders", "مسودات أوامر العمل")}</h2>
      {kept.length === 0 && <p>{t("No work orders.", "لا توجد أوامر عمل.")}</p>}
      {kept.map((o) => (
        <WorkOrderBlock key={o.work_order_id} order={o} numberOf={numberOf} />
      ))}

      <p className="rnote">
        {ar
          ? `النتائج مخرجات نموذج، وأوزان الأولوية مفترضة. أوامر العمل مسودات تحتاج فحصاً ميدانياً. ${CLOSING_AR}.`
          : "Findings are model output and the priority weights are assumed. Work orders are drafts that need a field check. The final decision is the specialist's."}
      </p>
    </section>
  );
}

function WorkOrderBlock({ order: o, numberOf }: { order: WorkOrderDraft; numberOf: Map<string, number> }) {
  const { t, ar } = useT();
  const sep = ar ? "، " : ", ";
  return (
    <div className="rorder">
      <h3>
        {o.finding_ids.map((id) => `D${numberOf.get(id) ?? "?"}`).join(sep)} · {o.location.zone_ids.map(shortZone).join(sep)} ·{" "}
        {(ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN)[o.escalation]} ·{" "}
        {o.status === "approved" ? t("approved", "معتمد") : t("draft, needs a field check", "مسودة، تحتاج فحصاً ميدانياً")}
      </h3>
      <ol>
        {(ar ? o.steps_ar : o.steps_en).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {o.materials_ar.length > 0 && (
        <p>
          {t("Materials:", "المواد:")} {(ar ? o.materials_ar : o.materials_en).join(sep)}
        </p>
      )}
      {o.tools_ar.length > 0 && (
        <p>
          {t("Tools:", "الأدوات:")} {(ar ? o.tools_ar : o.tools_en).join(sep)}
        </p>
      )}
      <p className="small" dir="auto">
        {t("Source:", "المصدر:")} {o.citation.source}
        {o.citation.section ? `, ${o.citation.section}` : ""} (
        {o.citation.status === "approved_library" ? t("approved library", "مكتبة معتمدة") : t("team proposal", "مقترح الفريق")})
      </p>
    </div>
  );
}

/** The agent chain's summary of the newest analysed photo in this inspection, in the current language (null for the
 * core's mock). English falls back to the Arabic text when the chain sent none. */
function latestSummary(inspection: Inspection, ar: boolean): string | null {
  const withSummary = inspection.captures.filter((c) => c.summary_ar || c.summary_en).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const c = withSummary[0];
  return c ? ((ar ? c.summary_ar : c.summary_en) ?? c.summary_ar ?? c.summary_en ?? null) : null;
}
