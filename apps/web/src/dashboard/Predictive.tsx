// The admin dashboard, predictive tab (لوحة البيانات التنبؤية, owner: Omar): the coming week on Qasr Salwa's wall.
// Rain runs through the core like the map's 7-day card (useForecast: the simulation service with the approved findings,
// the browser model when the core is down); sand and heat run in the browser on the same week (sim/hazards.ts, ASSUMED
// parameters). A rain crossing in a real forecast lifts a zone's open findings to at least "high" (B2 rule, priority.py).
import { useEffect, useMemo, useState } from "react";

import { HazardIcon, SkyIcon } from "../hud/SimulationPanel";
import { useT } from "../i18n";
import { damageName, effectiveType, numbered, shortZone } from "../inspection/model";
import { describe, HAZARD_NAMES, type Hazard, PRESETS, runHazard, seriesFor } from "../sim/hazards";
import { loadWeek, skyOf, SKY_NAMES, type Week } from "../sim/weather";
import { rankZones, type ZoneLevel } from "../state/useDisasterSim";
import { useForecast } from "../state/useForecast";
import { ESCALATION_NAMES_AR, ESCALATION_NAMES_EN } from "../types/contracts";
import type { Escalation, SimulationResult } from "../types/contracts";
import registry from "../../../../contracts/building_b01.json";
import { Card, type Cell, ESC_COLOR, HBars, Kpi, Lines, WallHeat } from "./charts";
import { escOf, latestPerWall } from "./General";
import type { DashData } from "./useDashboardData";

const WALL = registry.walls[0];
const LEVEL_COLOR: Record<ZoneLevel, string> = { critical: ESC_COLOR.urgent, warning: ESC_COLOR.high, ok: "rgba(107, 158, 120, 0.55)" };
const LINE_COLORS = ["#C07A7A", "#C9A24D", "#6B9E78"];
const HAZARDS: Hazard[] = ["rain", "sand", "heat"];

