// Three weather hazards on Qasr Salwa's main wall (owner: Omar): rain (moisture), sand storm (wind-blown sand wearing
// the surface) and heat (thermal stress from sun and temperature swings). Each runs hour by hour over a weather series
// and gives every wall zone a 0..1 load per hour, in the same shape as a core simulation (SimulationResult), so the
// ranking, the play bar and the wall colours work for all three. Every parameter is ASSUMED: it ranks zones, it does
// not predict damage. Rain runs through the core's moisture model when the core is up (useDisasterSim).
import type { SimulationResult } from "../types/contracts";
import type { WeatherHours } from "./weather";

export type Hazard = "rain" | "sand" | "heat";
export type Intensity = "moderate" | "severe" | "extreme";

export interface HazardSpec {
  hazard: Hazard;
  hours: number;
  peakRain?: number; // mm/h
  windMs?: number; // m/s, sustained
  windDir?: number; // degrees the wind comes from (the facade faces 270: west)
  dust?: number; // 0..1, how much sand the wind carries
  maxTemp?: number; // °C, daily maximum
}

export const HAZARD_NAMES: Record<Hazard, [string, string]> = {
  rain: ["Rain", "مطر"],
  sand: ["Sand storm", "عاصفة رملية"],
  heat: ["Heat wave", "موجة حر"],
};

/** What the 0..1 load means for each hazard (labels in the panel). */
export const LOAD_NAMES: Record<Hazard, [string, string]> = {
  rain: ["moisture", "الرطوبة"],
  sand: ["sand wear", "التعرية بالرمال"],
  heat: ["heat stress", "الإجهاد الحراري"],
};

export const INTENSITY_NAMES: Record<Intensity, [string, string]> = {
  moderate: ["Moderate", "متوسطة"],
  severe: ["Severe", "شديدة"],
  extreme: ["Extreme", "قصوى"],
};

export const PRESETS: Record<Hazard, Record<Intensity, HazardSpec>> = {
  rain: {
    moderate: { hazard: "rain", hours: 48, peakRain: 8, windMs: 6, windDir: 270 },
    severe: { hazard: "rain", hours: 72, peakRain: 25, windMs: 12, windDir: 270 },
    extreme: { hazard: "rain", hours: 96, peakRain: 45, windMs: 16, windDir: 270 },
  },
  sand: {
    moderate: { hazard: "sand", hours: 18, windMs: 15, windDir: 300, dust: 0.6 },
    severe: { hazard: "sand", hours: 24, windMs: 18, windDir: 285, dust: 0.8 },
    extreme: { hazard: "sand", hours: 36, windMs: 22, windDir: 270, dust: 1 },
  },
  heat: {
    moderate: { hazard: "heat", hours: 72, maxTemp: 44 },
    severe: { hazard: "heat", hours: 120, maxTemp: 47 },
    extreme: { hazard: "heat", hours: 168, maxTemp: 50 },
  },
};

