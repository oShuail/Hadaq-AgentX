// Next week's weather at At-Turaif (owner: Omar), straight from Open-Meteo in the browser (no key): the daily outlook for
// the Simulation tab and the hourly series the hazard models run on. The last good answer is kept in localStorage and
// used when the network is down; with nothing kept yet, a typical week for the season stands in.
import { SITE } from "../config";

export interface WeatherDay {
  date: string; // YYYY-MM-DD
  code: number; // WMO weather code
  tMax: number;
  tMin: number;
  rain: number; // mm
  windMax: number; // m/s
  gustMax: number; // m/s
  dustMax: number | null; // µg/m³
}

export interface WeatherHours {
  times: string[];
  temp: number[]; // °C
  rain: number[]; // mm in the hour
  wind: number[]; // m/s
  windDir: number[]; // degrees the wind comes FROM
  dust: number[]; // µg/m³ (0 when unknown)
}

export interface Week {
  days: WeatherDay[];
  hours: WeatherHours;
  fetchedAt: string;
  source: string;
}

const KEY = "hadaq.week.v1";
const FORECAST =
  `https://api.open-meteo.com/v1/forecast?latitude=${SITE.lat}&longitude=${SITE.lon}` +
  "&hourly=temperature_2m,precipitation,wind_speed_10m,wind_direction_10m" +
  "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max" +
  "&wind_speed_unit=ms&timezone=Asia%2FRiyadh&forecast_days=7";
const AIR = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${SITE.lat}&longitude=${SITE.lon}&hourly=dust&timezone=Asia%2FRiyadh&forecast_days=7`;

interface ForecastJson {
  hourly: { time: string[]; temperature_2m: number[]; precipitation: number[]; wind_speed_10m: number[]; wind_direction_10m: number[] };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    wind_speed_10m_max: number[];
    wind_gusts_10m_max: number[];
  };
}

const num = (x: number | null | undefined, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x : d);

async function fromNetwork(): Promise<Week> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(FORECAST, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`forecast ${res.status}`);
    const f = (await res.json()) as ForecastJson;
    // dust is a bonus: the week still works without it
    let dust: Record<string, number> = {};
    try {
      const a = await fetch(AIR, { signal: ctrl.signal });
      if (a.ok) {
        const j = (await a.json()) as { hourly: { time: string[]; dust: (number | null)[] } };
        dust = Object.fromEntries(j.hourly.time.map((t, i) => [t, num(j.hourly.dust[i])]));
      }
    } catch {
      dust = {};
    }
    const hours: WeatherHours = {
      times: f.hourly.time,
      temp: f.hourly.temperature_2m.map((v) => num(v, 25)),
      rain: f.hourly.precipitation.map((v) => num(v)),
      wind: f.hourly.wind_speed_10m.map((v) => num(v)),
      windDir: f.hourly.wind_direction_10m.map((v) => num(v, 315)),
      dust: f.hourly.time.map((t) => dust[t] ?? 0),
    };
    const days: WeatherDay[] = f.daily.time.map((date, i) => {
      const dayDust = hours.times.map((t, k) => (t.startsWith(date) ? hours.dust[k] : 0));
      const dmax = Math.max(0, ...dayDust);
      return {
        date,
        code: num(f.daily.weather_code[i]),
        tMax: num(f.daily.temperature_2m_max[i]),
        tMin: num(f.daily.temperature_2m_min[i]),
        rain: num(f.daily.precipitation_sum[i]),
        windMax: num(f.daily.wind_speed_10m_max[i]),
        gustMax: num(f.daily.wind_gusts_10m_max[i]),
        dustMax: Object.keys(dust).length ? dmax : null,
      };
    });
    return { days, hours, fetchedAt: new Date().toISOString(), source: "Open-Meteo" };
  } finally {
    window.clearTimeout(timer);
  }
}

/** A typical week for the date (Riyadh climate by month), used only when nothing has ever been fetched. */
function typicalWeek(): Week {
  // monthly mean max / min (°C) for Riyadh
  const MAX = [21, 24, 28, 33, 40, 43, 44, 44, 41, 35, 28, 23];
  const MIN = [9, 11, 15, 20, 26, 28, 30, 29, 26, 21, 15, 10];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days: WeatherDay[] = [];
  const hours: WeatherHours = { times: [], temp: [], rain: [], wind: [], windDir: [], dust: [] };
  for (let d = 0; d < 7; d++) {
    const day = new Date(start.getTime() + d * 86_400_000);
    const m = day.getMonth();
    const wobble = Math.sin(d * 1.7) * 1.5;
    const tMax = Math.round((MAX[m] + wobble) * 10) / 10;
    const tMin = Math.round((MIN[m] + wobble * 0.6) * 10) / 10;
    const windy = d === 3;
    days.push({ date: day.toISOString().slice(0, 10), code: d === 2 ? 2 : 0, tMax, tMin, rain: 0, windMax: windy ? 9.5 : 5 + (d % 3), gustMax: windy ? 14 : 8 + (d % 3), dustMax: windy ? 160 : 40 });
    for (let h = 0; h < 24; h++) {
      const t = new Date(day.getTime() + h * 3_600_000);
      hours.times.push(`${t.toISOString().slice(0, 13)}:00`);
      hours.temp.push(tMin + (tMax - tMin) * Math.max(0, Math.sin(((h - 6) / 24) * 2 * Math.PI) * 0.5 + 0.5) ** 1.3);
      hours.rain.push(0);
      hours.wind.push((windy ? 7 : 3.5) + 2.5 * Math.max(0, Math.sin(((h - 9) / 24) * 2 * Math.PI)));
      hours.windDir.push(315);
      hours.dust.push(windy && h > 11 && h < 19 ? 150 : 35);
    }
  }
  return { days, hours, fetchedAt: new Date().toISOString(), source: "" };
}

let pending: Promise<Week> | null = null;

/** The coming week: the network first, then the last kept answer, then a typical week. */
export function loadWeek(force = false): Promise<Week> {
  if (pending && !force) return pending;
  pending = fromNetwork()
    .then((w) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(w));
      } catch {
        /* storage full or blocked: fine */
      }
      return w;
    })
    .catch(() => {
      try {
        const kept = localStorage.getItem(KEY);
        if (kept) return JSON.parse(kept) as Week;
      } catch {
        /* nothing kept */
      }
      return typicalWeek();
    });
  return pending;
}

export type Sky = "clear" | "cloud" | "rain" | "storm" | "fog" | "dust";

/** What the day looks like, for the icon and its name. Heavy dust beats the WMO code. */
export function skyOf(d: WeatherDay): Sky {
  if (d.dustMax !== null && d.dustMax >= 200) return "dust";
  if (d.code >= 95) return "storm";
  if ((d.code >= 51 && d.code <= 67) || (d.code >= 80 && d.code <= 82) || d.rain >= 1) return "rain";
  if (d.code === 45 || d.code === 48) return "fog";
  if (d.code >= 2) return "cloud";
  return "clear";
}

export const SKY_NAMES: Record<Sky, [string, string]> = {
  clear: ["Clear", "صافٍ"],
  cloud: ["Cloudy", "غائم"],
  rain: ["Rain", "مطر"],
  storm: ["Thunderstorm", "عاصفة رعدية"],
  fog: ["Fog", "ضباب"],
  dust: ["Dust", "غبار"],
};
