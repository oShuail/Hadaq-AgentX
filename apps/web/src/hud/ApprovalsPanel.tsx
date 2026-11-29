// The Approvals tab (owner: Omar): human in the loop. What waits for the person looking at the dashboard (the
// conservation engineer or the site manager), what waits for the other one, what the agent did on its own, the
// decisions so far, and the policy itself (contracts/approval_policy.json, from DGDA's answers Q4, Q7, Q11, Q14).
import { friendlyError } from "../api/errors";
import { useState } from "react";

import { CORE_URL } from "../config";
import { useT } from "../i18n";
import type { Approvals } from "../state/useApprovals";
import type { ApprovalRequest, ApproverRole } from "../types/contracts";
import { ESCALATION_NAMES_AR, ESCALATION_NAMES_EN } from "../types/contracts";

interface Props {
  approvals: Approvals;
  onOpen: (link: string) => void;
}

export default function ApprovalsPanel({ approvals, onOpen }: Props) {
  const { t, ar } = useT();
  const { policy, role, mine, others, auto, decided, online, loaded } = approvals;
  const roleName = (r: ApproverRole) => (policy ? (ar ? policy.roles[r].ar : policy.roles[r].en) : r);

  if (!loaded) return <p className="muted">{t("Loading…", "جاري التحميل…")}</p>;
  if (!online) {
    return (
      <p className="muted">
        {t("The core API is not reachable at", "الخادم الأساسي غير متاح على")} <span dir="ltr">{CORE_URL}</span>.{" "}
        {t("Approvals live there (make core).", "الموافقات محفوظة فيه (make core).")}
      </p>
    );
  }

  return (
    <div className="appr">
      <RoleSwitch approvals={approvals} />
      {policy && <p className="muted small">{ar ? policy.roles[role].duty_ar : policy.roles[role].duty_en}</p>}

      <section>
        <h3>
          {t("Waiting for your decision", "بانتظار قرارك")} <span className="count">{mine.length}</span>
        </h3>
        {mine.length === 0 && <p className="muted small">{t("Nothing waits for you.", "لا شيء بانتظارك.")}</p>}
        {mine.map((a) => (
          <Card key={a.approval_id} a={a} approvals={approvals} onOpen={onOpen} actionable roleName={roleName} />
        ))}
      </section>

      {others.length > 0 && (
        <section>
          <h3>
            {t("Waiting for someone else", "بانتظار شخص آخر")} <span className="count muted">{others.length}</span>
          </h3>
          {others.map((a) => (
            <Card key={a.approval_id} a={a} approvals={approvals} onOpen={onOpen} roleName={roleName} />
          ))}
        </section>
      )}

      {decided.length > 0 && (
        <details className="appr-group">
          <summary>
            {t("Decided", "تم القرار")} <span className="count muted">{decided.length}</span>
          </summary>
          {decided.slice(0, 12).map((a) => (
            <Card key={a.approval_id} a={a} approvals={approvals} onOpen={onOpen} roleName={roleName} compact />
          ))}
        </details>
      )}

      <details className="appr-group">
        <summary>
          {t("Done by the agent on its own", "نفّذها الوكيل تلقائياً")} <span className="count muted">{auto.length}</span>
        </summary>
        <ul className="appr-auto">
          {auto.slice(0, 20).map((a) => (
            <li key={a.approval_id}>
              <span className="act">{actionName(approvals, a.action_id, ar)}</span>
              <span>{ar ? a.title_ar : a.title_en}</span>
            </li>
          ))}
          {auto.length === 0 && <li className="muted">{t("Nothing yet.", "لا شيء بعد.")}</li>}
        </ul>
      </details>

      {policy && (
        <details className="appr-group">
          <summary>{t("Who approves what (from DGDA's answers)", "من يعتمد ماذا (من إجابات الهيئة)")}</summary>
          <p className="muted small">{ar ? policy.about_ar : policy.about_en}</p>
          <table className="appr-policy">
            <thead>
              <tr>
                <th>{t("Action", "الإجراء")}</th>
                <th>{t("Approval", "الاعتماد")}</th>
                <th>{t("Told", "يُبلَّغ")}</th>
              </tr>
            </thead>
            <tbody>
              {policy.actions.map((p) => (
                <tr key={p.id} title={ar ? p.why_ar : p.why_en}>
                  <td>
                    {ar ? p.ar : p.en}
                    <small className="muted"> · {p.source}</small>
                  </td>
                  <td>{p.approvers.length ? p.approvers.map(roleName).join(t(" then ", " ثم ")) : <span className="auto-tag">{t("automatic", "تلقائي")}</span>}</td>
                  <td>{p.notify.map(roleName).join(ar ? "، " : ", ") || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}

function actionName(approvals: Approvals, actionId: string, ar: boolean): string {
  const p = approvals.policy?.actions.find((x) => x.id === actionId);
  return p ? (ar ? p.ar : p.en) : actionId;
}

/** Who is looking at the dashboard. No real login in the hackathon: the choice is kept in this browser. */
export function RoleSwitch({ approvals }: { approvals: Approvals }) {
  const { t } = useT();
  const { role, setRole, policy } = approvals;
  const name = (r: ApproverRole, en: string, ar: string) => (policy ? t(policy.roles[r].en, policy.roles[r].ar) : t(en, ar));
  return (
    <div className="role-switch" role="group" aria-label={t("Who is using the dashboard", "من يستخدم اللوحة")}>
      <span className="muted small">{t("You are", "أنت")}</span>
      <button className={role === "conservator" ? "on" : ""} aria-pressed={role === "conservator"} onClick={() => setRole("conservator")}>
        {name("conservator", "Conservation engineer", "مهندس الترميم")}
      </button>
      <button className={role === "site_manager" ? "on" : ""} aria-pressed={role === "site_manager"} onClick={() => setRole("site_manager")}>
        {name("site_manager", "Site manager", "مدير الموقع")}
      </button>
    </div>
  );
}

function Card({
  a,
  approvals,
  onOpen,
  actionable = false,
  compact = false,
  roleName,
}: {
  a: ApprovalRequest;
  approvals: Approvals;
  onOpen: (link: string) => void;
  actionable?: boolean;
  compact?: boolean;
  roleName: (r: ApproverRole) => string;
}) {
  const { t, ar, date } = useT();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const policyAction = approvals.policy?.actions.find((p) => p.id === a.action_id);
  const onReviewPage = policyAction?.decide_on === "review_page";
  const esc = a.escalation ? (ar ? ESCALATION_NAMES_AR : ESCALATION_NAMES_EN)[a.escalation] : null;

  const decide = async (decision: "approved" | "rejected") => {
    setBusy(true);
    setError(null);
    try {
      await approvals.decide(a, decision, note);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`appr-card status-${a.status}${a.escalation ? ` esc-${a.escalation}` : ""}`}>
      <header>
        {esc && <span className={`esc esc-${a.escalation}`}>{esc}</span>}
        <span className="act">{actionName(approvals, a.action_id, ar)}</span>
        <time>{date(a.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
      </header>
      <p className="title">{ar ? a.title_ar : a.title_en}</p>
      {!compact && (ar ? a.detail_ar : a.detail_en) && <p className="muted small">{ar ? a.detail_ar : a.detail_en}</p>}
      {a.zone_ids.length > 0 && (
        <p className="zones" dir="ltr">
          {a.zone_ids.slice(0, 8).map((z) => (
            <span key={z}>{z.split("-").pop()}</span>
          ))}
        </p>
      )}
      {/* the chain of people: who agreed, whose turn it is */}
      <ol className="steps">
        {a.approvers.map((r, i) => {
          const d = a.decisions[i];
          const state = d ? d.decision : a.status === "pending" && i === a.step ? "turn" : "later";
          return (
            <li key={`${r}-${i}`} className={state}>
              <b>{roleName(r)}</b>{" "}
              <span>
                {d
                  ? d.decision === "approved"
                    ? t("agreed", "وافق")
                    : t("rejected", "رفض")
                  : state === "turn"
                    ? t("to decide", "عليه القرار")
                    : t("after that", "بعده")}
              </span>
              {d?.note && <small className="muted"> · {d.note}</small>}
            </li>
          );
        })}
      </ol>
      {actionable && (
        <div className="appr-actions">
          {onReviewPage ? (
            <button className="primary" onClick={() => a.link && onOpen(a.link)}>
              {t("Open the review page", "فتح صفحة المراجعة")}
            </button>
          ) : (
            <>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note (optional)", "ملاحظة (اختياري)")} />
              <button className="primary" disabled={busy} onClick={() => decide("approved")}>
                {t("Approve", "اعتماد")}
              </button>
              <button className="no" disabled={busy} onClick={() => decide("rejected")}>
                {t("Reject", "رفض")}
              </button>
              {a.link && (
                <button className="link" onClick={() => onOpen(a.link!)}>
                  {t("See it", "عرض")}
                </button>
              )}
            </>
          )}
        </div>
      )}
      {!actionable && a.link && !compact && (
        <button className="link" onClick={() => onOpen(a.link!)}>
          {t("See it", "عرض")}
        </button>
      )}
      {error && <p className="err small">{error}</p>}
    </article>
  );
}