/** "Rain, 25 mm/h at the peak, west wind 12 m/s, 72 h" in the language asked. */
export function describe(spec: HazardSpec, ar: boolean): string {
  const parts: string[] = [ar ? HAZARD_NAMES[spec.hazard][1] : HAZARD_NAMES[spec.hazard][0]];
  if (spec.hazard === "rain" && spec.peakRain) parts.push(ar ? `ذروة ${spec.peakRain} مم/ساعة` : `${spec.peakRain} mm/h at the peak`);
  if (spec.windMs && spec.hazard !== "heat") parts.push(ar ? `رياح ${spec.windMs} م/ث` : `wind ${spec.windMs} m/s`);
  if (spec.hazard === "heat" && spec.maxTemp) parts.push(ar ? `عظمى ${spec.maxTemp}°` : `highs of ${spec.maxTemp}°C`);
  const days = spec.hours % 24 === 0 && spec.hours >= 24 ? spec.hours / 24 : null;
  const arDays = (d: number) => (d === 1 ? "يوم" : d === 2 ? "يومين" : d <= 10 ? `${d} أيام` : `${d} يوماً`);
  const arHours = (h: number) => (h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${h} ساعات` : `${h} ساعة`);
  parts.push(ar ? (days ? arDays(days) : arHours(spec.hours)) : days ? `${days} day${days === 1 ? "" : "s"}` : `${spec.hours} h`);
  return parts.join(ar ? "، " : ", ");
}

// ------------------------------------------------------------------------------------------------ weather series

/** An hourly weather series for a made-up event (starting now). */
export function seriesFor(spec: HazardSpec): WeatherHours {
  const n = Math.max(6, Math.min(240, Math.round(spec.hours)));
  const start = new Date();
  start.setMinutes(0, 0, 0);
  const s: WeatherHours = { times: [], temp: [], rain: [], wind: [], windDir: [], dust: [] };
  const maxT = spec.maxTemp ?? 30;
  for (let h = 0; h < n; h++) {
    const t = new Date(start.getTime() + h * 3_600_000);
    s.times.push(t.toISOString());
    const hod = t.getHours();
    const daily = Math.max(0, Math.sin(((hod - 6) / 24) * 2 * Math.PI)) ** 1.2; // 0 at night, 1 mid afternoon
    s.temp.push(maxT - 15 + 15 * daily);
    const x = h / n;
    // the event builds, peaks a third of the way in, then tails off; showers come and go
    const envelope = Math.exp(-(((x - 0.33) / 0.22) ** 2));
    const bursts = 0.55 + 0.45 * Math.abs(Math.sin(h * 0.9));
    s.rain.push(spec.hazard === "rain" ? +((spec.peakRain ?? 0) * envelope * bursts).toFixed(2) : 0);
    const windBase = spec.windMs ?? 4;
    s.wind.push(spec.hazard === "heat" ? 3 + 2 * daily : windBase * (0.45 + 0.55 * envelope) * (0.85 + 0.15 * Math.sin(h * 1.3)));
    s.windDir.push(spec.windDir ?? 315);
    s.dust.push(spec.hazard === "sand" ? (spec.dust ?? 0.6) * 600 * envelope : 30);
  }
  return s;
}

// ------------------------------------------------------------------------------------------------ the models

export interface WallInput {
  buildingId: string;
  wallId: string;
  rows: number;
  cols: number;
  facingDeg: number; // where the facade looks (270 = west)
  damaged: Record<string, string>; // zone id -> damage type seen there (makes the zone weaker)
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const facing = (windFrom: number, facadeDeg: number) => Math.max(0, Math.cos(((windFrom - facadeDeg) * Math.PI) / 180));

/** The hazard on the wall: 0..1 per zone per hour, the threshold, and a summary per zone. */
export function runHazard(hazard: Hazard, w: WeatherHours, wall: WallInput, opts: { drained?: boolean; label: string }): SimulationResult {
  const zones: Record<string, number[]> = {};
  const n = w.times.length;
  for (let r = 1; r <= wall.rows; r++)
    for (let c = 1; c <= wall.cols; c++) {
      const id = `${wall.buildingId}-${wall.wallId}-R${r}C${c}`;
      const dmg = wall.damaged[id];
      // small differences along the wall (corners and the middle catch more), always the same
      const along = 0.9 + 0.2 * Math.abs(Math.sin(c * 1.9 + r));
      const series: number[] = [];
      let v = hazard === "rain" ? 0.18 : 0;
      for (let h = 0; h < n; h++) {
        const exposed = facing(w.windDir[h], wall.facingDeg);
        if (hazard === "rain") {
          // base row: runoff collects there and dries slowest; top row: the parapet takes wind-driven rain
          const rowIn = r === 1 ? (opts.drained ? 0.95 : 1.7) : r === wall.rows ? 1.0 : 0.4;
          const wind = 1 + (w.wind[h] / 20) * exposed * (r / wall.rows);
          const weak = dmg === "base_erosion" || dmg === "plaster_loss" || dmg === "crack" ? 1.3 : dmg ? 1.15 : 1;
          const gain = Math.sqrt(w.rain[h]) * 0.011 * rowIn * wind * weak * along * (1 - v * 0.6);
          const dry = (0.02 + Math.max(0, w.temp[h] - 15) * 0.001) * (r === 1 ? (opts.drained ? 0.85 : 0.6) : 1);
          v = clamp(v + gain - dry * v);
        } else if (hazard === "sand") {
          // sand travels low: the base and the row above take most of it; the windward face takes it all
          const rowHit = [1, 0.72, 0.48, 0.38][Math.min(3, r - 1)] + (r === wall.rows ? 0.12 : 0);
          const carry = Math.min(1, w.dust[h] / 500);
          const force = Math.max(0, w.wind[h] - 6) / 18;
          const weak = dmg === "plaster_loss" || dmg === "base_erosion" || dmg === "parapet_loss" ? 1.45 : dmg ? 1.15 : 1;
          v = clamp(v + force ** 1.3 * carry * exposed * rowHit * weak * along * 0.16);
        } else {
          // a west facade bakes in the afternoon sun; upper rows get more sun, cracks open and close with the swing
          const hod = new Date(w.times[h]).getHours();
          const sun = hod >= 13 && hod <= 18 ? Math.sin(((hod - 12) / 7) * Math.PI) : 0;
          const surface = w.temp[h] + sun * (12 + 4 * (r / wall.rows));
          const stress = clamp((surface - 44) / 18);
          const weak = dmg === "crack" ? 1.5 : dmg ? 1.15 : 1;
          // the load builds over hot afternoons and eases overnight
          v = clamp(v * 0.93 + stress * 0.14 * weak * along);
        }
        series.push(+v.toFixed(3));
      }
      zones[id] = series;
    }
  const threshold = hazard === "rain" ? 0.6 : hazard === "sand" ? 0.42 : 0.5;
  const summary = Object.fromEntries(
    Object.entries(zones).map(([id, s]) => [
      id,
      { peak_moisture: Math.max(0, ...s), hours_above_threshold: s.filter((x) => x >= threshold).length, mean_moisture: s.reduce((a, b) => a + b, 0) / Math.max(1, s.length) },
    ]),
  );
  return {
    run_id: `local_${hazard}_${Date.now()}`,
    scenario: opts.drained ? "drainage_fixed" : "baseline",
    engine: `hadaq_${hazard}_v1`,
    provenance: "model_output" as SimulationResult["provenance"],
    times: w.times,
    zones,
    summary: summary as unknown as SimulationResult["summary"],
    threshold,
    assumptions: [`${hazard} model with ASSUMED parameters (apps/web/src/sim/hazards.ts)`],
    weather_source: opts.label,
  };
}

/** The colour of a zone for a 0..1 load (rain: the moisture palette, sand: sand to rust, heat: gold to red). */
export function loadColor(hazard: Hazard, v: number, moisture: (x: number) => string): string {
  if (hazard === "rain") return moisture(v);
  const x = clamp(v);
  const stops = hazard === "sand" ? ["#d9c3a0", "#c9a24d", "#b06a3a", "#7a3b22"] : ["#d9c3a0", "#e0b15a", "#d0703f", "#a33a2e"];
  const i = Math.min(stops.length - 2, Math.floor(x * (stops.length - 1)));
  const f = x * (stops.length - 1) - i;
  const mix = (a: string, b: string) =>
    "#" +
    [1, 3, 5]
      .map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - f) + parseInt(b.slice(k, k + 2), 16) * f).toString(16).padStart(2, "0"))
      .join("");
  return mix(stops[i], stops[i + 1]);
}

// ------------------------------------------------------------------------------------------------ typed requests

const AR_DIGITS = /[٠-٩]/g;
const WORD_NUMBERS: [RegExp, number][] = [
  [/يومين|two days/i, 48],
  [/ثلاث(ة)? (أيام|ايام)|three days/i, 72],
  [/أربع(ة)? (أيام|ايام)|four days/i, 96],
  [/خمس(ة)? (أيام|ايام)|five days/i, 120],
  [/أسبوع|اسبوع|week/i, 168],
  [/يوم كامل|يوم واحد|a day|one day/i, 24],
  [/ساعتين|two hours/i, 2],
];

export interface Parsed {
  spec: HazardSpec;
  understoodAr: string;
  understoodEn: string;
}

/** Reads a request typed in Arabic or English ("عاصفة رملية قوية يومين"، "rain 40 mm for 3 days") into a hazard. */
export function parseRequest(text: string): Parsed | null {
  const s = text.replace(AR_DIGITS, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).toLowerCase();
  const hazard: Hazard | null = /رمل|رملي|غبار|غبر|ترابي|هبوب|عجاج|sand|dust|haboob/.test(s)
    ? "sand"
    : /حر|حرار|حار|شمس|سخون|قيظ|heat|hot|temperature|sun/.test(s)
      ? "heat"
      : /مطر|أمطار|امطار|سيل|سيول|غيم|عاصف|فيضان|رعد|rain|flood|storm|shower/.test(s)
        ? "rain"
        : null;
  if (!hazard) return null;
  const strong = /قوي|شديد|عنيف|كبير|هائل|severe|strong|heavy|big/.test(s);
  const extreme = /قصوى|مدمر|كارثي|أقوى|اقوى|extreme|worst|record/.test(s);
  const light = /خفيف|بسيط|light|mild|weak/.test(s);
  const base = PRESETS[hazard][extreme ? "extreme" : strong ? "severe" : "moderate"];
  const spec: HazardSpec = { ...base };
  if (light) {
    if (spec.peakRain) spec.peakRain = 4;
    if (spec.windMs && hazard === "sand") spec.windMs = 9;
    if (spec.maxTemp) spec.maxTemp = 42;
  }
  const n = (re: RegExp) => {
    const m = s.match(re);
    return m ? Number(m[1]) : null;
  };
  if (hazard === "rain" && /سيل|سيول|فيضان|flood/.test(s) && !strong && !extreme) spec.peakRain = 30;
  const mm = n(/(\d+(?:\.\d+)?)\s*(?:مم|ملم|ملي|mm)/);
  if (mm !== null && hazard === "rain") spec.peakRain = Math.min(80, mm > 60 ? mm / 3 : mm); // a big number is a total
  const kmh = n(/(\d+(?:\.\d+)?)\s*(?:كم|km)/);
  const ms = n(/(\d+(?:\.\d+)?)\s*(?:م\/ث|م ث|m\/s|ms)/);
  if (kmh !== null) spec.windMs = Math.round((kmh / 3.6) * 10) / 10;
  if (ms !== null) spec.windMs = ms;
  const deg = n(/(\d+(?:\.\d+)?)\s*(?:درجة|درجه|°|c\b|مئوية|degree)/);
  if (deg !== null && hazard === "heat") spec.maxTemp = Math.min(60, deg);
  const hrs = n(/(\d+)\s*(?:ساعة|ساعات|ساعه|h\b|hours?)/);
  const days = n(/(\d+)\s*(?:يوم|أيام|ايام|days?)/);
  if (days !== null) spec.hours = days * 24;
  else if (hrs !== null) spec.hours = hrs;
  else for (const [re, h] of WORD_NUMBERS) if (re.test(s)) {
    spec.hours = h;
    break;
  }
  if (/شمال|north/.test(s)) spec.windDir = 0;
  if (/غرب|west/.test(s)) spec.windDir = 270;
  if (/شرق|east/.test(s)) spec.windDir = 90;
  if (/جنوب|south/.test(s)) spec.windDir = 180;
  if (/شمال غرب|شمالية غربية|north ?west/.test(s)) spec.windDir = 315;
  spec.hours = Math.max(6, Math.min(240, spec.hours));
  return { spec, understoodAr: describe(spec, true), understoodEn: describe(spec, false) };
}
