// Disaster simulation (owner: Omar): run one weather event on Qasr Salwa's wall through the core (forwarded to the
// simulation service on :8200, the Java model as fallback) and rank the wall zones by how soon and how long they stay
// above the critical moisture. Optionally the same weather with the drainage fixed, to show what prevention buys.
// The model is the moisture bucket with ASSUMED parameters: it ranks zones, it does not predict collapse.
import { useCallback, useRef, useState } from "react";

import { core, type WeatherSpec } from "../api/core";
import type { SimulationResult } from "../types/contracts";
import { finished } from "./useForecast";

export interface DisasterScenario {
  id: string;
  en: string;
  ar: string;
  whatEn: string;
  whatAr: string;
  scenario: "baseline";
  weather: WeatherSpec;
}

// Every scenario the moisture model can actually answer. Earthquakes and heat need other engines (not built).
export const DISASTERS: DisasterScenario[] = [
  {
    id: "forecast",
    en: "Next 7 days (real forecast)",
    ar: "الأيام السبعة القادمة (توقعات حقيقية)",
    whatEn: "Open-Meteo's forecast for At-Turaif; offline it falls back to a cached forecast, then the 2023 storm.",
    whatAr: "توقعات Open-Meteo للطريف؛ بدون اتصال تستخدم توقعات محفوظة ثم عاصفة 2023.",
    scenario: "baseline",
    weather: { mode: "forecast", hours: 168 },
  },
  {
    id: "storm_2023",
    en: "The storm of 5 January 2023 (real)",
    ar: "عاصفة 5 يناير 2023 (حقيقية)",
    whatEn: "Replays the heaviest recent rain on Diriyah, hour by hour (ERA5 reanalysis).",
    whatAr: "إعادة لأغزر مطر حديث على الدرعية، ساعة بساعة (بيانات ERA5).",
    scenario: "baseline",
    weather: { mode: "replay", date: "2023-01-05", hours: 96 },
  },
  {
    id: "severe_storm",
    en: "Severe rainstorm",
    ar: "عاصفة مطرية شديدة",
    whatEn: "A made-up storm: 25 mm/h at its peak, west wind 12 m/s straight onto the facade, 72 h.",
    whatAr: "عاصفة افتراضية: ذروة 25 مم/ساعة، رياح غربية 12 م/ث على الواجهة مباشرة، 72 ساعة.",
    scenario: "baseline",
    weather: { mode: "synthetic_storm", hours: 72, peak_rain_mm_h: 25, wind_ms: 12, wind_dir_deg: 270 },
  },
  {
    id: "flash_flood",
    en: "Flash flood (rain doubled)",
    ar: "سيول (ضعف المطر)",
    whatEn: "A storm with every hour of rain doubled: water pools at the base.",
    whatAr: "عاصفة بضعف كمية المطر في كل ساعة: الماء يتجمع عند القاعدة.",
    scenario: "baseline",
    weather: { mode: "synthetic_storm", hours: 72, peak_rain_mm_h: 18, wind_ms: 8, wind_dir_deg: 270, rain_multiplier: 2 },
  },
  {
    id: "long_rain",
    en: "Five days of steady rain",
    ar: "أمطار متواصلة لخمسة أيام",
    whatEn: "Light rain that does not stop (6 mm/h peak, 120 h): the wall never dries.",
    whatAr: "مطر خفيف لا يتوقف (ذروة 6 مم/ساعة، 120 ساعة): الجدار لا يجف.",
    scenario: "baseline",
    weather: { mode: "synthetic_storm", hours: 120, peak_rain_mm_h: 6, wind_ms: 5, wind_dir_deg: 270 },
  },
  {
    id: "wind_rain",
    en: "Wind-driven rain",
    ar: "مطر مع رياح قوية",
    whatEn: "Moderate rain with a 20 m/s west wind: the upper wall takes the hit.",
    whatAr: "مطر متوسط مع رياح غربية 20 م/ث: أعلى الجدار يتلقى الضربة.",
    scenario: "baseline",
    weather: { mode: "synthetic_storm", hours: 48, peak_rain_mm_h: 15, wind_ms: 20, wind_dir_deg: 270 },
  },
];

