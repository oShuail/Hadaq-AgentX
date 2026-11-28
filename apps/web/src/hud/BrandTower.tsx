import { useT } from "../i18n";
import VersionTag from "./VersionTag";

// Top-left tower (owner: Omar): the Hadaq mark, the title and the four tabs.
export type Tab = "explore" | "twin" | "agent" | "activity" | "priority" | "simulation" | "approvals";

export const TABS: { id: Tab; label: string; ar: string }[] = [
  { id: "explore", label: "Explore", ar: "استكشاف" },
  { id: "twin", label: "Building twin", ar: "التوأم" },
  { id: "agent", label: "Agent", ar: "الوكيل" },
  { id: "activity", label: "Activity", ar: "النشاط" },
  // the site manager's ranking (T3, Turki): GET /api/v2/site/priority from the core API
  { id: "priority", label: "Priority", ar: "الأولويات" },
  // disaster scenarios on the wall: which zones need attention first (SimulationPanel)
  { id: "simulation", label: "Simulation", ar: "المحاكاة" },
  // human in the loop: what waits for the conservation engineer or the site manager (ApprovalsPanel)
  { id: "approvals", label: "Approvals", ar: "الموافقات" },
];

export default function BrandTower({ tab, onTab, badges = {} }: { tab: Tab; onTab: (t: Tab) => void; badges?: Partial<Record<Tab, number>> }) {
  const { t } = useT();
  return (
    <div className="tower tower-tl">
      <Crenels />
      <div className="tower-body">
        <div className="hud-brand">
          <span className="ar" lang="ar">حَدَق</span>
          <div>
            <strong>
              HADAQ <VersionTag />
            </strong>
            <span>{t("At-Turaif digital twin", "التوأم الرقمي لحي الطريف")}</span>
          </div>
        </div>
        <div className="hud-tabs" role="tablist" aria-label={t("Panels", "اللوحات")}>
          {TABS.map((tb) => (
            <button key={tb.id} role="tab" aria-selected={tab === tb.id} className={tab === tb.id ? "on" : ""} onClick={() => onTab(tb.id)}>
              {t(tb.label, tb.ar)}
              {!!badges[tb.id] && <span className="tab-badge">{badges[tb.id]}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The Najdi parapet (shurfat) along the top of a tower. */
export function Crenels() {
  return (
    <svg className="crenels" viewBox="0 0 288 12" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="hud-cren" width="18" height="12" patternUnits="userSpaceOnUse">
          <path d="M0 12 L0 6 L4 6 L9 0 L14 6 L18 6 L18 12 Z" />
        </pattern>
      </defs>
      <rect width="288" height="12" fill="url(#hud-cren)" />
    </svg>
  );
}
