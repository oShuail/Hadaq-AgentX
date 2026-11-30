// A building's own twin page (owner: Omar), opened from the map at /building/<id>: the building in 3D,
// the condition of every wall zone, live sensors, cameras, activity and the agent. Buildings without a
// registry in contracts/ yet (twins.ts `registered: false`) show the same layout with placeholders.
// The wall's problems (moisture, cracks, erosion) are always on the 3D model; the risk (badge, Risk layer, attention
// boxes, zones to watch) stays hidden until the agent has answered a question in the chat, so the demo shows the
// agent finding it.
import { useEffect, useMemo, useState } from "react";

import Brand from "../Brand";
import AgentChat from "../chat/AgentChat";
import CameraFeed, { type PhotoPrivacy } from "../panel/CameraFeed";
import EventFeed from "../panel/EventFeed";
import { LangSwitch, useT } from "../i18n";
import { RISK_NAMES, WALL_NAMES_AR } from "../names";
import SensorList from "../panel/SensorList";
import type { LiveState } from "../state/useLive";
import { ATTENTION_COLORS, type AttentionItem } from "../twin/WallZones";
import { RISK_COLORS, type WallLayer, moistureColor, peakMoisture } from "../twin/colors";
import { PROBLEM_KINDS, PROBLEM_ORDER, problemIconSvg, problemItems, problemZoneColors } from "../twin/problems";
import { type TwinDef, twinName, twinTitle } from "../twins";
import type { RiskLevel, SensorSpec, WallSpec } from "../types/contracts";
import DamageMap from "./DamageMap";
import InspectionLinks from "../inspection/InspectionLinks";
import ModelViewer from "./ModelViewer";
import WatchBoard from "./WatchBoard";
import ZoneCard, { zonePlace } from "../panel/ZoneCard";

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

