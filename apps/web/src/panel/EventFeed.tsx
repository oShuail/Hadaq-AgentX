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

export default function EventFeed({ events }: { events: HadaqEvent[] }) {
  const { t, ar, date } = useT();
  const shown = events.filter(worthShowing).slice(0, 6);
  return (
    <div className="events">
      <h3>{t("Activity", "النشاط")}</h3>
      {shown.length === 0 && <p className="muted small">{t("Nothing yet.", "لا شيء بعد.")}</p>}
      <ul>
        {shown.map((e) => {
          const damage = damageReportOf(e);
          const report = damage?.report;
          return (
            <li key={e.event_id} className={e.type}>
              <span className="time">{date(e.ts, { timeStyle: "medium" })}</span>{" "}
              {report ? t("Damage report, waiting for expert approval", "تقرير تلف بانتظار اعتماد المختص") : LABELS[e.type] ? t(...LABELS[e.type]) : e.type}
              {e.type === "agent_note" && typeof e.payload.answer === "string" && <div className="note"><AnswerText text={e.payload.answer} /></div>}
              {e.type === "recommendation_ready" && !report && typeof e.payload.action === "string" && <div className="note">{ar && typeof e.payload.action_ar === "string" ? e.payload.action_ar : e.payload.action}</div>}
              {report && (
                <div className="report">
                  <ul>
                    {report.items.map((item, i) => (
                      <li key={i}>
                        <span className="num" style={{ ["--c" as string]: DAMAGE_FAMILIES[familyOf(item.damage_type)].color }}>{i + 1}</span>{" "}
                        <strong>{item.zone_id.split("-").pop()}</strong> {ar ? item.name_ar : item.name_en}
                        {item.severity ? ` (${item.severity}${item.active ? t(", growing", "، يتزايد") : ""})` : ""}: {ar ? item.step_ar : item.step_en}
                      </li>
                    ))}
                  </ul>
                  {report.first_steps_en.length > 0 && (
                    <div className="first">
                      {t("Before any repair:", "قبل أي ترميم:")} {(ar ? report.first_steps_ar : report.first_steps_en).join(ar ? "؛ " : "; ")}.
                    </div>
                  )}
                  <details>
                    <summary>{t("Materials and tools", "المواد والأدوات")}</summary>
                    <div>{t("Materials:", "المواد:")} {(ar ? report.materials_ar : report.materials_en).join(ar ? "، " : ", ")}</div>
                    <div>{t("Tools:", "الأدوات:")} {(ar ? report.tools_ar : report.tools_en).join(ar ? "، " : ", ")}</div>
                  </details>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
