import { useT } from "../i18n";
import { DEMO_DURATION } from "./sensorDemo";
import type { useSensorDemo } from "./useSensorDemo";

const PHASE_LABELS: Record<string, [string, string]> = {
  storm: ["Storm: base moisture rising", "عاصفة: رطوبة القاعدة ترتفع"],
  drying: ["Storm stopped: upper wall drying, base still wet", "توقفت العاصفة: أعلى الجدار يجف والقاعدة ما زالت رطبة"],
  fault: ["S04 sensor fault", "عطل في الحساس S04"],
  crack: ["New crack: S06 stepped up", "شق جديد: قراءة S06 ارتفعت"],
  recovery: ["S04 recovered; wall drying", "عاد الحساس S04؛ الجدار يجف"],
  complete: ["Two-minute run complete", "اكتمل التشغيل لدقيقتين"],
};

const SERIES = [
  { id: "B01-S04", label: "Base S04", ar: "القاعدة S04", color: "#e0b15a" },
  { id: "B01-S05", label: "Upper S05", ar: "الأعلى S05", color: "#85b39a" },
] as const;

export default function SensorDemoPanel({ demo }: { demo: ReturnType<typeof useSensorDemo> }) {
  const { t } = useT();
  const x = (seconds: number) => 28 + (seconds / DEMO_DURATION) * 292;
  const y = (value: number) => 112 - value;
  const reading = (id: string, digits = 1) => demo.readings[id]?.value.toFixed(digits) ?? "-";

  return (
    <section className="sensor-demo" aria-label={t("Two-minute sensor simulation", "محاكاة الحساسات لدقيقتين")}>
      <div className="sensor-demo-head">
        <div>
          <strong>{t("Two-minute sensor run", "تشغيل الحساسات لدقيقتين")}</strong>
          <span>{demo.active || demo.phase === "complete" ? t(...PHASE_LABELS[demo.phase]) : t("Ready to play", "جاهز للتشغيل")}</span>
        </div>
        <time dir="ltr">{Math.floor(demo.elapsed / 60)}:{String(Math.floor(demo.elapsed % 60)).padStart(2, "0")} / 2:00</time>
      </div>
      <div className="sensor-demo-actions">
        <button className="primary" onClick={demo.start} disabled={!demo.available}>{demo.elapsed > 0 ? t("Replay", "إعادة التشغيل") : t("Play sensor run", "تشغيل الحساسات")}</button>
        {demo.elapsed > 0 && <button onClick={demo.reset}>{t("Reset demo", "إعادة ضبط العرض")}</button>}
      </div>
      {!demo.available && <p className="muted small">{t("Start the API and the sensor simulator (make sensors) to run the live feed.", "شغّل الخادم ومحاكي الحساسات (make sensors) لتشغيل البث المباشر.")}</p>}
      {demo.error && <p className="muted small" role="alert">{demo.error}</p>}
      <div className="sensor-demo-track" role="progressbar" aria-valuemin={0} aria-valuemax={DEMO_DURATION} aria-valuenow={demo.elapsed} aria-label={t("Sensor run progress", "تقدم التشغيل")}>
        <i style={{ width: `${demo.elapsed / DEMO_DURATION * 100}%` }} />
      </div>
      <svg className="sensor-demo-chart" viewBox="0 0 340 135" role="img" aria-label={t("Base and upper wall moisture over two minutes", "رطوبة القاعدة وأعلى الجدار خلال دقيقتين")}>
        {[20, 60, 100].map((v) => <g key={v}><line x1="28" x2="320" y1={y(v)} y2={y(v)} /><text x="2" y={y(v) + 4}>{v}</text></g>)}
        {SERIES.map((series) => <polyline key={series.id} fill="none" stroke={series.color} strokeWidth="2.5"
          points={demo.samples.map((sample) => `${x(sample.second)},${y(series.id === "B01-S04" ? sample.base : sample.upper)}`).join(" ")} />)}
        <line className="cursor" x1={x(demo.elapsed)} x2={x(demo.elapsed)} y1="12" y2="112" />
        <text x="27" y="130">0:00</text><text x="282" y="130">2:00</text>
      </svg>
      <div className="sensor-demo-legend">{SERIES.map((s) => <span key={s.id}><i style={{ background: s.color }} />{t(s.label, s.ar)}</span>)}</div>
      <div className="sensor-demo-values">
        <span>{t("Base", "القاعدة")} <b dir="ltr">{reading("B01-S04")} %rel</b></span>
        <span>{t("Upper", "الأعلى")} <b dir="ltr">{reading("B01-S05")} %rel</b></span>
        <span>{t("Humidity", "الرطوبة الجوية")} <b dir="ltr">{reading("B01-S03")} %RH</b></span>
        <span>{t("Temperature", "الحرارة")} <b dir="ltr">{reading("B01-S02")} °C</b></span>
        <span>{t("Crack S06", "الشق S06")} <b dir="ltr">{reading("B01-S06", 3)} mm</b></span>
        <span>{t("S04 status", "حالة S04")} <b>{statusText(demo.readings["B01-S04"]?.status ?? demo.readings["B01-S04"]?.quality, t)}</b></span>
      </div>
    </section>
  );
}

const STATUS: Record<string, [string, string]> = {
  ok: ["OK", "سليم"],
  good: ["OK", "سليم"],
  suspect: ["Suspect", "مشكوك"],
  fault: ["Fault", "عطل"],
  stale: ["Stale", "متوقف"],
  no_data: ["No data", "لا بيانات"],
};

function statusText(s: string | undefined, t: (en: string, ar: string) => string): string {
  if (!s) return "-";
  return STATUS[s] ? t(...STATUS[s]) : s;
}
