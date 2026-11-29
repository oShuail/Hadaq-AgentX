// The Simulation tab (owner: Omar). Top: next week's real weather at At-Turaif (Open-Meteo) and a button that runs it on
// the wall. Then the three hazards (rain, sand storm, heat) at a chosen strength, and a box to type any other event in
// Arabic or English. The wall on the map takes the run's colours (boxes on the critical zones) while this tab is open;
// the play bar moves through the hours. Running a simulation needs no approval; acting on it does (Approvals tab).
import { type FormEvent, useState } from "react";

import { useT } from "../i18n";
import { zoneWords } from "../names";
import { type Hazard, HAZARD_NAMES, INTENSITY_NAMES, type Intensity, LOAD_NAMES, PRESETS, describe, loadColor, parseRequest } from "../sim/hazards";
import { SKY_NAMES, type Sky, type WeatherDay, skyOf } from "../sim/weather";
import { type DisasterSim, type ZoneLevel } from "../state/useDisasterSim";
import { moistureColor } from "../twin/colors";

const short = (zone: string) => zone.split("-").pop() ?? zone;

const LEVEL: Record<ZoneLevel, { en: string; ar: string; color: string }> = {
  critical: { en: "critical", ar: "حرجة", color: "#C07A7A" },
  warning: { en: "touches the limit", ar: "تلامس الحد", color: "#C9A24D" },
  ok: { en: "safe", ar: "آمنة", color: "#6B9E78" },
};

const EXAMPLES: [string, string][] = [
  ["Strong sand storm for two days", "عاصفة رملية قوية يومين"],
  ["Rain 40 mm for 3 days", "مطر 40 مم لمدة 3 أيام"],
  ["Heat wave 48 degrees for a week", "موجة حر 48 درجة لمدة أسبوع"],
];

interface Props {
  sim: DisasterSim;
  selectedZone: string | null;
  onZone: (zoneId: string) => void;
}