export default function Predictive({ data, onOpen }: { data: DashData; onOpen: (path: string) => void }) {
  const { t, ar, num, date } = useT();
  const forecast = useForecast(true);
  const [week, setWeek] = useState<Week | null>(null);
  const [hazard, setHazard] = useState<Hazard>("rain");
  // the real coming week, or a severe event of the same kind (what if it comes anyway)
  const [scenario, setScenario] = useState<"week" | "severe">("week");
  const [zone, setZone] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadWeek().then((w) => alive && setWeek(w));
    return () => {
      alive = false;
    };
  }, []);

  const inspection = useMemo(() => latestPerWall(data.inspections).find((i) => i.building_id === "B01") ?? null, [data.inspections]);
  const damaged = useMemo(
    () => Object.fromEntries((inspection?.findings ?? []).filter((f) => f.review.status !== "rejected").map((f) => [f.zone_id, effectiveType(f)])),
    [inspection],
  );

  // the run for the chosen hazard (and, for rain, the same week with the drainage fixed)
  const run = useMemo((): { sim: SimulationResult; drained: SimulationResult | null } | null => {
    const wall = { buildingId: "B01", wallId: WALL.id, rows: WALL.rows, cols: WALL.cols, facingDeg: WALL.azimuth_deg, damaged };
    if (scenario === "severe") {
      const spec = PRESETS[hazard].severe;
      const w = seriesFor(spec);
      const label = describe(spec, false);
      return { sim: runHazard(hazard, w, wall, { label }), drained: hazard === "rain" ? runHazard(hazard, w, wall, { label, drained: true }) : null };
    }
    if (hazard === "rain") return forecast.baseline ? { sim: forecast.baseline, drained: forecast.drained } : null;
    if (!week) return null;
    return { sim: runHazard(hazard, week.hours, wall, { label: week.source }), drained: null };
  }, [hazard, scenario, forecast.baseline, forecast.drained, week, damaged]);
  const ranked = useMemo(() => (run ? rankZones(run.sim, run.drained) : []), [run]);
  const rain = useMemo(() => (forecast.baseline ? rankZones(forecast.baseline, forecast.drained) : []), [forecast.baseline, forecast.drained]);

  // only a real forecast raises a priority (the worker's rule): the core's forecast, or Open-Meteo in the browser
  const realForecast =
    !!forecast.baseline &&
    (forecast.baseline.engine.startsWith("hadaq_rain")
      ? !!week?.source
      : forecast.baseline.weather_provenance === "forecast" || forecast.baseline.weather_provenance === "forecast_cache");

  const crossing = rain.filter((z) => z.firstCritical !== null);
  const first = crossing.length ? Math.min(...crossing.map((z) => z.firstCritical!)) : null;
  const saved = rain.reduce((s, z) => s + Math.max(0, z.hoursAbove - (z.drainedHoursAbove ?? z.hoursAbove)), 0);
  const rainSum = week ? week.days.reduce((s, d) => s + d.rain, 0) : null;
  const gust = week ? Math.max(...week.days.map((d) => d.gustMax)) : null;
  const hot = week ? Math.max(...week.days.map((d) => d.tMax)) : null;
  const timeAt = (sim: SimulationResult, h: number) => sim.times[h];

  // open findings a crossing would lift to "high"
  const escName = (l: Escalation) => (ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN)[l];
  const lifts = useMemo(() => {
    if (!inspection || !forecast.baseline || !realForecast) return [];
    const at = Object.fromEntries(rain.map((z) => [z.zoneId, z]));
    return numbered(inspection.findings)
      .filter(({ finding: f }) => f.review.status !== "rejected")
      .filter(({ finding: f }) => (escOf(f) === "medium" || escOf(f) === "low") && at[f.zone_id]?.firstCritical != null)
      .map((x) => ({ ...x, hour: at[x.finding.zone_id]!.firstCritical! }));
  }, [inspection, forecast.baseline, realForecast, rain]);

  const cells = useMemo(() => {
    const out: Record<string, Cell> = {};
    for (const z of ranked)
      out[shortZone(z.zoneId)] = {
        color: LEVEL_COLOR[z.level],
        mark: z.hoursAbove > 0 ? `${z.hoursAbove}` : "",
        title: `${Math.round(z.peak * 100)}%`,
        strong: z.level === "critical",
      };
    return out;
  }, [ranked]);

  const top = ranked.filter((z) => z.hoursAbove > 0 || z.level !== "ok").slice(0, 6);
  const lineZones = zone ? [`B01-${WALL.id}-${zone}`, ...ranked.map((z) => z.zoneId).filter((id) => shortZone(id) !== zone)].slice(0, 3) : ranked.slice(0, 3).map((z) => z.zoneId);
  const ticks = run
    ? run.sim.times
        .map((iso, i) => ({ iso, i }))
        .filter(({ iso, i }) => i > 0 && new Date(iso).getHours() === 0)
        .map(({ iso, i }) => ({ at: i, label: date(iso, { weekday: "short" }) }))
    : [];
  const loading = !run;

  return (
    <div className="dz-grid">
      <div className="dz-kpis">
        {rainSum !== null && (
          <Kpi label={t("Rain in the next 7 days", "أمطار الأيام السبعة القادمة")} value={num(rainSum, 1)} unit={t("mm", "مم")} />
        )}
        {forecast.baseline && (
          <Kpi label={t("Zones that cross the limit", "مناطق تتجاوز الحد الحرج")} value={num(crossing.length)} tone={crossing.length ? ESC_COLOR.urgent : ESC_COLOR.low}>
            <span className="dz-kpi-sub">{t(`of ${rain.length} on wall W01`, `من ${rain.length} على الجدار W01`)}</span>
          </Kpi>
        )}
        {first !== null && forecast.baseline && (
          <Kpi label={t("First crossing", "أول تجاوز")} value={`${num(first)}`} unit={t("h", "س")} tone={ESC_COLOR.high}>
            <span className="dz-kpi-sub">{date(timeAt(forecast.baseline, first), { weekday: "long", hour: "numeric" })}</span>
          </Kpi>
        )}
        {saved > 0 && (
          <Kpi label={t("Saved by fixing the drainage", "يوفّرها إصلاح التصريف")} value={num(saved)} unit={t("h", "س")} tone={ESC_COLOR.low}>
            <span className="dz-kpi-sub">{t("wet hours above the limit", "ساعات رطوبة فوق الحد")}</span>
          </Kpi>
        )}
        {gust !== null && <Kpi label={t("Strongest gust", "أقوى هبة رياح")} value={num(gust * 3.6)} unit={t("km/h", "كم/س")} />}
        {hot !== null && <Kpi label={t("Hottest day", "أعلى حرارة")} value={num(hot)} unit="°" />}
        {realForecast && (
          <Kpi label={t("Findings that will rise to high", "نتائج سترتفع إلى مرتفع")} value={num(lifts.length)} tone={lifts.length ? ESC_COLOR.high : undefined} />
        )}
      </div>

      {week && (
        <Card className="dz-span4" title={t("The coming week at At-Turaif", "الأسبوع القادم في الطريف")} extra={week.source && <span className="dz-card-note">{week.source}</span>}>
          <ol className="dz-week">
            {week.days.map((d) => {
              const sky = skyOf(d);
              const maxRain = Math.max(1, ...week.days.map((x) => x.rain));
              const wet = week.days.some((x) => x.rain > 0);
              return (
                <li key={d.date} className={sky}>
                  <span className="dz-day">{date(`${d.date}T12:00:00+03:00`, { weekday: "short", day: "numeric" })}</span>
                  <SkyIcon sky={sky} />
                  <span className="dz-sky">{t(...SKY_NAMES[sky])}</span>
                  <span className="dz-temp">
                    <b>{Math.round(d.tMax)}°</b> {Math.round(d.tMin)}°
                  </span>
                  {wet && (
                    <>
                      <span className="dz-rainbar" title={`${d.rain} mm`}>
                        <i style={{ height: `${(d.rain / maxRain) * 100}%` }} />
                      </span>
                      <span className="dz-rainmm">{d.rain > 0 ? `${num(d.rain, 1)} ${t("mm", "مم")}` : "0"}</span>
                    </>
                  )}
                  <span className="dz-wind">{t(`gusts ${Math.round(d.gustMax * 3.6)} km/h`, `هبات ${Math.round(d.gustMax * 3.6)} كم/س`)}</span>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <Card
        className="dz-span2"
        title={t("Expected load on the wall", "الحمل المتوقع على الجدار")}
        extra={
          <div className="dz-seg">
            <button className={scenario === "week" ? "on" : ""} onClick={() => setScenario("week")}>
              {t("Coming week", "الأسبوع القادم")}
            </button>
            <button className={scenario === "severe" ? "on alt" : "alt"} onClick={() => setScenario("severe")}>
              {t("Severe event", "حدث شديد")}
            </button>
            <span className="dz-seg-gap" />
            {HAZARDS.map((h) => (
              <button key={h} className={hazard === h ? "on" : ""} onClick={() => setHazard(h)}>
                <HazardIcon hazard={h} />
                {t(...HAZARD_NAMES[h])}
              </button>
            ))}
          </div>
        }
      >
        {loading ? (
          <div className="dz-loading">
            <span className="spinner" />
            {t("Running the week on the wall…", "نشغّل الأسبوع على الجدار…")}
          </div>
        ) : (
          <>
            <WallHeat rows={WALL.rows} cols={WALL.cols} cells={cells} selected={zone} onCell={(z) => setZone((c) => (c === z ? null : z))} />
            <div className="dz-legend">
              <span>
                <i style={{ background: LEVEL_COLOR.critical }} />
                {t("Critical (24 h+)", "حرج (24 س فأكثر)")}
              </span>
              <span>
                <i style={{ background: LEVEL_COLOR.warning }} />
                {t("Touches the limit", "يلامس الحد")}
              </span>
              <span>
                <i style={{ background: LEVEL_COLOR.ok }} />
                {t("Safe", "آمن")}
              </span>
              <span className="dz-legend-note">{t("number = hours above the limit", "الرقم = ساعات فوق الحد")}</span>
            </div>
          </>
        )}
      </Card>

      {run && (
        <Card
          className="dz-span2"
          title={t("Zones to protect first", "المناطق الأولى بالحماية")}
          extra={scenario === "severe" && <span className="dz-card-note">{describe(PRESETS[hazard].severe, ar)}</span>}
        >
          {top.length ? (
            <HBars
              unit={` ${t("h", "س")}`}
              onRow={(id) => setZone(shortZone(id))}
              rows={top.map((z) => ({
                key: z.zoneId,
                label: <span className="mono">{shortZone(z.zoneId)}</span>,
                value: z.hoursAbove,
                color: LEVEL_COLOR[z.level],
                note:
                  z.drainedHoursAbove !== undefined && z.drainedHoursAbove < z.hoursAbove
                    ? t(`${z.drainedHoursAbove} h with drainage fixed`, `${z.drainedHoursAbove} س مع إصلاح التصريف`)
                    : z.firstCritical !== null
                      ? t(`crosses at hour ${z.firstCritical}`, `يتجاوز عند الساعة ${z.firstCritical}`)
                      : undefined,
              }))}
            />
          ) : (
            <div className="dz-calm">
              <p>{t("A calm week for this wall: no zone reaches the limit.", "أسبوع هادئ لهذا الجدار: ما فيه منطقة توصل للحد.")}</p>
              <button className="dz-link" onClick={() => setScenario("severe")}>
                {t(`What if a severe ${HAZARD_NAMES[hazard][0].toLowerCase()} comes?`, `ماذا لو جاء ${HAZARD_NAMES[hazard][1]} شديد؟`)}
              </button>
            </div>
          )}
        </Card>
      )}

      {run && lineZones.length > 0 && (
        <Card className={lifts.length ? "dz-span2" : "dz-span4"} title={t("Load hour by hour", "الحمل ساعة بساعة")} extra={<span className="dz-card-note">{t("dashed line = the limit", "الخط المتقطع = الحد")}</span>}>
          <Lines
            series={lineZones.map((id, k) => ({ label: shortZone(id), color: LINE_COLORS[k], values: run.sim.zones[id] ?? [] }))}
            threshold={run.sim.threshold}
            ticks={ticks}
          />
        </Card>
      )}

      {lifts.length > 0 && forecast.baseline && (
        <Card className="dz-span2" title={t("Priorities the forecast will raise", "أولويات سترفعها التوقعات")}>
          <ul className="dz-lifts">
            {lifts.map(({ n, finding: f, hour }) => (
              <li key={f.finding_id}>
                <span className="n">D{n}</span>
                <span className="mono">{shortZone(f.zone_id)}</span>
                <span className="dz-lift-type">{damageName(effectiveType(f), ar)}</span>
                <span className={`esc esc-${escOf(f)}`}>{escName(escOf(f))}</span>
                <svg className="dz-arrow" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className="esc esc-high">{escName("high")}</span>
                <small>{date(timeAt(forecast.baseline!, hour), { weekday: "short", hour: "numeric" })}</small>
                {inspection && (
                  <button className="dz-open" onClick={() => onOpen(`/inspection/${inspection.inspection_id}`)}>
                    {t("Open", "افتح")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
