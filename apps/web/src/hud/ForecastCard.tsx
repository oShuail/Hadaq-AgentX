// "Next 7 days" on the Moisture layer (O6, owner: Omar): a play bar over the forecast hours (the wall zones on the map
// follow it) and a what-if: the wall as it is against "fix drainage" on the same weather, for one zone. The weather line
// says what ran: the real forecast, a cached one, the real 2023 storm, or a synthetic storm when offline.
import { useEffect, useMemo, useState } from "react";

import { type T, useT } from "../i18n";
import type { Forecast } from "../state/useForecast";
import type { SimulationResult } from "../types/contracts";

interface Props {
  forecast: Forecast;
  hour: number | null; // null = each zone's peak
  setHour: (h: number | null) => void;
  zone: string | null; // full id, B01-W01-R1C4; null = the zone that crosses first
}

export const WEATHER: Record<string, [string, string]> = {
  forecast: ["Open-Meteo forecast", "توقعات Open-Meteo"],
  forecast_cache: ["Cached forecast (offline)", "توقعات محفوظة (دون اتصال)"],
  replay: ["Real storm of 2023-01-05", "عاصفة حقيقية بتاريخ 2023-01-05"],
  synthetic: ["Synthetic storm (made up)", "عاصفة مصطنعة (افتراضية)"],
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

export const when = (sim: SimulationResult, h: number | null, i: Pick<T, "t" | "date">) => {
  if (h === null) return i.t("not in this run", "لا يتجاوز خلال المدة");
  const at = sim.times[h];
  const label = at ? i.date(at, { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  return `${i.t(`in ${h} h`, `بعد ${h} ساعة`)}${label ? ` (${label})` : ""}`;
};

export default function ForecastCard({ forecast, hour, setHour, zone }: Props) {
  const i18n = useT();
  const { t } = i18n;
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
      <section className="forecast-card" aria-label={t("Next 7 days", "الأيام السبعة القادمة")}>
        <header>
          <b>{t("Next 7 days", "الأيام السبعة القادمة")}</b>
        </header>
        {status === "running" && (
          <p className="muted">
            {t("Running the forecast on the wall as it is and with the drainage fixed…", "تشغيل التوقعات على الجدار كما هو ومع إصلاح التصريف…")}
          </p>
        )}
        {status === "failed" && (
          <p className="err">
            {error ?? t("The simulation failed.", "فشلت المحاكاة.")} <button onClick={forecast.run}>{t("Try again", "حاول مرة أخرى")}</button>
          </p>
        )}
      </section>
    );
  }

  const provenance = baseline.weather_provenance ?? (baseline.engine.startsWith("bucket_v0") ? "java" : "unknown");
  const weatherLabel = WEATHER[provenance] ? t(...WEATHER[provenance]) : t("Java model fallback (synthetic storm)", "نموذج Java الاحتياطي (عاصفة مصطنعة)");
  const a = { cross: firstCrossing(baseline, watched), above: hoursAbove(baseline, watched) };
  const b = { cross: firstCrossing(drained, watched), above: hoursAbove(drained, watched) };
  const saved = a.above - b.above;
  const coupled = baseline.coupling ?? [];
  const now = hour ?? null;

  return (
    <section className="forecast-card" aria-label={t("Next 7 days", "الأيام السبعة القادمة")}>
      <header>
        <b>{t("Next 7 days", "الأيام السبعة القادمة")}</b>
        <button className="link" onClick={forecast.run} title={t("Run again", "تشغيل مرة أخرى")}>↻</button>
      </header>
      <p className={`weather ${provenance}`}>
        <span className="tag">{weatherLabel}</span> <span className="src">{baseline.weather_source}</span>
      </p>

      <div className="play">
        <button className="round" onClick={() => setPlaying(!playing)} aria-label={playing ? t("Pause", "إيقاف") : t("Play the 7 days", "تشغيل الأيام السبعة")}>
          {playing ? "❚❚" : "▶"}
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0, hours - 1)}
          value={now ?? 0}
          onChange={(e) => setHour(Number(e.target.value))}
          aria-label={t("Forecast hour", "ساعة التوقع")}
        />
        <span className="when">{now === null ? t("peak of each zone", "ذروة كل منطقة") : `+${now} ${t("h", "س")}`}</span>
        {now !== null && (
          <button className="link" onClick={() => { setPlaying(false); setHour(null); }}>{t("peak", "الذروة")}</button>
        )}
      </div>

      <table className="whatif">
        <thead>
          <tr>
            <th>{short(watched)}</th>
            <th>{t("Crosses critical", "يتجاوز الحد الحرج")}</th>
            <th>{t("Hours above", "ساعات فوق الحد")}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{t("As it is", "كما هو")}</td>
            <td>{when(baseline, a.cross, i18n)}</td>
            <td>{a.above} {t("h", "س")}</td>
          </tr>
          <tr>
            <td>{t("Fix drainage", "إصلاح التصريف")}</td>
            <td>{when(drained, b.cross, i18n)}</td>
            <td>{b.above} {t("h", "س")}</td>
          </tr>
        </tbody>
      </table>
      <p className="verdict">
        {saved > 0
          ? t(`Fixing the drainage keeps ${short(watched)} below critical for ${saved} more hours.`, `إصلاح التصريف يبقي ${short(watched)} تحت الحد الحرج ${saved} ساعة إضافية.`)
          : a.above === 0
            ? t(`${short(watched)} stays below critical in these 7 days either way.`, `${short(watched)} يبقى تحت الحد الحرج خلال الأيام السبعة في الحالتين.`)
            : t(`Fixing the drainage does not change ${short(watched)} on this weather.`, `إصلاح التصريف لا يغير ${short(watched)} في هذا الطقس.`)}
      </p>
      {coupled.length > 0 && (
        <p className="coupled">
          {t("Approved findings counted:", "النتائج المعتمدة المحسوبة:")}{" "}
          {coupled.map((c) => `${c.damage_type.replace(/_/g, " ")} ${short(c.zone_id)} (${i18n.ar ? c.why_ar : c.why_en})`).join("; ")}
        </p>
      )}
      <p className="assumed">
        {t(
          `Model with ASSUMED parameters (${baseline.engine}), not a validated hygrothermal simulation.`,
          `نموذج بمعاملات مفترضة (${baseline.engine})، وليس محاكاة رطوبية حرارية معتمدة.`,
        )}
      </p>
    </section>
  );
}
