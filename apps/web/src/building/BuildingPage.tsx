// A building's own twin page (owner: Omar), opened from the map at /building/<id>: the building in 3D,
// the condition of every wall zone, live sensors, cameras, activity and the agent. Buildings without a
// registry in contracts/ yet (twins.ts `registered: false`) show the same layout with placeholders.
import { useState } from "react";

import Brand from "../Brand";
import AgentChat from "../chat/AgentChat";
import CameraFeed, { type PhotoPrivacy } from "../panel/CameraFeed";
import EventFeed from "../panel/EventFeed";
import { LangSwitch, useT } from "../i18n";
import { RISK_NAMES, WALL_NAMES_AR, sensorLabel } from "../names";
import SensorList from "../panel/SensorList";
import type { LiveState } from "../state/useLive";
import { ATTENTION_COLORS, type AttentionItem } from "../twin/WallZones";
import { RISK_COLORS, type WallLayer, moistureColor, peakMoisture } from "../twin/colors";
import { DAMAGE_FAMILIES, FAMILY_ORDER, familyOf } from "../twin/damage";
import { type TwinDef, twinName, twinTitle } from "../twins";
import type { RiskLevel, SensorSpec, WallSpec } from "../types/contracts";
import DamageMap from "./DamageMap";
import InspectionLinks from "../inspection/InspectionLinks";
import ModelViewer from "./ModelViewer";

interface Props {
  twin: TwinDef;
  live: LiveState;
  fallbackSensors: SensorSpec[];
  walls: WallSpec[];
  zoneColors: Record<string, string>;
  attention: AttentionItem[];
  layer: WallLayer;
  setLayer: (l: WallLayer) => void;
  cameraWallBox: number[] | null;
  onBack: () => void;
  onOpenInspection: (inspectionId: string) => void;
}

const LEVELS: RiskLevel[] = ["low", "medium", "high", "very_high"];

