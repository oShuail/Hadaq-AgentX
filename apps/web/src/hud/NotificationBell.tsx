// The bell (owner: Omar): notifications for the person looking at the dashboard (the conservation engineer or the
// site manager), with the unread count, and a toast when a new one arrives (urgent ones stay until closed).
import { useEffect, useRef, useState } from "react";

import { useT } from "../i18n";
import type { Approvals } from "../state/useApprovals";
import type { HadaqNotification } from "../types/contracts";
import { RoleSwitch } from "./ApprovalsPanel";

interface Props {
  approvals: Approvals;
  onOpen: (link: string | null) => void; // a notification's link, or null for the Approvals tab
}

export default function NotificationBell({ approvals, onOpen }: Props) {
  const { t, ar, date } = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { notes, unread, policy, role } = approvals;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const pick = (n: HadaqNotification) => {
    approvals.read(n);
    setOpen(false);
    onOpen(n.link);
  };
  const who = policy ? (ar ? policy.roles[role].ar : policy.roles[role].en) : role;

  return (
    <div className="bell-wrap" ref={root}>
      <button
        className={`bell ${unread ? "has" : ""}`}
        aria-expanded={open}
        aria-label={t(`Notifications for the ${who}: ${unread} unread`, `تنبيهات ${who}: ${unread} غير مقروء`)}
        title={who}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" strokeLinejoin="round" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && <span className="n">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="bell-pop" role="dialog" aria-label={t("Notifications", "التنبيهات")}>
          <RoleSwitch approvals={approvals} />
          <div className="bell-head">
            <strong>{t("Notifications", "التنبيهات")}</strong>
            {unread > 0 && (
              <button className="link" onClick={approvals.readAll}>
                {t("Mark all read", "تعليم الكل كمقروء")}
              </button>
            )}
            <button
              className="link"
              onClick={() => {
                setOpen(false);
                onOpen(null);
              }}
            >
              {t("All approvals", "كل الموافقات")}
            </button>
          </div>
          <ul>
            {notes.length === 0 && <li className="muted">{t("Nothing yet.", "لا شيء بعد.")}</li>}
            {notes.slice(0, 20).map((n) => (
              <li key={n.notification_id} className={`lvl-${n.level}${n.read_at ? "" : " unread"}`}>
                <button onClick={() => pick(n)}>
                  <span className="t">{ar ? n.title_ar : n.title_en}</span>
                  <time>{date(n.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function NotificationToast({ approvals, onOpen }: Props) {
  const { t, ar } = useT();
  const n = approvals.toast;
  if (!n) return null;
  return (
    <div className={`note-toast lvl-${n.level}`} role={n.level === "urgent" ? "alert" : "status"}>
      <button
        className="body"
        onClick={() => {
          approvals.read(n);
          approvals.dismissToast();
          onOpen(n.link);
        }}
      >
        <strong>{ar ? n.title_ar : n.title_en}</strong>
        {(ar ? n.body_ar : n.body_en) && <span>{ar ? n.body_ar : n.body_en}</span>}
      </button>
      <button className="x" aria-label={t("Close", "إغلاق")} onClick={approvals.dismissToast}>
        ×
      </button>
    </div>
  );
}
