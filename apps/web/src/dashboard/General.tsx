// The admin dashboard, overview tab (لوحة البيانات العامة, owner: Omar): what the agents found, what waits for whom,
// how fast the team decides, and every open finding with a link to its review page.
import { type CSSProperties, useMemo, useState } from "react";

import { useT } from "../i18n";
import { damageName, effectiveSeverity, effectiveType, numbered, REVIEW_NAMES_AR, REVIEW_NAMES_EN, shortZone } from "../inspection/model";
import { ESCALATION_NAMES_AR, ESCALATION_NAMES_EN, SEVERITY_NAMES_AR, SEVERITY_NAMES_EN } from "../types/contracts";
import type { ApprovalRequest, Escalation, Finding, Inspection } from "../types/contracts";
import { Card, Cell, Columns, Donut, ESC_COLOR, ESC_LEVELS, HBars, Kpi, Stack, WallHeat } from "./charts";
import type { DashData } from "./useDashboardData";

const COPPER = "#C38A5A";
const CHANGE: Record<string, [string, string]> = {
  new: ["New", "جديد"],
  grown: ["Growing", "متزايد"],
  unchanged: ["Unchanged", "دون تغيير"],
  repaired: ["Repaired", "مُرمَّم"],
};

export const escOf = (f: Finding): Escalation => f.priority?.escalation ?? "low";
const H = 3_600_000;

