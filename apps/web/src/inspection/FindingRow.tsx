// One finding in the review list: what the agent found, why it ranks where it does, the evidence a look-alike needs,
// and the conservator's three actions: Accept, Correct (type and severity), Reject.
import { friendlyError } from "../api/errors";
import { useState } from "react";

import { CoreError, core } from "../api/core";
import type { DamageType, Finding, ReviewRequest, Severity } from "../types/contracts";
import { useT } from "../i18n";
import { CORE_DAMAGE_TYPES, ESCALATION_NAMES_AR, ESCALATION_NAMES_EN, SEVERITY_NAMES_AR, SEVERITY_NAMES_EN } from "../types/contracts";
import { DAMAGE_NAMES_EN, REVIEW_NAMES_AR, REVIEW_NAMES_EN, damageName, effectiveSeverity, effectiveType, nameAr, shortZone } from "./model";

interface Props {
  n: number;
  finding: Finding;
  selected: boolean;
  locked: boolean; // the inspection is approved: no more changes
  onSelect: () => void;
  onReviewed: (finding: Finding) => void;
}

const TYPES: DamageType[] = [...CORE_DAMAGE_TYPES, "structural_deformation", "incompatible_repair", "parapet_loss", "timber_decay", "biological_growth"];
const SEVERITIES: Severity[] = [1, 2, 3];
const CHANGE_AR: Record<string, string> = { new: "جديد", grown: "تزايد", unchanged: "دون تغيير" };

export default function FindingRow({ n, finding: f, selected, locked, onSelect, onReviewed }: Props) {
  const { t, ar } = useT();
  const sevName = (s: Severity) => (ar ? SEVERITY_NAMES_AR : SEVERITY_NAMES_EN)[s];
  const [correcting, setCorrecting] = useState(false);
  const [type, setType] = useState<DamageType>(effectiveType(f));
  const [severity, setSeverity] = useState<Severity>(effectiveSeverity(f));
  const [note, setNote] = useState(f.review.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (request: ReviewRequest) => {
    setBusy(true);
    setError(null);
    try {
      onReviewed(await core.review(f.finding_id, request));
      setCorrecting(false);
    } catch (e) {
      const status = e instanceof CoreError ? e.status : 0;
      setError(
        status === 409
          ? t("The inspection is approved; it cannot be changed", "الفحص معتمد، لا يمكن التعديل")
          : status === 403
            ? t("Only the conservation engineer can review", "المراجعة لمهندس الترميم فقط")
            : `${t("The request failed:", "ما وصل الطلب:")} ${friendlyError(e)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const correct = () => {
    const changedType = type !== f.damage_type ? type : null;
    const changedSeverity = severity !== f.severity ? severity : null;
    if (!changedType && !changedSeverity) {
      setError(t("Change the type or the severity, or choose Accept", "غيّر النوع أو الشدة، أو اختر قبول"));
      return;
    }
    send({ status: "corrected", corrected_type: changedType, corrected_severity: changedSeverity, note: note.trim() || null });
  };

  const kind = effectiveType(f);
  const sev = effectiveSeverity(f);
  const esc = f.priority?.escalation;
  const status = f.review.status;

  return (
    <article className={`frow${selected ? " on" : ""} review-${status}`} onClick={onSelect}>
      <header>
        <span className="fnum">D{n}</span>
        <div className="ftitle">
          <strong>
            {damageName(kind, ar)} <span className="muted">· {sevName(sev)}</span>
          </strong>
          <small>
            {ar ? (
              <>
                <span lang="en" dir="ltr">{DAMAGE_NAMES_EN[kind]}</span> · الشدة {sev} · {shortZone(f.zone_id)} · الثقة {Math.round(f.confidence * 100)}%
                {f.change ? ` · ${CHANGE_AR[f.change] ?? f.change}` : ""}
              </>
            ) : (
              <>
                <span lang="ar">{nameAr(kind)}</span> · severity {sev} · {shortZone(f.zone_id)} · confidence {Math.round(f.confidence * 100)}%
                {f.change ? ` · ${f.change}` : ""}
              </>
            )}
          </small>
        </div>
        {esc && <span className={`esc esc-${esc}`}>{(ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN)[esc]}</span>}
      </header>

      {status === "corrected" && (
        <p className="fcorr">
          {t("Corrected from", "صُحح من")} {damageName(f.damage_type, ar)} ({sevName(f.severity)}) {t("to", "إلى")} {damageName(kind, ar)} ({sevName(sev)})
          {f.review.note ? `: ${f.review.note}` : ""}
        </p>
      )}
      {f.priority && (
        <p className="freason">
          {ar ? f.priority.reason_ar : f.priority.reason_en ?? f.priority.reason_ar} <span className="muted">· {f.priority.score}</span>
        </p>
      )}
      {f.suspected && <p className="fflag">{t("Suspected: referred to the specialist with no treatment", "اشتباه: يحال للمختص بدون معالجة")}</p>}
      {f.lookalike && (
        <div className="flook">
          <p>{(ar ? f.lookalike.note_ar : null) ?? f.lookalike.options.join(" / ")}</p>
          <p className="muted" dir="auto">
            {t("Evidence needed:", "الأدلة المطلوبة:")} {f.lookalike.evidence_needed.join("; ")}
          </p>
        </div>
      )}

      <footer onClick={(e) => e.stopPropagation()}>
        <span className={`rstat rstat-${status}`}>{(ar ? REVIEW_NAMES_AR : REVIEW_NAMES_EN)[status]}</span>
        {!locked && !correcting && (
          <div className="ractions">
            <button className="ok" disabled={busy} onClick={() => send({ status: "accepted" })}>{t("Accept", "قبول")}</button>
            <button disabled={busy} onClick={() => setCorrecting(true)}>{t("Correct", "تصحيح")}</button>
            <button className="no" disabled={busy} onClick={() => send({ status: "rejected", note: note.trim() || null })}>{t("Reject", "رفض")}</button>
          </div>
        )}
      </footer>

      {correcting && (
        <div className="fcorrect" onClick={(e) => e.stopPropagation()}>
          <label>
            {t("Type", "النوع")}
            <select value={type} onChange={(e) => setType(e.target.value as DamageType)}>
              {TYPES.map((ty) => (
                <option key={ty} value={ty}>
                  {ar ? `${nameAr(ty)} · ${DAMAGE_NAMES_EN[ty]}` : `${DAMAGE_NAMES_EN[ty]} · ${nameAr(ty)}`}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Severity", "الشدة")}
            <select value={severity} onChange={(e) => setSeverity(Number(e.target.value) as Severity)}>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {s} · {sevName(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            {t("Note", "ملاحظة")}
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Reason for the correction (optional)", "سبب التصحيح (اختياري)")} />
          </label>
          <div className="ractions">
            <button className="ok" disabled={busy} onClick={correct}>{t("Save the correction", "حفظ التصحيح")}</button>
            <button disabled={busy} onClick={() => setCorrecting(false)}>{t("Cancel", "إلغاء")}</button>
          </div>
        </div>
      )}
      {error && <p className="ferr">{error}</p>}
    </article>
  );
}
