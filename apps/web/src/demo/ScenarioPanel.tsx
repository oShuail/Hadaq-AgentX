// Scenario panel (owner: Saleh). Buttons publish the same events a real trigger would.
// Open on a phone during the demo: http://<laptop-ip>:5173/?panel=1
import { friendlyError } from "../api/errors";
import { useState } from "react";

import { api } from "../api/client";
import { useT } from "../i18n";

const ACTIONS: { type: string; label: string; ar: string; payload?: Record<string, unknown> }[] = [
  { type: "storm_started", label: "Start storm", ar: "بدء عاصفة", payload: { peak_rain_mm_h: 12, wind_ms: 8, wind_dir_deg: 270 } },
  { type: "storm_ended", label: "Stop storm", ar: "إيقاف العاصفة" },
  { type: "new_crack", label: "New crack", ar: "شق جديد" },
  { type: "sensor_fault", label: "Sensor fault", ar: "عطل حساس", payload: { sensor_id: "B01-S04", mode: "spike", duration_s: 45 } },
  // A stuck sensor still says "ok": the API spots the flat line and marks it suspect (agents then ignore it).
  { type: "sensor_fault", label: "Stuck sensor", ar: "حساس عالق", payload: { sensor_id: "B01-S05", mode: "stuck", duration_s: 60 } },
  { type: "demo_reset", label: "Reset demo", ar: "إعادة ضبط العرض" },
];

export default function ScenarioPanel({ buildingId, compact = false }: { buildingId: string; compact?: boolean }) {
  const { t } = useT();
  const [status, setStatus] = useState("");

  const fire = async (type: string, payload?: Record<string, unknown>) => {
    try {
      await api.postEvent({ type, building_id: buildingId, payload: payload ?? {} });
      setStatus(t(`${type} sent`, `أُرسل ${type}`));
    } catch (err) {
      setStatus(friendlyError(err));
    }
  };

  const simulate = async () => {
    try {
      const { run_id } = await api.runSimulation(buildingId);
      setStatus(t(`Simulation ${run_id} running`, `المحاكاة ${run_id} قيد التشغيل`));
    } catch (err) {
      setStatus(friendlyError(err));
    }
  };

  return (
    <div className={compact ? "scenario compact" : "scenario"}>
      {!compact && <h2>{t("Hadaq demo controls", "أدوات التحكم في عرض حدق")}</h2>}
      {ACTIONS.map((a) => (
        <button key={a.label} className={a.type === "storm_started" ? "warn" : ""} onClick={() => fire(a.type, a.payload)}>
          {t(a.label, a.ar)}
        </button>
      ))}
      <button onClick={simulate}>{t("Run simulation", "تشغيل المحاكاة")}</button>
      {!compact && <p className="muted small">{status}</p>}
    </div>
  );
}
