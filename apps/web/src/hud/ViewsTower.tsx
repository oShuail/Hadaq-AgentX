// Bottom corner (owner: Omar): a small "Views" button; a click opens the six camera views, "About and sources" (what the
// model is made of, the honesty notes, the sources and the bake date) and the map attribution, a second click hides them.
import { useState } from "react";

import { useT } from "../i18n";
import { type TwinStats, VIEWS, type ViewId } from "../twin3d/Twin";

interface Props {
  view: ViewId | null;
  onView: (v: ViewId) => void;
  stats: TwinStats | null;
}

export default function ViewsTower({ view, onView, stats }: Props) {
  const { t, date } = useT();
  const [about, setAbout] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <div className="tower tower-bl">
      {shown && about && (
        <div className="about-pop" role="dialog" aria-label={t("About and sources", "عن النموذج والمصادر")}>
          <div className="about-head">
            <strong>{t("About this model", "عن هذا النموذج")}</strong>
            <button className="x" aria-label={t("Close", "إغلاق")} onClick={() => setAbout(false)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          {stats && (
            <dl className="facts">
              {stats.model.map((m) => (
                <div key={m.label}>
                  <dt>{m.label}</dt>
                  <dd>{m.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="about">
            {t(
              "Context model of Diriyah built from open data. Heights are estimates, the ruins filled into At-Turaif are illustrative, and visitors and cars are simulated. Qasr Salwa (B01) is an AI-generated model at a placeholder spot with live, partly simulated sensors.",
              "نموذج سياقي للدرعية مبني من بيانات مفتوحة. الارتفاعات تقديرية، والأطلال داخل الطريف توضيحية، والزوار والسيارات محاكاة. قصر سلوى (B01) نموذج مولّد بالذكاء الاصطناعي في موقع مؤقت، وحساساته مباشرة وبعضها محاكاة.",
            )}
          </p>
          {stats && (
            <p className="about small">
              {stats.sources.join(" · ")}
              <br />
              {t("Data baked", "تاريخ تجهيز البيانات")} {date(stats.generated, { dateStyle: "medium" })}
            </p>
          )}
        </div>
      )}
      {shown && (
        <div className="tower-body" id="views-panel">
          <div className="tower-head">
            <span>{t("Views", "المناظر")}</span>
            <button className="link" aria-expanded={about} onClick={() => setAbout((a) => !a)}>
              {t("About and sources", "عن النموذج والمصادر")}
            </button>
          </div>
          <div className="hud-views" role="group" aria-label={t("Camera views", "مناظر الكاميرا")}>
            {VIEWS.map((v) => (
              <button key={v.id} aria-pressed={view === v.id} className={view === v.id ? "on" : ""} onClick={() => onView(v.id)}>
                {t(v.label, v.ar)}
              </button>
            ))}
          </div>
          <p className="hud-fine">
            © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> · Microsoft footprints · Esri imagery · AWS terrain
          </p>
        </div>
      )}
      <button
        className={`views-toggle${shown ? " open" : ""}`}
        aria-expanded={shown}
        aria-controls="views-panel"
        title={shown ? t("Hide the views", "إخفاء المناظر") : t("Views and sources", "المناظر والمصادر")}
        onClick={() => {
          setShown((v) => !v);
          setAbout(false);
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
        <span>{t("Views", "المناظر")}</span>
        <svg className="chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 15l6-6 6 6" />
        </svg>
      </button>
    </div>
  );
}
