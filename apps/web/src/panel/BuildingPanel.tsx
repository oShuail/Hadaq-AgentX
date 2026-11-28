// Side panel for the selected building or wall zone (shell: Turki; sensors: Saleh; camera: Abdurhmn; risk: Basma; chat: Omar).
import { useState } from "react";

import AgentChat from "../chat/AgentChat";
import { useT } from "../i18n";
import type { Selection } from "../map/SiteMap";
import { RISK_NAMES } from "../names";
import type { LiveState } from "../state/useLive";
import { RISK_COLORS, peakMoisture } from "../twin/colors";
import { FOCUS_TWIN, twinById, twinTitle } from "../twins";
import type { RiskLevel, SensorSpec } from "../types/contracts";
import registry from "../../../../contracts/building_b01.json";
import CameraFeed from "./CameraFeed";
import EventFeed from "./EventFeed";
import SensorList from "./SensorList";

interface Props {
  selection: Selection | null;
  live: LiveState;
  onFlyToFocus: () => void;
  onOpenPage: (twinId: string) => void;
}

const LEVEL_ORDER: RiskLevel[] = ["low", "medium", "high", "very_high"];

function Badge({ level }: { level: RiskLevel | null }) {
  const { t, ar } = useT();
  if (!level) return <span className="badge muted">{t("No risk yet", "لا تقييم خطورة بعد")}</span>;
  return (
    <span className="badge" style={{ borderColor: RISK_COLORS[level], color: RISK_COLORS[level] }}>
      {t("Risk:", "الخطورة:")} {ar ? RISK_NAMES[level].ar : RISK_NAMES[level].en}
    </span>
  );
}

export default function BuildingPanel({ selection, live, onFlyToFocus, onOpenPage }: Props) {
  const { t, ar } = useT();
  const [tab, setTab] = useState<"live" | "agent">("live");
  const title = (tw: typeof FOCUS_TWIN) => (ar && tw.ar ? tw.ar : twinTitle(tw));

  if (!selection) {
    return (
      <aside className="panel">
        <h2>{t("No building selected", "لم يتم اختيار مبنى")}</h2>
        <p className="muted">
          {t(
            `Click a building on the map. ${twinTitle(FOCUS_TWIN)} has a live twin: sensors, camera and the agent.`,
            `اضغط على مبنى في الخريطة. ${title(FOCUS_TWIN)} له توأم مباشر: حساسات وكاميرا ووكيل.`,
          )}
        </p>
        <EventFeed events={live.events} />
      </aside>
    );
  }

  if (selection.kind === "building" && !selection.isFocus) {
    const twin = twinById(selection.twinId);
    if (twin)
      return (
        <aside className="panel">
          <h2>{title(twin)}</h2>
          <p className="muted">{t(twin.note, twin.noteAr ?? twin.note)}</p>
          <button className="primary" onClick={() => onOpenPage(twin.id)}>{t("Open building page", "فتح صفحة المبنى")}</button>
        </aside>
      );
    return (
      <aside className="panel">
        <h2>{selection.name}</h2>
        <p className="muted">{t("No twin yet.", "لا يوجد توأم بعد.")}{selection.osmId !== null ? ` OSM id ${selection.osmId}.` : ""}</p>
        <p className="muted small">
          {t(
            "Scaling to more buildings = scan it, register it, attach sensors. Same pipeline.",
            "التوسع لمبانٍ أكثر: مسح المبنى ثم تسجيله ثم تركيب الحساسات. نفس المسار.",
          )}
        </p>
      </aside>
    );
  }

  const worst = live.risk.reduce<RiskLevel | null>(
    (acc, r) => (acc === null || LEVEL_ORDER.indexOf(r.level) > LEVEL_ORDER.indexOf(acc) ? r.level : acc),
    null,
  );
  // With the API off ("Offline") the sensor list still comes from the registry file, each "no data".
  const sensors = live.building?.sensors ?? (registry.sensors as SensorSpec[]);
  const zoneId = selection.kind === "zone" ? selection.zoneId : null;
  const zoneRisk = zoneId ? live.risk.find((r) => r.zone_id === zoneId) : undefined;
  const zoneMoisture = zoneId && live.simulation ? peakMoisture(live.simulation, zoneId) : undefined;

  return (
    <aside className="panel">
      <div className="panel-head">
        <h2>{zoneId ?? title(FOCUS_TWIN)}</h2>
        <Badge level={zoneId ? zoneRisk?.level ?? null : worst} />
      </div>
      {zoneId && (
        <div className="zone-facts">
          <div>
            {t("Peak simulated moisture:", "أعلى رطوبة في المحاكاة:")}{" "}
            {zoneMoisture !== undefined ? zoneMoisture.toFixed(2) : t("run a simulation", "شغّل محاكاة")}
          </div>
          {zoneRisk && (
            <div>
              ABC: A {zoneRisk.A} + B {zoneRisk.B} + C {zoneRisk.C} = {zoneRisk.magnitude} <span className="evidence">{zoneRisk.risk_id}</span>
            </div>
          )}
        </div>
      )}

      <div className="tabs">
        <button className={tab === "live" ? "active" : ""} onClick={() => setTab("live")}>{t("Live", "مباشر")}</button>
        <button className={tab === "agent" ? "active" : ""} onClick={() => setTab("agent")}>{t("Ask the agent", "اسأل الوكيل")}</button>
      </div>

      {tab === "live" ? (
        <>
          <h3>{t("Live sensors", "الحساسات المباشرة")}</h3>
          <SensorList sensors={sensors.filter((s) => !zoneId || s.zone_id === zoneId)} live={live} />
          <CameraFeed photo={live.photo} detections={live.detections} />
          <EventFeed events={live.events} />
          <button className="primary" onClick={() => onOpenPage(FOCUS_TWIN.id)}>{t("Open building page", "فتح صفحة المبنى")}</button>
          <button onClick={onFlyToFocus}>{t("Show the wall zones on the map", "إظهار مناطق الجدار على الخريطة")}</button>
        </>
      ) : (
        <AgentChat buildingId={live.building?.building.id ?? "B01"} />
      )}
    </aside>
  );
}
