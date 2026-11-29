// The Simulation tab (owner: Omar). Top: next week's real weather at At-Turaif (Open-Meteo) and a button that runs it on
// the wall. Then the three hazards (rain, sand storm, heat) at a chosen strength, and a box to type any other event in
// Arabic or English. The wall on the map takes the run's colours (boxes on the critical zones) while this tab is open;
// the play bar moves through the hours. Running a simulation needs no approval; acting on it does (Approvals tab).
import { type FormEvent, useEffect, useState } from "react";

import { useT } from "../i18n";
import { zoneWords } from "../names";
import { type Hazard, HAZARD_NAMES, INTENSITY_NAMES, type Intensity, PRESETS, describe, loadColor, parseRequest } from "../sim/hazards";
import { SKY_NAMES, type Sky, type WeatherDay, skyOf } from "../sim/weather";
import { type DisasterSim, STAGES, type ZoneLevel, type ZoneOutcome } from "../state/useDisasterSim";
import { knownDamage } from "../chat/localAgent";
import { fixFor } from "../sim/fixes";
import { zonePlace } from "../panel/ZoneCard";
import { moistureColor } from "../twin/colors";
import registry from "../../../../contracts/building_b01.json";

const WALL = registry.walls[0];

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

export default function SimulationPanel(props: Props) {
  const { status } = props.sim;
  if (status === "running" || status === "done") return <RunView {...props} />;
  return <SetupView {...props} />;
}

