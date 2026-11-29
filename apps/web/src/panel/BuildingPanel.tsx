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
import ZoneCard from "./ZoneCard";

interface Props {
  selection: Selection | null;
  live: LiveState;
  onFlyToFocus: () => void;
  onOpenPage: (twinId: string) => void;
}

const LEVEL_ORDER: RiskLevel[] = ["low", "medium", "high", "very_high"];

function Badge({ level }: { level: RiskLevel | null }) {
  const { t, ar } = useT();
  if (!level) return null;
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
          <p className="muted">{t("A real 3D scan.", "مسح ثلاثي الأبعاد حقيقي.")}</p>
          <button className="primary" onClick={() => onOpenPage(twin.id)}>{t("Open building page", "فتح صفحة المبنى")}</button>
        </aside>
      );
    return (
      <aside className="panel">
        <h2>{selection.name}</h2>
        <p className="muted">{t("Not monitored yet.", "غير مراقب بعد.")}</p>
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
        <h2>{title(FOCUS_TWIN)}</h2>
        {!zoneId && <Badge level={worst} />}
      </div>
      {zoneId && (
        <ZoneCard
          zoneId={zoneId}
          risk={zoneRisk?.level ?? null}
          moisture={zoneMoisture}
          sensors={sensors.filter((s) => s.zone_id === zoneId)}
          damage={(live.damageReport?.report.items ?? [])
            .filter((d) => d.zone_id === zoneId)
            .map((d) => ({ name_ar: d.name_ar, name_en: d.name_en, active: d.active, step_ar: d.step_ar, step_en: d.step_en }))}
        />
      )}

      <div className="tabs">
        <button className={tab === "live" ? "active" : ""} onClick={() => setTab("live")}>{t("Live", "مباشر")}</button>
        <button className={tab === "agent" ? "active" : ""} onClick={() => setTab("agent")}>{t("Ask the agent", "اسأل الوكيل")}</button>
      </div>

      {tab === "live" ? (
        <>
          {sensors.some((s) => (!zoneId || s.zone_id === zoneId) && live.readings[s.id]) && (
            <>
              <h3>{t("Live sensors", "الحساسات المباشرة")}</h3>
              <SensorList sensors={sensors.filter((s) => !zoneId || s.zone_id === zoneId)} live={live} />
            </>
          )}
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