export default function BuildingPage({ twin, live, fallbackSensors, walls, zoneColors: mapZoneColors, attention: allAttention, layer, setLayer, cameraWallBox, onBack, onOpenInspection }: Props) {
  const { t, ar, lang } = useT();
  // risk stays hidden until the agent answers once on this page (reset each time the page opens)
  const [riskShown, setRiskShown] = useState(false);
  const [revealNote, setRevealNote] = useState(false);
  useEffect(() => {
    if (!riskShown && layer === "risk") setLayer("damage");
  }, [riskShown, layer, setLayer]);
  useEffect(() => {
    if (!revealNote) return;
    const id = window.setTimeout(() => setRevealNote(false), 5000);
    return () => window.clearTimeout(id);
  }, [revealNote]);
  const revealRisk = () => {
    if (riskShown) return;
    setRiskShown(true);
    setLayer("risk");
    if (allAttention.length) setRevealNote(true);
  };
  const attention = riskShown ? allAttention : [];
  const riskName = (l: RiskLevel) => (ar ? RISK_NAMES[l].ar : RISK_NAMES[l].en);
  const [zone, setZone] = useState<string | null>(null);
  const reg = twin.registered;
  const sensors = reg ? live.building?.sensors ?? fallbackSensors : [];
  const worst = reg
    ? live.risk.reduce<RiskLevel | null>((acc, r) => (acc === null || LEVELS.indexOf(r.level) > LEVELS.indexOf(acc) ? r.level : acc), null)
    : null;
  const zoneRisk = zone && riskShown ? live.risk.find((r) => r.zone_id === zone) : undefined;
  const zoneMoisture = zone && live.simulation ? peakMoisture(live.simulation, zone) : undefined;
  const zoneSensors = zone ? sensors.filter((s) => s.zone_id === zone) : [];
  const hasReadings = sensors.some((s) => live.readings[s.id] !== undefined);
  const flagged = new Map(attention.map((a) => [a.zoneId, a]));
  const damageItems = useMemo(() => (reg ? live.damageReport?.report.items ?? [] : []), [reg, live.damageReport]);
  const zoneDamage = zone ? damageItems.filter((d) => d.zone_id === zone) : [];
  const wallId = walls[0]?.id ?? "W01";
  const problems = useMemo(
    () => (reg ? problemItems(twin.id, wallId, damageItems, live.detections, live.events, live.simulation) : []),
    [reg, twin.id, wallId, damageItems, live.detections, live.events, live.simulation],
  );
  const problemKinds = PROBLEM_ORDER.filter((k) => problems.some((p) => p.kinds.includes(k)));
  // the Damage layer paints the same problems the 3D markers show
  const zoneColors = useMemo(
    () => (layer === "damage" ? problemZoneColors(problems) : mapZoneColors),
    [layer, problems, mapZoneColors],
  );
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
              problems={problems}
              lang={lang}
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
          {revealNote && (
            <div className="risk-reveal" role="status">
              <i />
              {t(`The agent marked ${allAttention.length} zones at risk`, `حدّد الوكيل ${allAttention.length} مناطق خطرة على الجدار`)}
            </div>
          )}
        </section>

        <aside className="bpage-side">
          <div className="panel-head">
            <h2>{ar ? twinName(twin, true) : twinTitle(twin)}</h2>
            {worst && riskShown ? (
              <span className="badge" style={{ borderColor: RISK_COLORS[worst], color: RISK_COLORS[worst] }}>
                {t("Risk:", "الخطورة:")} {riskName(worst)}
              </span>
            ) : null}
          </div>

          {!reg && (
            <p className="bpage-only">{t("A real 3D scan. Sensors and inspections come later.", "مسح ثلاثي الأبعاد حقيقي. الحساسات والفحوصات تجي لاحقاً.")}</p>
          )}

          {/* Wall condition */}
          {reg && (
          <section className="bsec">
            <div className="bsec-head">
              <h3>{t("Wall condition", "حالة الجدار")}</h3>
              {reg && (
                <div className="seg">
                  <button className={layer === "damage" ? "on" : ""} onClick={() => setLayer("damage")}>{t("Damage", "التلف")}</button>
                  <button className={layer === "moisture" ? "on" : ""} onClick={() => setLayer("moisture")}>{t("Moisture", "الرطوبة")}</button>
                  {riskShown && <button className={layer === "risk" ? "on" : ""} onClick={() => setLayer("risk")}>{t("Risk", "الخطورة")}</button>}
                </div>
              )}
            </div>
            {reg && walls.length ? (
              walls.map((w) => (
                <div key={w.id} className="facade">
                  <div className="facade-title">
                    <strong>{w.id}</strong>{" "}
                    <span className="muted small">
                      {ar ? WALL_NAMES_AR[w.id] ?? w.name : w.name}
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
                            title={zonePlace(id, ar)}
                            onClick={() => setZone(id)}
                          >
                            R{r}C{c}
                          </button>
                        );
                      }),
                    )}
                  </div>
                </div>
              ))
            ) : null}
            {reg && (
              <div className="legend small">
                {layer === "damage" ? (
                  problemKinds.map((k) => (
                    <span key={k} className="legend-problem" style={{ color: PROBLEM_KINDS[k].color }}>
                      <span dangerouslySetInnerHTML={{ __html: problemIconSvg(k) }} />
                      <span className="word">{ar ? PROBLEM_KINDS[k].ar : PROBLEM_KINDS[k].en}</span>
                    </span>
                  ))
                ) : layer === "moisture" ? (
                  <>
                    <span><i style={{ background: moistureColor(0.15) }} /> {t("dry", "جاف")}</span>
                    <span><i style={{ background: moistureColor(0.5) }} /> {t("damp", "رطب")}</span>
                    <span><i style={{ background: moistureColor(0.9) }} /> {t("wet", "مبتل")}</span>
                  </>
                ) : (
                  LEVELS.map((l) => (
                    <span key={l}><i style={{ background: RISK_COLORS[l] }} /> {riskName(l)}</span>
                  ))
                )}
              </div>
            )}
            {zone && (
              <ZoneCard
                zoneId={zone}
                risk={zoneRisk?.level ?? null}
                moisture={zoneMoisture}
                sensors={zoneSensors}
                damage={zoneDamage.map((d) => ({ name_ar: d.name_ar, name_en: d.name_en, active: d.active, step_ar: d.step_ar, step_en: d.step_en }))}
              />
            )}
            {attention.length > 0 && (
              <WatchBoard items={attention} rows={walls[0]?.rows ?? 4} cols={walls[0]?.cols ?? 8} selected={zone} onPick={setZone} />
            )}
          </section>
          )}

          {reg && (
            <>
              <section className="bsec">
                <h3>{t("Field inspections", "الفحوصات الميدانية")}</h3>
                <InspectionLinks buildingId={twin.id} onOpen={onOpenInspection} />
              </section>

              <section className="bsec">
                <h3>{t("Damage map", "خريطة التلف")}</h3>
                <DamageMap
                  key={live.damageReport?.eventId ?? "none"}
                  damage={live.damageReport}
                  wallBox={cameraWallBox}
                  rows={walls[0]?.rows ?? 4}
                  cols={walls[0]?.cols ?? 8}
                />
              </section>

              {/* live sensors: only once they report */}
              {hasReadings && (
                <section className="bsec">
                  <h3>{t("Live sensors", "الحساسات المباشرة")}</h3>
                  <SensorList sensors={sensors} live={live} showZone />
                </section>
              )}

              <section className="bsec">
                <h3>{t("Cameras", "الكاميرات")}</h3>
                <CameraFeed
                  photo={live.photo}
                  detections={live.detections}
                  privacy={photoPrivacy(live.photo?.photo_id)}
                  wallBox={cameraWallBox}
                  rows={walls[0]?.rows ?? 4}
                  cols={walls[0]?.cols ?? 8}
                />
              </section>

              {live.events.length > 0 && (
                <section className="bsec">
                  <EventFeed events={live.events} />
                </section>
              )}

              <section className="bsec">
                <h3>{t("Ask the agent", "اسأل الوكيل")}</h3>
                <AgentChat buildingId={twin.id} onZone={setZone} onAnswer={revealRisk} />
              </section>
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