function SetupView({ sim }: Props) {
  const { t, ar, date } = useT();
  const { status } = sim;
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
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ the run view

const ROW_NAMES: Record<number, [string, string]> = {
  1: ["the base", "القاعدة"],
  2: ["the lower part", "الجزء السفلي"],
  3: ["the upper part", "الجزء العلوي"],
  4: ["the top (parapet)", "أعلى الجدار"],
};

const WHAT_IT_DOES: Record<Hazard, [string, string]> = {
  rain: ["water soaks the mud and weakens it", "الماء يتشرّبه الطين فيضعف"],
  sand: ["blown sand wears the surface away", "الرمل يحتّ سطح الجدار"],
  heat: ["sun and heat open the cracks", "الشمس والحرارة توسّع الشقوق"],
};

const arHours = (h: number) => (h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${h} ساعات` : `${h} ساعة`);
const rc = (zone: string) => {
  const m = zone.match(/R(\d+)C(\d+)$/);
  return m ? { r: Number(m[1]), c: Number(m[2]) } : { r: 0, c: 0 };
};

function RunView({ sim, selectedZone, onZone }: Props) {
  const { t, ar, date } = useT();
  const { result, drained, ranked, status, info, live } = sim;
  const [all, setAll] = useState(false);
  const [fixZone, setFixZone] = useState<string | null>(null);
  const pick = (zoneId: string) => {
    setFixZone((z) => (z === zoneId ? null : zoneId));
    onZone(zoneId);
  };
  const [playing, setPlaying] = useState(false);
  const hours = result?.times.length ?? 0;

  // the run plays once by itself when it finishes, then settles on each zone's peak
  useEffect(() => {
    if (status === "done" && result) setPlaying(true);
    setAll(false);
    setFixZone(null);
  }, [status, result]);
  useEffect(() => {
    if (!playing || !hours) return;
    const step = Math.max(1, Math.round(hours / 120));
    let h = 0;
    sim.setHour(0);
    const id = window.setInterval(() => {
      h += step;
      if (h >= hours) {
        window.clearInterval(id);
        setPlaying(false);
        sim.setHour(null);
      } else sim.setHour(h);
    }, 50);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, hours]);

  const hz = info?.hazard ?? live?.hazard ?? "rain";
  const loadingIcon = live?.fromForecast ? null : hz;

  if (status === "running" || !result || !info) {
    const total = (WALL.rows ?? 4) * (WALL.cols ?? 8);
    const steps: [string, string][] = [
      live?.fromForecast ? ["Fetching next week's weather", "جلب توقعات الطقس للأسبوع"] : [`Setting up the ${HAZARD_NAMES[hz][0].toLowerCase()}`, `تجهيز سيناريو ${HAZARD_NAMES[hz][1]}`],
      [`Running the model on ${total} wall zones`, `تشغيل النموذج على ${total} منطقة من الجدار`],
      ["Ranking the zones by risk", "ترتيب المناطق حسب الخطر"],
    ];
    return (
      <div className="simpanel">
        <section className={`sim-load ${hz}`} aria-live="polite">
          <div className="sim-load-icon">{loadingIcon ? <HazardIcon hazard={loadingIcon} /> : <SkyIcon sky="cloud" />}</div>
          <b>
            {live?.fromForecast
              ? t("Simulating next week's weather", "جاري محاكاة طقس الأسبوع القادم")
              : t(`Simulating: ${HAZARD_NAMES[hz][0]}`, `جاري محاكاة: ${HAZARD_NAMES[hz][1]}`)}
          </b>
          <div className="sim-bar">
            <i style={{ width: `${((sim.stage + 1) / STAGES) * 100}%` }} />
          </div>
          <ol className="sim-steps">
            {steps.map((x, i) => (
              <li key={x[0]} className={i < sim.stage ? "done" : i === sim.stage ? "now" : ""}>
                <span className="dot" aria-hidden="true">
                  {i < sim.stage ? "✓" : ""}
                </span>
                {t(...x)}
              </li>
            ))}
          </ol>
        </section>
      </div>
    );
  }

  const critical = ranked.filter((z) => z.level === "critical");
  const warning = ranked.filter((z) => z.level === "warning");
  const safe = ranked.length - critical.length - warning.length;
  const atRisk = critical.length + warning.length;
  // what fixing the drainage buys: the total time zones spend past the limit, before and after
  const riskHours = ranked.reduce((acc, z) => acc + z.hoursAbove, 0);
  const fixedHours = drained ? ranked.reduce((acc, z) => acc + (z.drainedHoursAbove ?? 0), 0) : null;
  const cut = fixedHours !== null && riskHours > 0 ? Math.round((1 - fixedHours / riskHours) * 100) : 0;
  const level = new Map(ranked.map((z) => [z.zoneId, z.level]));
  const cells = Object.keys(result.zones).map((id) => ({ id, ...rc(id) }));
  const rows = Math.max(...cells.map((x) => x.r));
  const cols = Math.max(...cells.map((x) => x.c));
  const valueAt = (zone: string) => (sim.hour === null ? (result.summary[zone]?.peak_moisture ?? 0) : (result.zones[zone]?.[sim.hour] ?? 0));

  // which part of the wall takes it worst: the row with the most zones in trouble
  const byRow = new Map<number, number>();
  for (const z of [...critical, ...warning]) byRow.set(rc(z.zoneId).r, (byRow.get(rc(z.zoneId).r) ?? 0) + (z.level === "critical" ? 2 : 1));
  const worstRow = [...byRow.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const worst = ranked[0];
  const sentence = critical.length
    ? ar
      ? `أكثر جزء يتضرر: ${ROW_NAMES[worstRow]?.[1] ?? "الجدار"}. أسوأ منطقة ${short(worst.zoneId)} تبقى فوق الحد ${arHours(worst.hoursAbove)}.`
      : `Worst hit: ${ROW_NAMES[worstRow]?.[0] ?? "the wall"}. The worst zone, ${short(worst.zoneId)}, stays past the limit for ${worst.hoursAbove} h.`
    : warning.length
      ? t(`No zone goes critical; ${warning.length} come close to the limit.`, `ما فيه منطقة حرجة، لكن ${warning.length} تقترب من الحد.`)
      : t("The wall comes through this safely.", "الجدار يتحمّل هذي الحالة بأمان.");

  const when =
    sim.hour === null
      ? t("Showing the peak", "يعرض الذروة")
      : date(result.times[sim.hour], { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const list = (all ? [...critical, ...warning] : [...critical, ...warning].slice(0, 3));

  return (
    <div className="simpanel">
      <button className="sim-back" onClick={sim.reset}>
        <span aria-hidden="true">{ar ? "→" : "←"}</span> {t("New simulation", "محاكاة جديدة")}
      </button>

      <section className={`sim-res ${hz}`}>
        <div className="sim-res-head">
          <HazardIcon hazard={hz} />
          <div>
            <b>{info.fromForecast ? t("Next week's weather", "طقس الأسبوع القادم") : t(...HAZARD_NAMES[hz])}</b>
            <small>{info.fromForecast ? (atRisk === 0 ? t("A calm week for the wall", "أسبوع هادئ على الجدار") : t(`Biggest risk: ${HAZARD_NAMES[hz][0].toLowerCase()}`, `الخطر الأكبر: ${HAZARD_NAMES[hz][1]}`)) : t(info.titleEn, info.titleAr).split(ar ? "، " : ", ").slice(1).join(ar ? "، " : ", ")}</small>
          </div>
        </div>

        <div className="sim-big">
          <div className={`sim-num ${critical.length ? "bad" : warning.length ? "warn" : "good"}`}>
            <b dir="ltr">
              {atRisk}
              <small>/{ranked.length}</small>
            </b>
            <span>{t("zones at risk", "منطقة في خطر")}</span>
          </div>
          <div className="sim-wall" dir="ltr" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} aria-label={t("The wall, zone by zone", "الجدار منطقة منطقة")}>
            {Array.from({ length: rows }, (_, i) => rows - i).flatMap((r) =>
              Array.from({ length: cols }, (_, j) => j + 1).map((c) => {
                const id = cells.find((x) => x.r === r && x.c === c)?.id;
                if (!id) return <i key={`${r}-${c}`} />;
                const lv = level.get(id) ?? "ok";
                return (
                  <button
                    key={id}
                    className={`${lv}${selectedZone === id ? " on" : ""}`}
                    style={{ background: loadColor(hz, valueAt(id), moistureColor) }}
                    title={`${short(id)} · ${zoneWords(id, ar)}`}
                    onClick={() => pick(id)}
                  />
                );
              }),
            )}
            <span className="sim-wall-cap">{t("top", "أعلى")}</span>
            <span className="sim-wall-base">{t("base", "القاعدة")}</span>
          </div>
        </div>

        <p className="sim-say">{sentence}</p>
        {atRisk > 0 && <p className="sim-why">{t(...WHAT_IT_DOES[hz])}</p>}

        <div className="sim-legend">
          <span><i style={{ background: LEVEL.critical.color }} />{t("critical", "حرجة")} <b>{critical.length}</b></span>
          <span><i style={{ background: LEVEL.warning.color }} />{t("near the limit", "قريبة من الحد")} <b>{warning.length}</b></span>
          <span><i style={{ background: LEVEL.ok.color }} />{t("safe", "آمنة")} <b>{safe}</b></span>
        </div>

        {fixedHours !== null && riskHours > 0 && (
          <div className="sim-fix">
            <div className="sim-fix-title">
              {t("If we fix the drainage", "لو أصلحنا التصريف")}
              {cut > 0 && <b dir="ltr">−{cut}%</b>}
            </div>
            <div className="sim-fix-row">
              <span>{t("as it is", "الوضع الحالي")}</span>
              <div className="sim-fix-bar"><i className="bad" style={{ width: "100%" }} /></div>
            </div>
            <div className="sim-fix-row">
              <span>{t("fixed", "بعد الإصلاح")}</span>
              <div className="sim-fix-bar"><i className="good" style={{ width: `${(fixedHours / riskHours) * 100}%` }} /></div>
            </div>
            <small>
              {cut > 0
                ? t(`The wall spends ${cut}% less time past the limit.`, `الجدار يقضي وقت أقل بـ ${cut}% فوق الحد.`)
                : t("No change for this event.", "ما يفرق في هذي الحالة.")}
            </small>
          </div>
        )}

        <div className="sim-play">
          <button className="sim-playbtn" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t("Pause", "إيقاف") : t("Play the event", "شغّل الحدث")}>
            {playing ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5v14l12-7z" /></svg>
            )}
          </button>
          <input
            type="range"
            min={0}
            max={Math.max(0, hours - 1)}
            value={sim.hour ?? hours - 1}
            onChange={(e) => {
              setPlaying(false);
              sim.setHour(Number(e.target.value));
            }}
            aria-label={t("Hour of the event", "ساعة الحدث")}
          />
          <span className="when">{when}</span>
        </div>

        {list.length > 0 && (
          <>
            <div className="sim-top-title">{all ? t("All zones at risk", "كل المناطق في خطر") : t("Check first", "افحص أولاً")}</div>
            <div className="sim-chips">
              {list.map((z) => (
                <button
                  key={z.zoneId}
                  className={`sim-chip ${z.level}${fixZone === z.zoneId ? " on" : ""}`}
                  onClick={() => pick(z.zoneId)}
                  aria-expanded={fixZone === z.zoneId}
                  title={t("What to do here", "وش نسوي هنا")}
                >
                  <i style={{ background: LEVEL[z.level].color }} />
                  <b dir="ltr">{short(z.zoneId)}</b>
                  <span>{z.hoursAbove > 0 ? t(`${z.hoursAbove} h`, `${z.hoursAbove} س`) : t("close", "قريبة")}</span>
                </button>
              ))}
            </div>
            {atRisk > 3 && (
              <button className="linkish sim-all" onClick={() => setAll((a) => !a)}>
                {all ? t("Show less", "عرض أقل") : t(`Show all ${atRisk}`, `عرض الكل (${atRisk})`)}
              </button>
            )}
            {!fixZone && <p className="sim-hint">{t("Tap a zone to see what to do", "اضغط على منطقة تشوف وش تسوي")}</p>}
          </>
        )}
        {fixZone && (
          <FixCard
            zoneId={fixZone}
            hazard={hz}
            outcome={ranked.find((z) => z.zoneId === fixZone)}
            rows={rows}
            damage={sim.damaged[fixZone] ?? FALLBACK_DAMAGE[short(fixZone)]}
            onClose={() => setFixZone(null)}
          />
        )}
      </section>
    </div>
  );
}

const FALLBACK_DAMAGE = knownDamage();

/** What to do about one zone: where it is, how long it stays past the limit, then a few numbered steps. */
function FixCard({ zoneId, hazard, outcome, rows, damage, onClose }: { zoneId: string; hazard: Hazard; outcome?: ZoneOutcome; rows: number; damage?: string; onClose: () => void }) {
  const { t, ar } = useT();
  const fix = fixFor(hazard, zoneId, rows, damage, ar);
  const lv = outcome?.level ?? "ok";
  return (
    <div className="sim-fixcard" style={{ ["--lv" as string]: LEVEL[lv].color }}>
      <div className="sfc-head">
        <b dir="ltr">{short(zoneId)}</b>
        <span className="muted">{zonePlace(zoneId, ar)}</span>
        <span className="sfc-lv">{t(LEVEL[lv].en, LEVEL[lv].ar)}</span>
        <button className="sfc-x" onClick={onClose} aria-label={t("Close", "إغلاق")}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <p className="sfc-why">
        {outcome && outcome.hoursAbove > 0
          ? t(`Past the limit for ${outcome.hoursAbove} h`, `تبقى فوق الحد ${outcome.hoursAbove} ساعة`)
          : t("Close to the limit", "قريبة من الحد")}
        {fix.damageName && <> · {t("damage already here:", "فيها تلف:")} {fix.damageName}</>}
      </p>
      <div className="sfc-title">{t("What to do", "وش نسوي")}</div>
      <ol className="sfc-steps">
        {fix.steps.map((step, i) => (
          <li key={i}>
            <span className="n">{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {fix.materials.length > 0 && (
        <div className="sfc-mat">
          {fix.materials.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      )}
      {fix.engineer && <p className="sfc-eng">{t("Refer to a structural engineer first.", "يُحال لمهندس إنشائي أولاً.")}</p>}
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
