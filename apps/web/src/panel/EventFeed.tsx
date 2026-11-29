import { useState } from "react";

import AnswerText from "../chat/AnswerText";
import { useT } from "../i18n";
import { DAMAGE_FAMILIES, damageReportOf, familyOf } from "../twin/damage";
import type { HadaqEvent } from "../types/contracts";

const LABELS: Record<string, [string, string]> = {
  storm_started: ["Storm started", "بدأت العاصفة"],
  storm_ended: ["Storm ended", "انتهت العاصفة"],
  new_crack: ["New crack (scenario)", "شق جديد (سيناريو)"],
  sensor_fault: ["Sensor fault (scenario)", "عطل حساس (سيناريو)"],
  demo_reset: ["Demo reset", "إعادة ضبط العرض"],
  moisture_anomaly: ["Moisture anomaly", "رطوبة غير طبيعية"],
  new_photo: ["New photo", "صورة جديدة"],
  detection_ready: ["Vision finished", "انتهى تحليل الصورة"],
  simulation_done: ["Simulation finished", "انتهت المحاكاة"],
  recommendation_ready: ["Recommendation, waiting for expert approval", "توصية بانتظار اعتماد المختص"],
  agent_note: ["Agent investigated", "الوكيل حقق في الحالة"],
};

// "Vision finished" with nothing new or grown is noise: the camera sends a frame every few seconds.
function worthShowing(e: HadaqEvent): boolean {
  if (e.type === "new_photo") return false;
  return !(e.type === "detection_ready" && Array.isArray(e.payload.changed) && e.payload.changed.length === 0);
}

// One line per event (time, what happened, a dot by kind); the agent's notes and the damage report items open on a
// click, so the feed stays short. Four events by default, "Show all" for up to twelve.
export default function EventFeed({ events }: { events: HadaqEvent[] }) {
  const { t, ar, date } = useT();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const worth = events.filter(worthShowing);
  const shown = worth.slice(0, all ? 12 : 4);
  return (
    <div className="events">
      <h3>{t("Activity", "النشاط")}</h3>
      {shown.length === 0 && <p className="muted small">{t("Nothing yet.", "لا شيء بعد.")}</p>}
      <ul className="tl">
        {shown.map((e) => {
          const damage = damageReportOf(e);
          const report = damage?.report;
          const note = e.type === "agent_note" && typeof e.payload.answer === "string" ? e.payload.answer : null;
          const action =
            e.type === "recommendation_ready" && !report && typeof e.payload.action === "string"
              ? ar && typeof e.payload.action_ar === "string" ? e.payload.action_ar : e.payload.action
              : null;
          const hasMore = !!(note || action || report);
          const isOpen = open === e.event_id;
          const label = report
            ? t(`Damage report: ${report.items.length} findings, waiting for the expert`, `تقرير تلف: ${report.items.length} نتائج بانتظار المختص`)
            : LABELS[e.type] ? t(...LABELS[e.type]) : e.type;
          return (
            <li key={e.event_id} className={`${e.type}${report ? " damage_report" : ""}`}>
              <button className="tl-row" disabled={!hasMore} aria-expanded={hasMore ? isOpen : undefined} onClick={() => setOpen(isOpen ? null : e.event_id)}>
                <i className="tl-dot" />
                <span className="tl-label">{label}</span>
                <span className="time">{date(e.ts, { timeStyle: "short" })}</span>
                {hasMore && (
                  <svg className="tl-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d={isOpen ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
                  </svg>
                )}
              </button>
              {isOpen && note && <div className="note"><AnswerText text={note} /></div>}
              {isOpen && action && <div className="note">{action}</div>}
              {isOpen && report && (
                <div className="report">
                  <ul>
                    {report.items.map((item, i) => (
                      <li key={i}>
                        <span className="num" style={{ ["--c" as string]: DAMAGE_FAMILIES[familyOf(item.damage_type)].color }}>{i + 1}</span>{" "}
                        <strong>{item.zone_id.split("-").pop()}</strong> {ar ? item.name_ar : item.name_en}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {worth.length > 4 && (
        <button className="linkish tl-all" onClick={() => setAll((a) => !a)}>
          {all ? t("Show less", "عرض أقل") : t(`Show all (${Math.min(worth.length, 12)})`, `عرض الكل (${Math.min(worth.length, 12)})`)}
        </button>
      )}
    </div>
  );
}