export type ZoneLevel = "critical" | "warning" | "ok";

/** A zone that stays above the critical moisture this long is "critical" (ASSUMED: a full day wet keeps the base
 * soft and the plaster loose); one that only touches it is a "warning". */
export const CRITICAL_HOURS = 24;

export interface ZoneOutcome {
  zoneId: string;
  firstCritical: number | null; // hour the zone first crosses the critical moisture
  hoursAbove: number;
  peak: number;
  level: ZoneLevel;
  // with the drainage fixed (when compared)
  drainedHoursAbove?: number;
  drainedFirstCritical?: number | null;
}

export function firstCrossing(sim: SimulationResult, zone: string): number | null {
  const given = sim.first_critical_hour?.[zone];
  if (given !== undefined) return given;
  const i = (sim.zones[zone] ?? []).findIndex((v) => v >= sim.threshold);
  return i >= 0 ? i : null;
}

/** Every zone, worst first: the longest above critical, then the highest peak, then the soonest to cross. */
export function rankZones(sim: SimulationResult, drained: SimulationResult | null): ZoneOutcome[] {
  return Object.keys(sim.zones)
    .map((zoneId) => {
      const values = sim.zones[zoneId] ?? [];
      const peak = sim.summary[zoneId]?.peak_moisture ?? (values.length ? Math.max(...values) : 0);
      const firstCritical = firstCrossing(sim, zoneId);
      const hoursAbove = sim.summary[zoneId]?.hours_above_threshold ?? values.filter((v) => v >= sim.threshold).length;
      const level: ZoneLevel =
        hoursAbove >= CRITICAL_HOURS ? "critical" : firstCritical !== null || peak >= sim.threshold * 0.9 ? "warning" : "ok";
      return {
        zoneId,
        firstCritical,
        hoursAbove,
        peak,
        level,
        ...(drained
          ? { drainedHoursAbove: drained.summary[zoneId]?.hours_above_threshold ?? 0, drainedFirstCritical: firstCrossing(drained, zoneId) }
          : {}),
      };
    })
    .sort(
      (a, b) =>
        b.hoursAbove - a.hoursAbove ||
        b.peak - a.peak ||
        (a.firstCritical ?? Infinity) - (b.firstCritical ?? Infinity) ||
        a.zoneId.localeCompare(b.zoneId),
    );
}

export interface DisasterSim {
  scenarioId: string;
  setScenarioId: (id: string) => void;
  compare: boolean;
  setCompare: (on: boolean) => void;
  status: "idle" | "running" | "done" | "failed";
  result: SimulationResult | null;
  drained: SimulationResult | null;
  ranked: ZoneOutcome[];
  error: string | null;
  hour: number | null; // null = each zone's peak
  setHour: (h: number | null) => void;
  run: () => void;
}

export function useDisasterSim(): DisasterSim {
  const [scenarioId, setScenarioId] = useState(DISASTERS[2].id);
  const [compare, setCompare] = useState(true);
  const [status, setStatus] = useState<DisasterSim["status"]>("idle");
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [drained, setDrained] = useState<SimulationResult | null>(null);
  const [ranked, setRanked] = useState<ZoneOutcome[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const busy = useRef(false);

  const run = useCallback(() => {
    if (busy.current) return;
    const d = DISASTERS.find((x) => x.id === scenarioId) ?? DISASTERS[0];
    busy.current = true;
    setStatus("running");
    setError(null);
    setHour(null);
    const runs = [core.simulate(d.scenario, d.weather, "B01", "W01", "web:disaster")];
    if (compare) runs.push(core.simulate("drainage_fixed", d.weather, "B01", "W01", "web:disaster"));
    Promise.all(runs)
      .then((started) => Promise.all(started.map((s) => finished(s.run_id))))
      .then(([a, b]) => {
        setResult(a);
        setDrained(b ?? null);
        setRanked(rankZones(a, b ?? null));
        setStatus("done");
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("failed");
      })
      .finally(() => {
        busy.current = false;
      });
  }, [scenarioId, compare]);

  return { scenarioId, setScenarioId, compare, setCompare, status, result, drained, ranked, error, hour, setHour, run };
}
