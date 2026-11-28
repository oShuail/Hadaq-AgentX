// The Simulation tab (owner: Omar): pick a weather disaster, run it on Qasr Salwa's wall, and see which zones need
// attention first. The wall on the map takes the run's colours (and boxes on the critical zones) while this tab is
// open; the play bar moves through the hours. With "compare" the same weather runs again with the drainage fixed.
// Running a simulation needs no approval (approval policy: run_simulation is automatic); acting on it does.
import { CORE_URL } from "../config";
import { useT } from "../i18n";
import { zoneWords } from "../names";
import { CRITICAL_HOURS, DISASTERS, type DisasterSim, type ZoneLevel } from "../state/useDisasterSim";
import { moistureColor } from "../twin/colors";
import { WEATHER, when } from "./ForecastCard";

const short = (zone: string) => zone.split("-").pop() ?? zone;

const LEVEL: Record<ZoneLevel, { en: string; ar: string; color: string }> = {
  critical: { en: `critical for ${CRITICAL_HOURS} h or more`, ar: `حرج ${CRITICAL_HOURS} ساعة أو أكثر`, color: "#C07A7A" },
  warning: { en: "touches critical", ar: "يلامس الحد الحرج", color: "#C9A24D" },
  ok: { en: "stays below", ar: "تحت الحد", color: "#6B9E78" },
};

interface Props {
  sim: DisasterSim;
  selectedZone: string | null;
  onZone: (zoneId: string) => void;
}

