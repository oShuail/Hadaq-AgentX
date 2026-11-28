// The site manager's question «وين المناطق الأكثر خطورة؟» (T3, owner: Turki): At-Turaif ranked by risk from the core
// API (GET /api/v2/site/priority), urgent first, then the longest since the last survey. A click flies to the building.
import { CORE_URL } from "../config";
import type { SitePriority } from "../state/useSitePriority";
import { useT } from "../i18n";
import { ESCALATION_NAMES_AR, ESCALATION_NAMES_EN } from "../types/contracts";
import SurveyPlanner from "./SurveyPlanner";

const days = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 864e5)) : null);

export default function PriorityPanel({ priority, onFly }: { priority: SitePriority; onFly: (buildingId: string) => void }) {
  const { t, ar } = useT();
  const { rows, online, loaded } = priority;
  const esc = ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN;
  if (!loaded) return <p className="muted">{t("Loading the ranking…", "جاري تحميل الترتيب…")}</p>;
  if (!online) {
    return (
      <p className="muted">
        {t("The core API is not reachable at", "الخادم الأساسي غير متاح على")} <span dir="ltr">{CORE_URL}</span>.{" "}
        {t("Start it with", "شغّله بالأمر")} <code>make core</code> {t("(or set VITE_CORE_URL).", "(أو اضبط VITE_CORE_URL).")}
      </p>
    );
  }
  const surveyed = rows.filter((r) => r.last_survey_at).length;
  const urgent = rows.filter((r) => r.worst_escalation === "urgent").length;

  return (
    <div className="priority-panel">
      <p className="priority-sub">
        {t(`${surveyed} buildings surveyed this cycle · ${urgent} urgent`, `${surveyed} مبنى تم مسحه هذه الدورة · ${urgent} عاجل`)}
      </p>
      <ol className="priority-list">
        {rows.map((r, i) => {
          const d = days(r.last_survey_at);
          const counts = Object.entries(r.open_findings)
            .map(([e, n]) => `${n} ${esc[e as keyof typeof esc] ?? e}`)
            .join(" · ");
          return (
            <li key={r.building_id}>
              <button className="priority-row" onClick={() => onFly(r.building_id)} title={t(`Fly to ${r.name_en}`, `الانتقال إلى ${r.name_ar}`)}>
                <span className="priority-rank">{i + 1}</span>
                <span className="priority-main">
                  <span className="priority-head">
                    {r.worst_escalation ? (
                      <span className={`esc esc-${r.worst_escalation}`}>{esc[r.worst_escalation]}</span>
                    ) : (
                      <span className="esc esc-none">{t("none", "لا يوجد")}</span>
                    )}
                    <b>{ar ? r.name_ar : r.name_en}</b>
                    <span className="priority-en" lang={ar ? "en" : "ar"}>{ar ? r.name_en : r.name_ar}</span>
                  </span>
                  <span className="priority-why">
                    {r.top_reason_ar ??
                      (r.last_survey_at ? t("no open damage", "لا تلف مفتوح") : t("not surveyed yet", "لم يُمسح بعد"))}
                  </span>
                  <span className="priority-when">
                    {d === null
                      ? t("never surveyed", "لم يُمسح")
                      : d === 0
                        ? t("last survey today", "آخر مسح اليوم")
                        : t(`last survey ${d} days ago`, `آخر مسح قبل ${d} يوم`)}
                    {counts && <> · {counts}</>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="muted priority-note">
        {t(
          "Ranked by the core API: DGDA criteria with weights ASSUMED; the conservator's review decides.",
          "الترتيب من الخادم الأساسي: معايير الهيئة بأوزان مفترضة، والقرار لمراجعة المختص.",
        )}
      </p>
      <SurveyPlanner />
    </div>
  );
}
