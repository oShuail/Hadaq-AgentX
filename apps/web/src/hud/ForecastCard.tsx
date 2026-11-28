// "Next 7 days" on the Moisture layer (O6, owner: Omar): a play bar over the forecast hours (the wall zones on the map
// follow it) and a what-if: the wall as it is against "fix drainage" on the same weather, for one zone. The weather line
// says what ran: the real forecast, a cached one, the real 2023 storm, or a synthetic storm when offline.
import { useEffect, useMemo, useState } from "react";

import type { Forecast } from "../state/useForecast";
import type { SimulationResult } from "../types/contracts";

interface Props {
  forecast: Forecast;
  hour: number | null; // null = each zone's peak
  setHour: (h: number | null) => void;
  zone: string | null; // full id, B01-W01-R1C4; null = the zone that crosses first
}

const WEATHER: Record<string, string> = {
  forecast: "Open-Meteo forecast",
  forecast_cache: "Cached forecast (offline)",
  replay: "Real storm of 2023-01-05 (the forecast was unreachable)",
  synthetic: "Synthetic storm (offline, made up)",
};

const short = (zone: string) => zone.split("-").pop() ?? zone;

function hoursAbove(sim: SimulationResult, zone: string): number {
  return sim.summary[zone]?.hours_above_threshold ?? 0;
}

function firstCrossing(sim: SimulationResult, zone: string): number | null {
  const given = sim.first_critical_hour?.[zone];
  if (given !== undefined) return given;
  const i = (sim.zones[zone] ?? []).findIndex((v) => v >= sim.threshold);
  return i >= 0 ? i : null;
}

/** The zone that crosses critical first (the base row on a tie), else the one above it longest. */
export function zoneToWatch(sim: SimulationResult): string {
  const zones = Object.keys(sim.zones);
  const crossing = zones
    .map((z) => ({ z, h: firstCrossing(sim, z) }))
    .filter((x): x is { z: string; h: number } => x.h !== null)
    .sort((a, b) => a.h - b.h || a.z.localeCompare(b.z));
  if (crossing.length) return crossing[0].z;
  return zones.sort((a, b) => hoursAbove(sim, b) - hoursAbove(sim, a))[0] ?? zones[0];
}

const when = (sim: SimulationResult, h: number | null) => {
  if (h === null) return "not in these 7 days";
  const t = sim.times[h];
  const label = t
    ? new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" })
    : "";
  return `in ${h} h${label ? ` (${label})` : ""}`;
};

export default function ForecastCard({ forecast, hour, setHour, zone }: Props) {
  const { status, baseline, drained, error } = forecast;
  const [playing, setPlaying] = useState(false);
  const hours = baseline?.times.length ?? 0;

  useEffect(() => {
    if (!playing || !hours) return;
    const id = window.setInterval(() => setHour(hour === null || hour >= hours - 1 ? 0 : hour + 1), 350);
    return () => window.clearInterval(id);
  }, [playing, hour, hours, setHour]);

  const watched = useMemo(() => (baseline ? (zone && baseline.zones[zone] ? zone : zoneToWatch(baseline)) : null), [baseline, zone]);

  if (status !== "done" || !baseline || !drained || !watched) {
    return (
      <section className="forecast-card" aria-label="Next 7 days">
        <header>
          <b>Next 7 days</b> <span lang="ar">الأيام السبعة القادمة</span>
        </header>
        {status === "running" && <p className="muted">Running the forecast on the wall as it is and with the drainage fixed…</p>}
        {status === "failed" && (
          <p className="err">
            {error ?? "The simulation failed."} <button onClick={forecast.run}>Try again</button>
          </p>
        )}
      </section>
    );
  }

  const provenance = baseline.weather_provenance ?? (baseline.engine.startsWith("bucket_v0") ? "java" : "unknown");
  const weatherLabel = WEATHER[provenance] ?? "Java model fallback (synthetic storm)";
  const a = { cross: firstCrossing(baseline, watched), above: hoursAbove(baseline, watched) };
  const b = { cross: firstCrossing(drained, watched), above: hoursAbove(drained, watched) };
  const saved = a.above - b.above;
  const coupled = baseline.coupling ?? [];
  const now = hour ?? null;

  return (
    <section className="forecast-card" aria-label="Next 7 days">
      <header>
        <b>Next 7 days</b> <span lang="ar">الأيام السبعة القادمة</span>
        <button className="link" onClick={forecast.run} title="Run again">↻</button>
      </header>
      <p className={`weather ${provenance}`}>
        <span className="tag">{weatherLabel}</span> <span className="src">{baseline.weather_source}</span>
      </p>

      <div className="play">
        <button className="round" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play the 7 days"}>
          {playing ? "❚❚" : "▶"}
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, hours - 1)}
          value={now ?? 0}
          onChange={(e) => setHour(Number(e.target.value))}
          aria-label="Forecast hour"
        />
        <span className="when">{now === null ? "peak of each zone" : when(baseline, now).replace(/^in /, "+")}</span>
        {now !== null && (
          <button className="link" onClick={() => { setPlaying(false); setHour(null); }}>peak</button>
        )}
      </div>

      <table className="whatif">
        <thead>
          <tr>
            <th>{short(watched)}</th>
            <th>Crosses critical</th>
            <th>Hours above</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>As it is</td>
            <td>{when(baseline, a.cross)}</td>
            <td>{a.above} h</td>
          </tr>
          <tr>
            <td>Fix drainage</td>
            <td>{when(drained, b.cross)}</td>
            <td>{b.above} h</td>
          </tr>
        </tbody>
      </table>
      <p className="verdict">
        {saved > 0
          ? `Fixing the drainage keeps ${short(watched)} below critical for ${saved} more hours.`
          : a.above === 0
            ? `${short(watched)} stays below critical in these 7 days either way.`
            : `Fixing the drainage does not change ${short(watched)} on this weather.`}
      </p>
      {coupled.length > 0 && (
        <p className="coupled">
          Approved findings counted: {coupled.map((c) => `${c.damage_type.replace(/_/g, " ")} ${short(c.zone_id)} (${c.why_en})`).join("; ")}
        </p>
      )}
      <p className="assumed">Model with ASSUMED parameters ({baseline.engine}), not a validated hygrothermal simulation.</p>
    </section>
  );
}