export default function SimulationPanel({ sim, selectedZone, onZone }: Props) {
  const i18n = useT();
  const { t, ar, date } = i18n;
  const { result, drained, ranked, status, info } = sim;
  const [text, setText] = useState("");
  const [understood, setUnderstood] = useState<string | null>(null);
  const [notUnderstood, setNotUnderstood] = useState(false);
  const running = status === "running";

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const parsed = parseRequest(text);
    if (!parsed) {
      setNotUnderstood(true);
      setUnderstood(null);
      return;
    }
    setNotUnderstood(false);
    setUnderstood(ar ? parsed.understoodAr : parsed.understoodEn);
    sim.runSpec(parsed.spec);
  };

  const hz = info?.hazard ?? "rain";
  const loadName = t(...LOAD_NAMES[hz]);
  const critical = ranked.filter((z) => z.level === "critical");
  const warning = ranked.filter((z) => z.level === "warning");
  const hours = result?.times.length ?? 0;
  const saved = drained ? ranked.reduce((acc, z) => acc + Math.max(0, z.hoursAbove - (z.drainedHoursAbove ?? 0)), 0) : 0;
  const atHour = (h: number) => {
    const at = result?.times[h];
    return at ? date(at, { weekday: "short", hour: "2-digit", minute: "2-digit" }) : `+${h}`;
  };

  return (
    <div className="simpanel">
      {/* 1. next week's real weather */}
      <section className="wx">
        <div className="wx-head">
          <b>{t("Next week at At-Turaif", "توقعات الأسبوع القادم في الطريف")}</b>
          {sim.week?.source && <span className="wx-src">{sim.week.source}</span>}
        </div>
        {sim.week ? (
          <>
            <p className="wx-line">{headline(sim.week.days, ar, date)}</p>
            <div className="wx-days">
              {sim.week.days.map((d) => {
                const sky = skyOf(d);
                return (
                  <div key={d.date} className={`wx-day ${sky}`} title={t(...SKY_NAMES[sky])}>
                    <span className="wx-dn">{date(`${d.date}T12:00:00`, { weekday: "short" })}</span>
                    <SkyIcon sky={sky} />
                    <span className="wx-t">
                      <b dir="ltr">{Math.round(d.tMax)}°</b>
                      <small dir="ltr">{Math.round(d.tMin)}°</small>
                    </span>
                    {d.rain >= 0.5 ? (
                      <span className="wx-x rain" dir="ltr">{d.rain.toFixed(d.rain < 10 ? 1 : 0)} {t("mm", "مم")}</span>
                    ) : (
                      <span className="wx-x" dir="ltr">{Math.round(d.gustMax * 3.6)} {t("km/h", "كم/س")}</span>
                    )}
                  </div>
                );
              })}
            </div>
            <button className="primary sim-run" onClick={sim.runForecast} disabled={running}>
              {t("Run next week on the wall", "شغّل توقعات الأسبوع على الجدار")}
            </button>
          </>
        ) : (
          <p className="muted small">{t("Loading the forecast…", "جاري تحميل التوقعات…")}</p>
        )}
      </section>

      {/* 2. one of three hazards */}
      <section className="hz">
        <div className="hz-title">{t("Or pick a hazard", "أو اختر كارثة")}</div>
        <div className="hz-tiles" role="radiogroup" aria-label={t("Hazard", "نوع الكارثة")}>
          {(["rain", "sand", "heat"] as Hazard[]).map((h) => (
            <button key={h} role="radio" aria-checked={sim.hazard === h} className={`hz-tile ${h}${sim.hazard === h ? " on" : ""}`} onClick={() => sim.setHazard(h)} disabled={running}>
              <HazardIcon hazard={h} />
              <span>{t(...HAZARD_NAMES[h])}</span>
            </button>
          ))}
        </div>
        <div className="hz-strength" role="radiogroup" aria-label={t("Strength", "الشدة")}>
          {(["moderate", "severe", "extreme"] as Intensity[]).map((k) => (
            <button key={k} role="radio" aria-checked={sim.intensity === k} className={sim.intensity === k ? "on" : ""} onClick={() => sim.setIntensity(k)} disabled={running}>
              {t(...INTENSITY_NAMES[k])}
            </button>
          ))}
        </div>
        <p className="hz-what">{describe(PRESETS[sim.hazard][sim.intensity], ar)}</p>
        {sim.hazard === "rain" && (
          <label className="sim-compare">
            <input type="checkbox" checked={sim.compare} onChange={(e) => sim.setCompare(e.target.checked)} />
            {t("Also with the drainage fixed (what prevention buys)", "قارنها مع إصلاح التصريف (وش تكسب الوقاية)")}
          </label>
        )}
        <button className="primary sim-run" onClick={sim.runPreset} disabled={running}>
          {running ? t("Running…", "جاري التشغيل…") : t(`Run: ${HAZARD_NAMES[sim.hazard][0]}`, `شغّل: ${HAZARD_NAMES[sim.hazard][1]}`)}
        </button>
      </section>

      {/* 3. anything else, typed */}
      <form className="ask" onSubmit={submit}>
        <label className="hz-title" htmlFor="sim-ask">{t("Or type what to simulate", "أو اكتب وش تبي تحاكي")}</label>
        <div className="ask-row">
          <input
            id="sim-ask"
            dir="auto"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setNotUnderstood(false);
            }}
            placeholder={t("e.g. a strong sand storm for two days", "مثلاً: عاصفة رملية قوية لمدة يومين")}
            disabled={running}
          />
          <button type="submit" className="primary" disabled={running || !text.trim()}>
            {t("Simulate", "حاكِ")}
          </button>
        </div>
        <div className="ask-examples">
          {EXAMPLES.map((x) => (
            <button
              key={x[0]}
              type="button"
              className="linkish"
              onClick={() => {
                setText(t(...x));
                setNotUnderstood(false);
              }}
            >
              {t(...x)}
            </button>
          ))}
        </div>
        {understood && !notUnderstood && <p className="ask-ok">{t("Understood:", "فهمت:")} {understood}</p>}
        {notUnderstood && (
          <p className="ask-no">
            {t("I could not tell which hazard. Mention rain, a sand storm or heat.", "ما عرفت نوع الكارثة. اذكر مطر، أو عاصفة رملية، أو حر.")}
          </p>
        )}
      </form>

      {status === "failed" && <p className="err">{sim.error ?? t("The simulation failed.", "فشلت المحاكاة.")}</p>}

      {status === "done" && result && info && (
        <section className="sim-result">
          <div className="sim-result-head">
            <HazardIcon hazard={hz} />
            <div>
              <b>{t(info.titleEn, info.titleAr)}</b>
              {info.fromForecast && <span className="muted small"> · {t(`main risk: ${HAZARD_NAMES[hz][0].toLowerCase()}`, `الخطر الأكبر: ${HAZARD_NAMES[hz][1]}`)}</span>}
            </div>
          </div>

          <div className="sim-verdict">
            {critical.length ? (
              <p>
                <b>
                  {t(
                    `${critical.length} of ${ranked.length} zones go past the critical limit (${loadName})`,
                    `${critical.length} من ${ranked.length} منطقة تتجاوز الحد الحرج (${loadName})`,
                  )}
                </b>
                {" · "}
                {t(`worst ${short(critical[0].zoneId)}: ${critical[0].hoursAbove} h`, `أسوأها ${short(critical[0].zoneId)}: ${critical[0].hoursAbove} ساعة`)}
                {warning.length > 0 && <> · {t(`${warning.length} more touch it`, `و${warning.length} تلامسه`)}</>}
              </p>
            ) : warning.length ? (
              <p>
                <b>{t(`No zone stays critical; ${warning.length} touch the limit.`, `لا توجد منطقة حرجة؛ ${warning.length} تلامس الحد.`)}</b>
              </p>
            ) : (
              <p>
                <b>{t("The wall stays safe in this run.", "الجدار يبقى آمن في هذا التشغيل.")}</b>
              </p>
            )}
            {drained && (
              <p className="muted">
                {saved > 0
                  ? t(`Fixing the drainage removes ${saved} zone-hours above critical.`, `إصلاح التصريف يزيل ${saved} ساعة-منطقة فوق الحد الحرج.`)
                  : t("Fixing the drainage does not change this run.", "إصلاح التصريف ما يغير هذا التشغيل.")}
              </p>
            )}
          </div>

          <div className="play">
            <input
              type="range"
              min={0}
              max={Math.max(0, hours - 1)}
              value={sim.hour ?? 0}
              onChange={(e) => sim.setHour(Number(e.target.value))}
              aria-label={t("Hour of the run", "ساعة التشغيل")}
            />
            <span className="when">{sim.hour === null ? t("peak of each zone", "ذروة كل منطقة") : atHour(sim.hour)}</span>
            {sim.hour !== null && (
              <button className="link" onClick={() => sim.setHour(null)}>
                {t("peak", "الذروة")}
              </button>
            )}
          </div>

          <h3>{t("Zones that need attention", "المناطق التي تحتاج اهتمام")}</h3>
          <ol className="sim-zones">
            {ranked.slice(0, 8).map((z) => {
              const value = sim.hour === null ? z.peak : (result.zones[z.zoneId]?.[sim.hour] ?? 0);
              return (
                <li key={z.zoneId}>
                  <button className={selectedZone === z.zoneId ? "on" : ""} onClick={() => onZone(z.zoneId)} title={zoneWords(z.zoneId, ar)}>
                    <i className="sw" style={{ background: loadColor(hz, value, moistureColor) }} />
                    <span className="z" dir="ltr">{short(z.zoneId)}</span>
                    <span className="lvl" style={{ color: LEVEL[z.level].color }}>
                      {t(LEVEL[z.level].en, LEVEL[z.level].ar)}
                    </span>
                    <span className="nums">
                      {z.hoursAbove > 0 ? t(`${z.hoursAbove} h above`, `${z.hoursAbove} س فوق الحد`) : t("close to the limit", "قريبة من الحد")}
                      {z.firstCritical !== null && <> · {t("from", "من")} {atHour(z.firstCritical)}</>}
                      {z.drainedHoursAbove !== undefined && z.drainedHoursAbove !== z.hoursAbove && (
                        <> · {t(`drained ${z.drainedHoursAbove} h`, `مع التصريف ${z.drainedHoursAbove} س`)}</>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="muted small">
            {t(
              "Click a zone to see it on the wall. Acting on a result (a field check, temporary protection, fixing the drainage) goes to the Approvals tab.",
              "اضغط على منطقة لتشوفها على الجدار. أي إجراء بناءً على النتيجة (فحص ميداني، حماية مؤقتة، إصلاح التصريف) يروح لتبويب الموافقات.",
            )}
          </p>
        </section>
      )}
    </div>
  );
}

/** One sentence about the coming week: rain first, then dust and wind, then heat, else a calm week. */
function headline(days: WeatherDay[], ar: boolean, date: (d: string, o: Intl.DateTimeFormatOptions) => string): string {
  const name = (d: WeatherDay) => date(`${d.date}T12:00:00`, { weekday: "long" });
  const wet = days.filter((d) => d.rain >= 1);
  const tMax = Math.round(Math.max(...days.map((d) => d.tMax)));
  const tMin = Math.round(Math.min(...days.map((d) => d.tMin)));
  if (wet.length) {
    const top = wet.reduce((a, b) => (b.rain > a.rain ? b : a));
    const total = wet.reduce((a, d) => a + d.rain, 0);
    return ar
      ? `مطر متوقع في ${wet.length} ${wet.length === 1 ? "يوم" : "أيام"}، أغزره ${name(top)} (${top.rain.toFixed(0)} مم). المجموع ${total.toFixed(0)} مم.`
      : `Rain expected on ${wet.length} day${wet.length === 1 ? "" : "s"}, heaviest on ${name(top)} (${top.rain.toFixed(0)} mm), ${total.toFixed(0)} mm in all.`;
  }
  const dusty = days.filter((d) => (d.dustMax ?? 0) >= 200 || d.gustMax >= 14);
  if (dusty.length) {
    const top = dusty.reduce((a, b) => (b.gustMax > a.gustMax ? b : a));
    return ar
      ? `بدون مطر، لكن رياح وغبار يوم ${name(top)} (هبات حتى ${Math.round(top.gustMax * 3.6)} كم/س). الحرارة بين ${tMin}° و${tMax}°.`
      : `No rain, but wind and dust on ${name(top)} (gusts up to ${Math.round(top.gustMax * 3.6)} km/h). Temperatures ${tMin} to ${tMax}°C.`;
  }
  if (tMax >= 42) {
    return ar ? `أسبوع حار وجاف: العظمى تصل ${tMax}°، والجدار الغربي يسخن عصراً.` : `A hot, dry week: highs up to ${tMax}°C; the west wall heats up in the afternoon.`;
  }
  return ar ? `أسبوع مستقر: لا مطر متوقع، والحرارة بين ${tMin}° و${tMax}°.` : `A calm week: no rain expected, temperatures ${tMin} to ${tMax}°C.`;
}

function SkyIcon({ sky }: { sky: Sky }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  const cloud = <path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 18z" />;
  if (sky === "clear")
    return (
      <svg {...p} className="wx-i sun">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
      </svg>
    );
  if (sky === "rain")
    return (
      <svg {...p} className="wx-i rain">
        <path d="M7 15h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 15z" />
        <path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5" />
      </svg>
    );
  if (sky === "storm")
    return (
      <svg {...p} className="wx-i rain">
        <path d="M7 14h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 14z" />
        <path d="M12.5 14l-2 4h3l-2 4" />
      </svg>
    );
  if (sky === "dust")
    return (
      <svg {...p} className="wx-i dust">
        <path d="M3 8h12a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" />
      </svg>
    );
  return (
    <svg {...p} className="wx-i cloud">
      {cloud}
    </svg>
  );
}

function HazardIcon({ hazard }: { hazard: Hazard }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, className: `hz-i ${hazard}` };
  if (hazard === "rain")
    return (
      <svg {...p}>
        <path d="M7 14h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.5A3.3 3.3 0 0 0 7 14z" />
        <path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3" />
      </svg>
    );
  if (hazard === "sand")
    return (
      <svg {...p}>
        <path d="M3 7h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 17h7" />
        <circle cx="19" cy="19" r="0.6" />
        <circle cx="15" cy="20.5" r="0.6" />
      </svg>
    );
  return (
    <svg {...p}>
      <path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z" />
      <path d="M12 9v7" />
      <path d="M17.5 6h2.5M17.5 9.5h2.5" />
    </svg>
  );
}