/** The newest inspection of each wall: what the site looks like now. */
export function latestPerWall(inspections: Inspection[]): Inspection[] {
  const seen = new Set<string>();
  return inspections.filter((i) => {
    const k = `${i.building_id}/${i.wall_id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Hours from the request (or the previous decision) to each role's decision. */
function responseHours(approvals: ApprovalRequest[], role: string): number[] {
  const out: number[] = [];
  for (const a of approvals) {
    let from = Date.parse(a.created_at);
    for (const d of a.decisions) {
      const at = Date.parse(d.at);
      if (d.role === role && Number.isFinite(at) && Number.isFinite(from)) out.push(Math.max(0, (at - from) / H));
      from = at;
    }
  }
  return out;
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

interface Props {
  data: DashData;
  building: string; // "all" or an id
  onOpen: (path: string) => void;
}

export default function General({ data, building, onOpen }: Props) {
  const { t, ar, num, date } = useT();
  const [levels, setLevels] = useState<Set<Escalation>>(new Set());
  const [zone, setZone] = useState<string | null>(null);

  const inspections = useMemo(
    () => data.inspections.filter((i) => building === "all" || i.building_id === building),
    [data.inspections, building],
  );
  const approvals = useMemo(
    () => data.approvals.filter((a) => building === "all" || a.building_id === building),
    [data.approvals, building],
  );
  const latest = useMemo(() => latestPerWall(inspections), [inspections]);
  // what is on the walls now: the newest inspection of each wall, without what the engineer rejected
  const current = useMemo(
    () => latest.flatMap((i) => numbered(i.findings).map((n) => ({ ...n, inspection: i }))).filter((x) => x.finding.review.status !== "rejected"),
    [latest],
  );
  const byLevel = (list: { finding: Finding }[]) => Object.fromEntries(ESC_LEVELS.map((l) => [l, list.filter((x) => escOf(x.finding) === l).length])) as Record<Escalation, number>;
  const counts = byLevel(current);
  const escName = (l: Escalation) => (ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN)[l];
  const levelParts = ESC_LEVELS.map((l) => ({ label: escName(l), value: counts[l], color: ESC_COLOR[l] }));

  const pendingReview = inspections.flatMap((i) => i.findings).filter((f) => f.review.status === "pending").length;
  const pending = approvals.filter((a) => a.status === "pending");
  const waitEng = pending.filter((a) => a.next_approver === "conservator").length;
  const waitMgr = pending.filter((a) => a.next_approver === "site_manager").length;
  const orders = latest.reduce((s, i) => s + i.work_orders.length, 0);
  const ordersWaiting = latest.filter((i) => i.status !== "approved").reduce((s, i) => s + i.work_orders.length, 0);
  const engH = responseHours(approvals, "conservator");
  const mgrH = responseHours(approvals, "site_manager");
  const allH = mean([...engH, ...mgrH]);

  // the wall map: the worst level per zone, the D numbers on it
  const wallInspection = latest.find((i) => i.building_id === "B01") ?? latest[0];
  const cells = useMemo(() => {
    const zones = new Map<string, { worst: Escalation; marks: string[]; names: string[] }>();
    for (const x of current) {
      if (x.inspection !== wallInspection) continue;
      const z = shortZone(x.finding.zone_id);
      const l = escOf(x.finding);
      const cur = zones.get(z) ?? { worst: l, marks: [], names: [] };
      if (ESC_LEVELS.indexOf(l) < ESC_LEVELS.indexOf(cur.worst)) cur.worst = l;
      cur.marks.push(`D${x.n}`);
      cur.names.push(damageName(effectiveType(x.finding), ar));
      zones.set(z, cur);
    }
    const out: Record<string, Cell> = {};
    for (const [z, v] of zones)
      out[z] = { color: ESC_COLOR[v.worst], mark: v.marks.join(" "), title: v.names.join("، "), strong: v.worst === "urgent" };
    return out;
  }, [current, wallInspection, ar]);

  // damage types now
  const types = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of current) m.set(effectiveType(x.finding), (m.get(effectiveType(x.finding)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [current]);

  // findings per inspection, oldest to newest
  const trend = useMemo(
    () =>
      [...inspections]
        .slice(0, 8)
        .reverse()
        .map((i) => {
          const live = i.findings.filter((f) => f.review.status !== "rejected");
          return {
            key: i.inspection_id,
            label: date(i.started_at, { day: "numeric", month: "short" }),
            parts: ESC_LEVELS.map((l) => ({ label: escName(l), value: live.filter((f) => escOf(f) === l).length, color: ESC_COLOR[l] })),
          };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inspections, ar],
  );

  // the agent and the two people who approve
  const auto = approvals.filter((a) => a.status === "auto_done").length;
  const team = [
    { key: "agent", name: t("The agents", "الوكلاء"), done: auto, waiting: 0, hours: 0 as number | null, color: "#6B9E78" },
    { key: "conservator", name: t("Conservation engineer", "مهندس الترميم"), done: engH.length, waiting: waitEng, hours: mean(engH), color: "#C9A24D" },
    { key: "site_manager", name: t("Site manager", "مدير الموقع"), done: mgrH.length, waiting: waitMgr, hours: mean(mgrH), color: COPPER },
  ];
  const teamMax = Math.max(1, ...team.map((m) => m.done + m.waiting));

  const rows = current
    .filter((x) => !levels.size || levels.has(escOf(x.finding)))
    .filter((x) => !zone || shortZone(x.finding.zone_id) === zone)
    .sort((a, b) => ESC_LEVELS.indexOf(escOf(a.finding)) - ESC_LEVELS.indexOf(escOf(b.finding)) || a.n - b.n);
  const toggle = (l: Escalation) =>
    setLevels((s) => {
      const n = new Set(s);
      if (n.has(l)) n.delete(l);
      else n.add(l);
      return n;
    });

  const sites = data.priority.filter((r) => building === "all" || r.building_id === building);
  const nextSurvey = [...data.surveys].filter((s) => s.due).sort((a, b) => a.due!.localeCompare(b.due!))[0];

  return (
    <div className="dz-grid">
      <div className="dz-kpis">
        <Kpi label={t("Damage findings now", "نتائج التلف الحالية")} value={num(current.length)}>
          <Stack parts={levelParts} />
        </Kpi>
        <Kpi label={t("Urgent", "عاجل")} value={num(counts.urgent)} tone={ESC_COLOR.urgent}>
          <span className="dz-kpi-sub">{t(`${counts.high} high`, `${counts.high} مرتفع`)}</span>
        </Kpi>
        <Kpi label={t("Waiting for the engineer's review", "بانتظار مراجعة المهندس")} value={num(pendingReview)} tone={pendingReview ? ESC_COLOR.high : undefined}>
          <span className="dz-kpi-sub">{t("findings", "نتيجة")}</span>
        </Kpi>
        <Kpi label={t("Approvals waiting", "موافقات معلّقة")} value={num(pending.length)}>
          <span className="dz-kpi-sub">
            {t(`engineer ${waitEng} · manager ${waitMgr}`, `المهندس ${waitEng} · المدير ${waitMgr}`)}
          </span>
        </Kpi>
        <Kpi label={t("Work order drafts", "مسودات أوامر العمل")} value={num(orders)}>
          <span className="dz-kpi-sub">
            {ordersWaiting ? t(`${ordersWaiting} waiting for approval`, `${ordersWaiting} بانتظار الاعتماد`) : t("all approved", "معتمدة كلها")}
          </span>
        </Kpi>
        {allH !== null && (
          <Kpi label={t("Average time to decide", "متوسط وقت القرار")} value={num(allH, 1)} unit={t("h", "س")}>
            <span className="dz-kpi-sub">{t(`${engH.length + mgrH.length} decision${engH.length + mgrH.length === 1 ? "" : "s"}`, `${engH.length + mgrH.length} قرار`)}</span>
          </Kpi>
        )}
      </div>

      {wallInspection && (
        <Card
          className="dz-span2"
          title={t("Damage map on the wall", "خريطة التلف على الجدار")}
          extra={
            <span className="dz-card-note">
              {wallInspection.building_id === "B01" ? t("Qasr Salwa · W01", "قصر سلوى · W01") : wallInspection.building_id}
              {" · "}
              {date(wallInspection.started_at, { day: "numeric", month: "short" })}
            </span>
          }
        >
          <WallHeat rows={4} cols={8} cells={cells} selected={zone} onCell={(z) => setZone((cur) => (cur === z ? null : z))} />
          <div className="dz-legend">
            {ESC_LEVELS.map((l) => (
              <span key={l}>
                <i style={{ background: ESC_COLOR[l] }} />
                {escName(l)}
              </span>
            ))}
            <button className="dz-link" onClick={() => onOpen(`/inspection/${wallInspection.inspection_id}`)}>
              {t("Open the review", "افتح المراجعة")}
            </button>
          </div>
        </Card>
      )}

      {current.length > 0 && (
        <Card title={t("By priority", "حسب الأولوية")}>
          <Donut parts={levelParts} center={num(current.length)} sub={t("findings", "نتيجة")} />
        </Card>
      )}

      {types.length > 0 && (
        <Card title={t("By damage type", "حسب نوع التلف")}>
          <HBars rows={types.map(([type, n]) => ({ key: type, label: damageName(type as Finding["damage_type"], ar), value: n, color: COPPER }))} />
        </Card>
      )}

      {trend.length > 0 && (
        <Card className="dz-span2" title={t("Findings per field inspection", "النتائج في كل فحص ميداني")}>
          <Columns groups={trend} />
        </Card>
      )}

      <Card title={t("The agents and the team", "أداء الوكلاء والفريق")}>
        <ul className="dz-team">
          {team.map((m) => (
            <li key={m.key}>
              <span className="dz-team-name">{m.name}</span>
              <span className="dz-team-time">
                {m.key === "agent" ? t("instant", "فوري") : m.hours !== null ? `${num(m.hours, 1)} ${t("h", "س")}` : ""}
              </span>
              <span className="dz-team-bar">
                <i style={{ flexGrow: m.done, background: m.color }} />
                <i className="wait" style={{ flexGrow: m.waiting }} />
                <i className="rest" style={{ flexGrow: teamMax - m.done - m.waiting }} />
              </span>
              <span className="dz-team-nums">
                <b>{m.done}</b> {t("done", "منجز")}
                {m.waiting > 0 && (
                  <>
                    {" · "}
                    <b className="wait">{m.waiting}</b> {t("waiting", "معلّق")}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {sites.length > 0 && (
        <Card title={t("Buildings by priority", "المباني حسب الأولوية")}>
          <ul className="dz-sites">
            {sites.map((r) => {
              const open = Object.values(r.open_findings).reduce((s, n) => s + (n ?? 0), 0);
              const days = r.last_survey_at ? Math.max(0, Math.floor((Date.now() - Date.parse(r.last_survey_at)) / (24 * H))) : null;
              return (
                <li key={r.building_id}>
                  <button onClick={() => onOpen(`/building/${r.building_id}`)}>
                    <span className="dz-site-name">{ar ? r.name_ar : r.name_en}</span>
                    {r.worst_escalation && <span className={`esc esc-${r.worst_escalation}`}>{escName(r.worst_escalation)}</span>}
                    <span className="dz-site-meta">
                      {open > 0 && t(`${open} open`, `${open} مفتوحة`)}
                      {open > 0 && days !== null && " · "}
                      {days !== null && (days === 0 ? t("surveyed today", "مُسح اليوم") : t(`surveyed ${days} d ago`, `آخر مسح قبل ${days} يوم`))}
                      {open === 0 && days === null && t("not surveyed yet", "لم يُمسح بعد")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {nextSurvey && (
            <p className="dz-card-foot">
              {t("Next survey", "المسح القادم")}: <b>{nextSurvey.title}</b> · {date(nextSurvey.due, { weekday: "short", day: "numeric", month: "short" })}
            </p>
          )}
        </Card>
      )}

      <Card
        className="dz-span4"
        title={t("Every finding", "كل النتائج")}
        extra={
          <div className="dz-chips">
            {ESC_LEVELS.map((l) => (
              <button key={l} className={levels.has(l) ? "on" : ""} style={{ "--c": ESC_COLOR[l] } as CSSProperties} onClick={() => toggle(l)}>
                <i />
                {escName(l)} <small>{counts[l]}</small>
              </button>
            ))}
            {zone && (
              <button className="on" onClick={() => setZone(null)}>
                {zone} ✕
              </button>
            )}
          </div>
        }
      >
        <div className="dz-table-wrap">
          <table className="dz-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{t("Zone", "المنطقة")}</th>
                <th>{t("Damage", "التلف")}</th>
                <th>{t("Severity", "الشدة")}</th>
                <th>{t("Priority", "الأولوية")}</th>
                <th>{t("Confidence", "الثقة")}</th>
                <th>{t("Change", "التغير")}</th>
                <th>{t("Review", "المراجعة")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ n, finding: f, inspection }) => {
                const l = escOf(f);
                const change = f.change ? CHANGE[f.change] : null;
                return (
                  <tr key={f.finding_id}>
                    <td className="n">D{n}</td>
                    <td className="mono">{shortZone(f.zone_id)}</td>
                    <td>{damageName(effectiveType(f), ar)}</td>
                    <td>{(ar ? SEVERITY_NAMES_AR : SEVERITY_NAMES_EN)[effectiveSeverity(f)]}</td>
                    <td>
                      <span className={`esc esc-${l}`}>{escName(l)}</span>
                    </td>
                    <td>
                      <span className="dz-conf">
                        <i style={{ width: `${Math.round(f.confidence * 100)}%` }} />
                      </span>
                      <small>{Math.round(f.confidence * 100)}%</small>
                    </td>
                    <td>{change && <span className={`dz-change ${f.change}`}>{t(...change)}</span>}</td>
                    <td>
                      <span className={`dz-review ${f.review.status}`}>{(ar ? REVIEW_NAMES_AR : REVIEW_NAMES_EN)[f.review.status]}</span>
                    </td>
                    <td>
                      {inspection && (
                        <button className="dz-open" onClick={() => onOpen(`/inspection/${inspection.inspection_id}`)}>
                          {f.review.status === "pending" ? t("Review", "راجِع") : t("Open", "افتح")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
