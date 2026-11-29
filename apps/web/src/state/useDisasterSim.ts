// Disaster simulation (owner: Omar): run one weather hazard (rain, sand storm, heat) on Qasr Salwa's main wall and rank
// the wall zones by how long they stay above the critical load. Three ways to start one: next week's real forecast
// (Open-Meteo), one of the three hazards at a chosen strength, or a request typed in Arabic or English.
// Rain goes through the core (the moisture model of the simulation service, which also counts approved findings) when
// the core is up, else the in-browser rain model; sand and heat always run in the browser (sim/hazards.ts).
// Every model has ASSUMED parameters: it ranks zones, it does not predict collapse.
import { useCallback, useEffect, useRef, useState } from "react";

import { core } from "../api/core";
import { type Hazard, type HazardSpec, type Intensity, PRESETS, describe, runHazard, seriesFor, type WallInput } from "../sim/hazards";
import { type Week, loadWeek } from "../sim/weather";
import type { SimulationResult } from "../types/contracts";
import { finished } from "./useForecast";
import registry from "../../../../contracts/building_b01.json";

export type ZoneLevel = "critical" | "warning" | "ok";

/** A zone that stays above the critical load this long is "critical" (ASSUMED); one that only touches it is a "warning". */
export const CRITICAL_HOURS = 24;

