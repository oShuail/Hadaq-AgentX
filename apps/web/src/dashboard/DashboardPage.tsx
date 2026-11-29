// The admin dashboard page (/dashboard, owner: Omar): two tabs like a control room, the overview (العامة) and the
// predictive one (التنبؤية), with a building filter. Opened from the button next to the bell on the map.
import { useState } from "react";

import Brand from "../Brand";
import { LangSwitch, useT } from "../i18n";
import General from "./General";
import Predictive from "./Predictive";
import { useDashboardData } from "./useDashboardData";
import "./dashboard.css";

type View = "general" | "predictive";

export default function DashboardPage({ onBack, onOpen }: { onBack: () => void; onOpen: (path: string) => void }) {
  const { t, ar, date } = useT();
  const data = useDashboardData();
  const [view, setView] = useState<View>("general");
  const [building, setBuilding] = useState("all");

  return (
    <div className="dz">
      <header className="topbar dz-top">
        <button className="back" onClick={onBack} aria-label={t("Back to the map", "العودة إلى الخريطة")}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t("Map", "الخريطة")}
        </button>
        <Brand title={t("Dashboard", "لوحة البيانات")} />
        <div className="dz-tabs" role="tablist">
          <button role="tab" aria-selected={view === "general"} className={view === "general" ? "on" : ""} onClick={() => setView("general")}>
            {t("Overview", "العامة")}
          </button>
          <button role="tab" aria-selected={view === "predictive"} className={view === "predictive" ? "on" : ""} onClick={() => setView("predictive")}>
            {t("Predictive", "التنبؤية")}
          </button>
        </div>
        <div className="top-right dz-filters">
          {view === "general" && data.priority.length > 1 && (
            <label>
              <span>{t("Building", "المبنى")}</span>
              <select value={building} onChange={(e) => setBuilding(e.target.value)}>
                <option value="all">{t("All buildings", "كل المباني")}</option>
                {data.priority.map((r) => (
                  <option key={r.building_id} value={r.building_id}>
                    {ar ? r.name_ar : r.name_en}
                  </option>
                ))}
              </select>
            </label>
          )}
          {data.updatedAt && (
            <button className="dz-refresh" onClick={data.reload} title={t("Refresh", "تحديث")}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
              </svg>
              {date(data.updatedAt, { hour: "numeric", minute: "2-digit" })}
            </button>
          )}
          <LangSwitch />
        </div>
      </header>

      <main className="dz-main">
        {!data.loaded ? (
          <div className="dz-loading">
            <span className="spinner" />
            {t("Loading…", "جاري التحميل…")}
          </div>
        ) : view === "general" ? (
          <General data={data} building={building} onOpen={onOpen} />
        ) : (
          <Predictive data={data} onOpen={onOpen} />
        )}
      </main>
    </div>
  );
}

/** The button on the map that opens the dashboard (next to the bell). */
export function DashboardButton({ onClick }: { onClick: () => void }) {
  const { t } = useT();
  return (
    <button className="dz-btn" onClick={onClick} title={t("Dashboard", "لوحة البيانات")}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
      {t("Dashboard", "لوحة البيانات")}
    </button>
  );
}