export default function SimulationPanel({ sim, selectedZone, onZone }: Props) {
  const i18n = useT();
  const { t, ar } = i18n;
  const { result, drained, ranked, status } = sim;
  const chosen = DISASTERS.find((d) => d.id === sim.scenarioId) ?? DISASTERS[0];
  const critical = ranked.filter((z) => z.level === "critical");
  const warning = ranked.filter((z) => z.level === "warning");
  const hours = result?.times.length ?? 0;
  const provenance = result ? (result.weather_provenance ?? (result.engine.startsWith("bucket_v0") ? "java" : "unknown")) : null;
  const weatherLabel = provenance && WEATHER[provenance] ? t(...WEATHER[provenance]) : t("Java model fallback", "نموذج Java الاحتياطي");
  const baseRow = critical.filter((z) => /R1C\d+$/.test(z.zoneId)).length;
  const saved = drained ? ranked.reduce((acc, z) => acc + Math.max(0, z.hoursAbove - (z.drainedHoursAbove ?? 0)), 0) : 0;

  return (
    <div className="simpanel">
      <p className="muted small">
        {t(
          "Run a weather disaster on Qasr Salwa's main wall (W01) and see which zones need attention first. The wall on the map follows the run.",
          "شغّل كارثة طقس على الجدار الرئيسي لقصر سلوى (W01) وشوف أي المناطق تحتاج الاهتمام أولاً. الجدار على الخريطة يتلون حسب النتيجة.",
        )}
      </p>

      <fieldset className="sim-choices" disabled={status === "running"}>
        <legend>{t("Scenario", "السيناريو")}</legend>
        {DISASTERS.map((d) => (
          <label key={d.id} className={`sim-choice${sim.scenarioId === d.id ? " on" : ""}`}>
            <input type="radio" name="disaster" checked={sim.scenarioId === d.id} onChange={() => sim.setScenarioId(d.id)} />
            <span>
              <b>{t(d.en, d.ar)}</b>
              {sim.scenarioId === d.id && <small>{t(d.whatEn, d.whatAr)}</small>}
            </span>
          </label>
        ))}
        <label className="sim-compare">
          <input type="checkbox" checked={sim.compare} onChange={(e) => sim.setCompare(e.target.checked)} />
          {t("Also run it with the drainage fixed (what prevention buys)", "شغّلها كذلك مع إصلاح التصريف (وش تكسب الوقاية)")}
        </label>
        <button className="primary sim-run" onClick={sim.run}>
          {status === "running" ? t("Running…", "جاري التشغيل…") : t(`Run: ${chosen.en}`, `تشغيل: ${chosen.ar}`)}
        </button>
      </fieldset>

      {status === "failed" && (
        <p className="err">
          {sim.error ?? t("The simulation failed.", "فشلت المحاكاة.")}{" "}
          {t("Is the core API running at", "هل الخادم الأساسي يعمل على")} <span dir="ltr">{CORE_URL}</span>?
        </p>
      )}

      {status === "done" && result && (
        <>
          <p className={`weather ${provenance}`}>
            <span className="tag">{weatherLabel}</span> <span className="src" dir="auto">{result.weather_source}</span>
          </p>

          <div className="sim-verdict">
            {critical.length ? (
              <p>
                <b>
                  {t(
                    `${critical.length} of ${ranked.length} zones stay above the critical moisture for ${CRITICAL_HOURS} h or more`,
                    `${critical.length} من ${ranked.length} منطقة تبقى فوق حد الرطوبة الحرج ${CRITICAL_HOURS} ساعة أو أكثر`,
                  )}
                </b>
                {" · "}
                {t(
                  `worst ${short(critical[0].zoneId)}: ${critical[0].hoursAbove} h, from ${when(result, critical[0].firstCritical, i18n).split(" (")[0]}`,
                  `أسوأها ${short(critical[0].zoneId)}: ${critical[0].hoursAbove} ساعة، تبدأ ${when(result, critical[0].firstCritical, i18n).split(" (")[0]}`,
                )}
                {baseRow > 0 && <> · {t(`${baseRow} of them on the base row`, `${baseRow} منها في صف القاعدة`)}</>}
                {warning.length > 0 && <> · {t(`${warning.length} more touch it`, `و${warning.length} تلامسه`)}</>}
              </p>
            ) : (
              <p>
                <b>{t("No zone stays above the critical moisture for long in this run.", "لا توجد منطقة تبقى فوق الحد الحرج طويلاً في هذا التشغيل.")}</b>
                {warning.length > 0 && <> {t(`${warning.length} touch it.`, `${warning.length} تلامسه.`)}</>}
              </p>
            )}
            {drained && (
              <p className="muted">
                {saved > 0
                  ? t(
                      `Fixing the drainage removes ${saved} zone-hours above critical.`,
                      `إصلاح التصريف يزيل ${saved} ساعة-منطقة فوق الحد الحرج.`,
                    )
                  : t("Fixing the drainage does not change this run.", "إصلاح التصريف لا يغير هذا التشغيل.")}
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
            <span className="when">{sim.hour === null ? t("peak of each zone", "ذروة كل منطقة") : `+${sim.hour} ${t("h", "س")}`}</span>
            {sim.hour !== null && (
              <button className="link" onClick={() => sim.setHour(null)}>
                {t("peak", "الذروة")}
              </button>
            )}
          </div>

          <h3>{t("Zones that need attention", "المناطق التي تحتاج الاهتمام")}</h3>
          <ol className="sim-zones">
            {ranked.slice(0, 10).map((z) => {
              const value = sim.hour === null ? z.peak : (result.zones[z.zoneId]?.[sim.hour] ?? 0);
              return (
                <li key={z.zoneId}>
                  <button className={selectedZone === z.zoneId ? "on" : ""} onClick={() => onZone(z.zoneId)} title={zoneWords(z.zoneId, ar)}>
                    <i className="sw" style={{ background: moistureColor(value) }} />
                    <span className="z">{short(z.zoneId)}</span>
                    <span className="lvl" style={{ color: LEVEL[z.level].color }}>
                      {t(LEVEL[z.level].en, LEVEL[z.level].ar)}
                    </span>
                    <span className="nums">
                      {z.firstCritical !== null ? when(result, z.firstCritical, i18n).split(" (")[0] : "—"} ·{" "}
                      {t(`${z.hoursAbove} h above`, `${z.hoursAbove} س فوق الحد`)}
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
              "Click a zone to see it on the wall. Acting on a result (a field check, temporary protection, fixing the drainage) goes to the Approvals tab: the engineer and the site manager decide.",
              "اضغط على منطقة لتشوفها على الجدار. أي إجراء بناءً على النتيجة (فحص ميداني، حماية مؤقتة، إصلاح التصريف) يروح لتبويب الموافقات: القرار للمهندس ومدير الموقع.",
            )}
          </p>
          <p className="assumed">
            {t(
              `Moisture model with ASSUMED parameters (${result.engine}) and an assumed ${CRITICAL_HOURS} h rule: it ranks zones; it does not predict a collapse. Approved findings make their zones worse (coupling). Earthquakes and heat are not modelled.`,
              `نموذج رطوبة بمعاملات مفترضة (${result.engine}) وقاعدة ${CRITICAL_HOURS} ساعة مفترضة: يرتب المناطق ولا يتنبأ بالانهيار. النتائج المعتمدة تزيد خطورة مناطقها. الزلازل والحرارة غير مشمولة.`,
            )}
          </p>
        </>
      )}
    </div>
  );
}