export interface ZoneOutcome {
  zoneId: string;
  firstCritical: number | null; // hour the zone first crosses the critical load
  hoursAbove: number;
  peak: number;
  level: ZoneLevel;
  // with the drainage fixed (rain, when compared)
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
  const critical = Math.min(CRITICAL_HOURS, Math.max(6, Math.round(sim.times.length / 4)));
  return Object.keys(sim.zones)
    .map((zoneId) => {
      const values = sim.zones[zoneId] ?? [];
      const peak = sim.summary[zoneId]?.peak_moisture ?? (values.length ? Math.max(...values) : 0);
      const firstCritical = firstCrossing(sim, zoneId);
      const hoursAbove = sim.summary[zoneId]?.hours_above_threshold ?? values.filter((v) => v >= sim.threshold).length;
      const level: ZoneLevel = hoursAbove >= critical ? "critical" : firstCritical !== null || peak >= sim.threshold * 0.9 ? "warning" : "ok";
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

/** What was run, for the result header. */
export interface RunInfo {
  hazard: Hazard;
  titleEn: string;
  titleAr: string;
  fromForecast: boolean;
}

export interface DisasterSim {
  week: Week | null;
  weekStatus: "loading" | "ready";
  hazard: Hazard;
  setHazard: (h: Hazard) => void;
  intensity: Intensity;
  setIntensity: (i: Intensity) => void;
  compare: boolean;
  setCompare: (on: boolean) => void;
  status: "idle" | "running" | "done" | "failed";
  result: SimulationResult | null;
  drained: SimulationResult | null;
  ranked: ZoneOutcome[];
  info: RunInfo | null;
  error: string | null;
  hour: number | null; // null = each zone's peak
  setHour: (h: number | null) => void;
  runPreset: () => void;
  runSpec: (spec: HazardSpec) => void;
  runForecast: () => void;
}

const WALL = registry.walls[0];

/** Zones with damage seen on them (latest report): weaker under every hazard. */
export type DamagedZones = Record<string, string>;

export function useDisasterSim(damaged: DamagedZones = {}): DisasterSim {
  const [week, setWeek] = useState<Week | null>(null);
  const [hazard, setHazard] = useState<Hazard>("rain");
  const [intensity, setIntensity] = useState<Intensity>("severe");
  const [compare, setCompare] = useState(true);
  const [status, setStatus] = useState<DisasterSim["status"]>("idle");
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [drained, setDrained] = useState<SimulationResult | null>(null);
  const [ranked, setRanked] = useState<ZoneOutcome[]>([]);
  const [info, setInfo] = useState<RunInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const busy = useRef(false);
  const damagedRef = useRef(damaged);
  damagedRef.current = damaged;

  useEffect(() => {
    let alive = true;
    loadWeek().then((w) => alive && setWeek(w));
    return () => {
      alive = false;
    };
  }, []);

  const wall = (): WallInput => ({
    buildingId: "B01",
    wallId: WALL.id,
    rows: WALL.rows,
    cols: WALL.cols,
    facingDeg: WALL.azimuth_deg,
    damaged: damagedRef.current,
  });

  const finish = (a: SimulationResult, b: SimulationResult | null, i: RunInfo) => {
    setResult(a);
    setDrained(b);
    setRanked(rankZones(a, b));
    setInfo(i);
    setStatus("done");
  };

  /** Rain through the core when it answers, else the browser's rain model on the same storm. */
  const runRain = async (spec: HazardSpec, withDrain: boolean) => {
    const weather = { mode: "synthetic_storm" as const, hours: spec.hours, peak_rain_mm_h: spec.peakRain ?? 10, wind_ms: spec.windMs ?? 6, wind_dir_deg: spec.windDir ?? 270 };
    try {
      const started = [core.simulate("baseline", weather, "B01", WALL.id, "web:disaster")];
      if (withDrain) started.push(core.simulate("drainage_fixed", weather, "B01", WALL.id, "web:disaster"));
      const runs = await Promise.all(started);
      const [a, b] = await Promise.all(runs.map((r) => finished(r.run_id)));
      return [a, b ?? null] as const;
    } catch {
      const series = seriesFor(spec);
      const label = describe(spec, true);
      return [runHazard("rain", series, wall(), { label }), withDrain ? runHazard("rain", series, wall(), { label, drained: true }) : null] as const;
    }
  };

  const go = useCallback(
    async (spec: HazardSpec, fromForecast: boolean) => {
      if (busy.current) return;
      busy.current = true;
      setStatus("running");
      setError(null);
      setHour(null);
      try {
        const i: RunInfo = { hazard: spec.hazard, titleEn: describe(spec, false), titleAr: describe(spec, true), fromForecast };
        if (spec.hazard === "rain") {
          const [a, b] = await runRain(spec, compare);
          finish(a, b, i);
        } else {
          finish(runHazard(spec.hazard, seriesFor(spec), wall(), { label: i.titleAr }), null, i);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStatus("failed");
      } finally {
        busy.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [compare],
  );

  /** Next week's real weather on the wall: all three hazards on the forecast hours; the worst one is shown. */
  const runForecast = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus("running");
    setError(null);
    setHour(null);
    try {
      const w = week ?? (await loadWeek());
      const label = w.source;
      const runs = (["rain", "sand", "heat"] as Hazard[]).map((h) => ({ h, r: runHazard(h, w.hours, wall(), { label }) }));
      const score = (r: SimulationResult) => Object.values(r.summary).reduce((acc, s) => acc + s.hours_above_threshold + s.peak_moisture, 0);
      const worst = runs.reduce((best, x) => (score(x.r) > score(best.r) ? x : best));
      const drainedRun = worst.h === "rain" && compare ? runHazard("rain", w.hours, wall(), { label, drained: true }) : null;
      finish(worst.r, drainedRun, { hazard: worst.h, titleEn: "Next week's forecast", titleAr: "توقعات الأسبوع القادم", fromForecast: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("failed");
    } finally {
      busy.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week, compare]);

  const runPreset = useCallback(() => void go(PRESETS[hazard][intensity], false), [go, hazard, intensity]);
  const runSpec = useCallback((spec: HazardSpec) => void go(spec, false), [go]);

  return {
    week,
    weekStatus: week ? "ready" : "loading",
    hazard,
    setHazard,
    intensity,
    setIntensity,
    compare,
    setCompare,
    status,
    result,
    drained,
    ranked,
    info,
    error,
    hour,
    setHour,
    runPreset,
    runSpec,
    runForecast,
  };
}