export default function BuildingPage({ twin, live, fallbackSensors, walls, zoneColors, attention, layer, setLayer, cameraWallBox, onBack, onOpenInspection }: Props) {
  const { t, ar } = useT();
  const riskName = (l: RiskLevel) => (ar ? RISK_NAMES[l].ar : RISK_NAMES[l].en);
  const [zone, setZone] = useState<string | null>(null);
  const reg = twin.registered;
  const sensors = reg ? live.building?.sensors ?? fallbackSensors : [];
  const worst = reg
    ? live.risk.reduce<RiskLevel | null>((acc, r) => (acc === null || LEVELS.indexOf(r.level) > LEVELS.indexOf(acc) ? r.level : acc), null)
    : null;
  const zoneRisk = zone ? live.risk.find((r) => r.zone_id === zone) : undefined;
  const zoneMoisture = zone && live.simulation ? peakMoisture(live.simulation, zone) : undefined;
  const zoneSensors = zone ? sensors.filter((s) => s.zone_id === zone) : [];
  const flagged = new Map(attention.map((a) => [a.zoneId, a]));
  const damageItems = reg ? live.damageReport?.report.items ?? [] : [];
  const zoneDamage = zone ? damageItems.filter((d) => d.zone_id === zone) : [];
  const damageFamilies = FAMILY_ORDER.filter((f) => damageItems.some((d) => familyOf(d.damage_type) === f));
  const photoPrivacy = (photoId: string | undefined): PhotoPrivacy | null =>
    (live.events.find((e) => e.type === "new_photo" && e.payload.photo_id === photoId)?.payload.privacy as PhotoPrivacy | undefined) ?? null;

  return (
    <div className="bpage">
      <header className="topbar">
        <button className="back" onClick={onBack} aria-label={t("Back to the map", "العودة إلى الخريطة")}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t("Map", "الخريطة")}
        </button>
        <Brand title={ar ? twinName(twin, true) : twinTitle(twin)} />
        <div className="top-right">
          {reg && (
            <span className={`conn ${live.connected ? "up" : ""}`}>
              <i />
              {live.connected ? t("Live", "مباشر") : t("Offline", "غير متصل")}
            </span>
          )}
          <span className="badge sim">{t("Simulated data", "بيانات محاكاة")}</span>
          <LangSwitch />
        </div>
      </header>

      <main className="bpage-main">
        <section className="bpage-view">
          {twin.view.kind === "model" ? (
            <ModelViewer
              url={twin.view.url}
              wall={walls[0] ?? null}
              buildingId={twin.id}
              zoneColors={zoneColors}
              attention={attention}
              selectedZone={zone}
              onSelectZone={setZone}
            />
          ) : (
            <div className="scan-frame">
              <iframe
                title={twin.view.scan.title}
                src={`https://sketchfab.com/models/${twin.view.scan.uid}/embed?autostart=1&preload=1&ui_theme=dark&ui_hint=0`}
                allow="autoplay; fullscreen; xr-spatial-tracking"
                allowFullScreen
              />
              <p className="scan-credit">
                <a href={twin.view.scan.modelUrl} target="_blank" rel="nofollow noreferrer">{twin.view.scan.title}</a> {t("by", "من")}{" "}
                <a href={twin.view.scan.authorUrl} target="_blank" rel="nofollow noreferrer">{twin.view.scan.author}</a> {t("on", "على")}{" "}
                <a href="https://sketchfab.com" target="_blank" rel="nofollow noreferrer">Sketchfab</a>
              </p>
            </div>
          )}
          <p className="bpage-note">{t(twin.note, twin.noteAr ?? twin.note)}</p>
        </section>

        <aside className="bpage-side">
          <div className="panel-head">
            <h2>{ar ? twinName(twin, true) : twinTitle(twin)}</h2>
            {worst ? (
              <span className="badge" style={{ borderColor: RISK_COLORS[worst], color: RISK_COLORS[worst] }}>
                {t("Risk:", "الخطورة:")} {riskName(worst)}
              </span>
            ) : (
              <span className="badge muted">{reg ? t("No risk yet", "لا تقييم خطورة بعد") : t("Not monitored yet", "غير مراقب بعد")}</span>
            )}
          </div>

          {/* Wall condition */}
          <section className="bsec">
            <div className="bsec-head">
              <h3>{t("Wall condition", "حالة الجدار")}</h3>
              {reg && (
                <div className="seg">
                  <button className={layer === "damage" ? "on" : ""} onClick={() => setLayer("damage")}>{t("Damage", "التلف")}</button>
                  <button className={layer === "moisture" ? "on" : ""} onClick={() => setLayer("moisture")}>{t("Moisture", "الرطوبة")}</button>
                  <button className={layer === "risk" ? "on" : ""} onClick={() => setLayer("risk")}>{t("Risk", "الخطورة")}</button>
                </div>
              )}
            </div>
            {reg && walls.length ? (
              walls.map((w) => (
                <div key={w.id} className="facade">
                  <div className="facade-title">
                    <strong>{w.id}</strong>{" "}
                    <span className="muted small">
                      {ar
                        ? `${WALL_NAMES_AR[w.id] ?? w.name} · باتجاه ${Math.round(w.azimuth_deg)}° · ارتفاع ${w.height_m} م`
                        : `${w.name} · faces ${Math.round(w.azimuth_deg)}° · ${w.height_m} m high`}
                    </span>
                  </div>
                  <div className="facade-grid" dir="ltr" style={{ gridTemplateColumns: `repeat(${w.cols}, 1fr)` }}>
                    {Array.from({ length: w.rows }, (_, i) => w.rows - i).map((r) =>
                      Array.from({ length: w.cols }, (_, c) => c + 1).map((c) => {
                        const id = `${twin.id}-${w.id}-R${r}C${c}`;
                        const flag = flagged.get(id);
                        return (
                          <button
                            key={id}
                            className={`cell ${zone === id ? "sel" : ""}`}
                            style={{
                              background: zoneColors[id] ?? "rgba(217, 195, 160, 0.25)",
                              outline: flag ? `2px solid ${ATTENTION_COLORS[flag.level]}` : undefined,
                            }}
                            title={`${id}${flag ? ` · ${flag.reasons.join(", ")}` : ""}`}
                            onClick={() => setZone(id)}
                          >
                            R{r}C{c}
                          </button>
                        );
                      }),
                    )}
                  </div>
                  <p className="muted small">
                    {t(
                      "Row 1 is the wall base. Columns run left to right facing the facade. Click a zone, here or on the model.",
                      "الصف 1 هو قاعدة الجدار. الأعمدة من اليسار إلى اليمين لمن يقابل الواجهة. اضغط على منطقة هنا أو على النموذج.",
                    )}
                  </p>
                </div>
              ))
            ) : (
              <p className="placeholder">
                {t(
                  "Wall zones are not mapped for this building yet. They come with its registry entry in contracts/ and its first sensors.",
                  "مناطق الجدار غير محددة لهذا المبنى بعد. تأتي مع تسجيله في contracts/ وأول حساساته.",
                )}
              </p>
            )}
            {reg && (
              <div className="legend small">
                {layer === "damage" ? (
                  damageFamilies.length ? (
                    damageFamilies.map((f) => (
                      <span key={f}>
                        <i className={DAMAGE_FAMILIES[f].dashed ? "dashed" : ""} style={{ background: DAMAGE_FAMILIES[f].color }} /> {ar ? DAMAGE_FAMILIES[f].labelAr : DAMAGE_FAMILIES[f].label}
                      </span>
                    ))
                  ) : (
                    <span className="muted">{t("no damage report yet", "لا يوجد تقرير تلف بعد")}</span>
                  )
                ) : layer === "moisture" ? (
                  <>
                    <span><i style={{ background: moistureColor(0.15) }} /> {t("dry", "جاف")}</span>
                    <span><i style={{ background: moistureColor(0.5) }} /> {t("damp", "رطب")}</span>
                    <span><i style={{ background: moistureColor(0.9) }} /> {t("wet", "مبتل")}</span>
                    {!live.simulation && <span className="muted">{t("run a simulation to colour the zones", "شغّل محاكاة لتلوين المناطق")}</span>}
                  </>
                ) : (
                  LEVELS.map((l) => (
                    <span key={l}><i style={{ background: RISK_COLORS[l] }} /> {riskName(l)}</span>
                  ))
                )}
              </div>
            )}
            {zone && (
              <div className="zone-facts">
                <strong>{zone}</strong>
                <div>
                  {t("Peak simulated moisture:", "أعلى رطوبة في المحاكاة:")}{" "}
                  {zoneMoisture !== undefined ? zoneMoisture.toFixed(2) : t("run a simulation", "شغّل محاكاة")}
                </div>
                <div>
                  {t("Risk:", "الخطورة:")}{" "}
                  {zoneRisk
                    ? `${riskName(zoneRisk.level)} (A ${zoneRisk.A} + B ${zoneRisk.B} + C ${zoneRisk.C} = ${zoneRisk.magnitude})`
                    : t("not scored yet", "لم تُقيّم بعد")}
                </div>
                <div>
                  {t("Sensors here:", "الحساسات هنا:")}{" "}
                  {zoneSensors.length ? zoneSensors.map((s) => sensorLabel(s, ar)).join(ar ? "، " : ", ") : t("none", "لا يوجد")}
                </div>
                <div>
                  {t("Damage here:", "التلف هنا:")}{" "}
                  {zoneDamage.length
                    ? zoneDamage
                        .map(
                          (d) =>
                            `${ar ? d.name_ar : d.name_en}${d.severity ? ` (${d.severity}${d.active ? t(", growing", "، يتزايد") : ""})` : ""}: ${ar ? d.step_ar : d.step_en}`,
                        )
                        .join(" · ")
                    : t("none in the latest report", "لا شيء في آخر تقرير")}
                </div>
              </div>
            )}
            {attention.length > 0 && (
              <ul className="attention-list">
                {attention.map((a) => (
                  <li key={a.zoneId}>
                    <button onClick={() => setZone(a.zoneId)} style={{ borderColor: ATTENTION_COLORS[a.level] }}>
                      <strong>{a.zoneId.split("-").slice(-1)[0]}</strong> {a.reasons.join(" · ")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Damage map: the agent's latest damage report on its photo */}
          <section className="bsec">
            <h3>{t("Field inspections", "الفحوصات الميدانية")}</h3>
            <InspectionLinks buildingId={twin.id} onOpen={onOpenInspection} />
          </section>

          <section className="bsec">
            <h3>{t("Damage map", "خريطة التلف")}</h3>
            {reg ? (
              <DamageMap
                key={live.damageReport?.eventId ?? "none"}
                damage={live.damageReport}
                wallBox={cameraWallBox}
                rows={walls[0]?.rows ?? 4}
                cols={walls[0]?.cols ?? 8}
              />
            ) : (
              <p className="placeholder">{t("No damage report for this building yet.", "لا يوجد تقرير تلف لهذا المبنى بعد.")}</p>
            )}
          </section>

          {/* Live sensors */}
          <section className="bsec">
            <h3>{t("Live sensors", "الحساسات المباشرة")}</h3>
            {sensors.length ? (
              <SensorList sensors={sensors} live={live} showZone />
            ) : (
              <p className="placeholder">{reg
                  ? t("No sensors reporting. Start the API and the sensor simulator (make api, make sensors).", "لا توجد قراءات. شغّل الخادم ومحاكي الحساسات (make api، make sensors).")
                  : t("No sensors installed on this building yet.", "لا توجد حساسات مركبة على هذا المبنى بعد.")}</p>
            )}
          </section>

          {/* Cameras */}
          <section className="bsec">
            <h3>{t("Cameras", "الكاميرات")}</h3>
            {reg ? (
              <CameraFeed photo={live.photo} detections={live.detections} privacy={photoPrivacy(live.photo?.photo_id)} />
            ) : (
              <p className="placeholder">{t("No camera on this building yet.", "لا توجد كاميرا على هذا المبنى بعد.")}</p>
            )}
          </section>

          {/* Activity */}
          <section className="bsec">
            {reg ? <EventFeed events={live.events} /> : (
              <>
                <h3>{t("Activity", "النشاط")}</h3>
                <p className="placeholder">{t("Nothing yet.", "لا شيء بعد.")}</p>
              </>
            )}
          </section>

          {/* Agent */}
          <section className="bsec">
            <h3>{t("Ask the agent", "اسأل الوكيل")}</h3>
            {reg ? <AgentChat buildingId={twin.id} /> : <p className="placeholder">{t("The agent works on registered buildings only (B01 for now).", "الوكيل يعمل على المباني المسجلة فقط (B01 حالياً).")}</p>}
          </section>
        </aside>
      </main>
    </div>
  );
}
