// Human in the loop (owner: Omar): who is looking at the dashboard (the conservation engineer or the site manager,
// kept in this browser; no real login in the hackathon), the agent's actions from the core API, the approval policy,
// and the notifications for the chosen person. Reloads on the core's "approval" and "notification" live channels.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { connectLive } from "../api/client";
import { core } from "../api/core";
import { CORE_WS } from "../config";
import type { ApprovalPolicy, ApprovalRequest, ApproverRole, HadaqNotification } from "../types/contracts";

const ROLE_KEY = "hadaq.role";

function storedRole(): ApproverRole {
  try {
    const v = window.localStorage.getItem(ROLE_KEY);
    if (v === "conservator" || v === "site_manager") return v;
  } catch {
    // storage blocked
  }
  return new URLSearchParams(window.location.search).get("role") === "site_manager" ? "site_manager" : "conservator";
}

export interface Approvals {
  online: boolean;
  loaded: boolean;
  role: ApproverRole;
  setRole: (r: ApproverRole) => void;
  policy: ApprovalPolicy | null;
  all: ApprovalRequest[];
  mine: ApprovalRequest[]; // pending, my turn
  others: ApprovalRequest[]; // pending, someone else's turn
  auto: ApprovalRequest[];
  decided: ApprovalRequest[];
  notes: HadaqNotification[];
  unread: number;
  toast: HadaqNotification | null;
  dismissToast: () => void;
  reload: () => void;
  decide: (a: ApprovalRequest, decision: "approved" | "rejected", note: string) => Promise<void>;
  read: (n: HadaqNotification) => void;
  readAll: () => void;
}

export function useApprovals(): Approvals {
  const [role, setRoleState] = useState<ApproverRole>(storedRole);
  const [policy, setPolicy] = useState<ApprovalPolicy | null>(null);
  const [all, setAll] = useState<ApprovalRequest[]>([]);
  const [notes, setNotes] = useState<HadaqNotification[]>([]);
  const [online, setOnline] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState<HadaqNotification | null>(null);
  const roleRef = useRef(role);
  roleRef.current = role;

  const setRole = useCallback((r: ApproverRole) => {
    setRoleState(r);
    try {
      window.localStorage.setItem(ROLE_KEY, r);
    } catch {
      // not kept
    }
  }, []);

  const loadApprovals = useCallback(
    () =>
      core
        .approvals("all")
        .then((rows) => {
          setAll(rows);
          setOnline(true);
        })
        .catch(() => setOnline(false))
        .finally(() => setLoaded(true)),
    [],
  );
  const loadNotes = useCallback(
    (r: ApproverRole) =>
      core
        .notifications(r)
        .then(setNotes)
        .catch(() => undefined),
    [],
  );
  const reload = useCallback(() => {
    loadApprovals();
    loadNotes(roleRef.current);
  }, [loadApprovals, loadNotes]);

  useEffect(() => {
    core.approvalPolicy().then(setPolicy).catch(() => undefined);
    loadApprovals();
    let timer: number | undefined;
    return connectLive(
      CORE_WS,
      (m) => {
        if (m.channel === "approval") {
          window.clearTimeout(timer);
          timer = window.setTimeout(loadApprovals, 250);
        } else if (m.channel === "notification") {
          const n = m.data as HadaqNotification;
          if (n.role !== roleRef.current) return;
          setNotes((old) => [n, ...old.filter((x) => x.notification_id !== n.notification_id)].slice(0, 50));
          setToast(n);
        }
      },
      (up) => up && reload(),
    );
  }, [loadApprovals, reload]);

  // the chosen person's notifications
  useEffect(() => {
    setNotes([]);
    setToast(null);
    loadNotes(role);
  }, [role, loadNotes]);

  // a toast goes away by itself (urgent ones stay until closed)
  useEffect(() => {
    if (!toast || toast.level === "urgent") return;
    const id = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const split = useMemo(() => {
    const pending = all.filter((a) => a.status === "pending");
    return {
      mine: pending.filter((a) => a.next_approver === role),
      others: pending.filter((a) => a.next_approver !== role),
      auto: all.filter((a) => a.status === "auto_done"),
      decided: all.filter((a) => a.status === "approved" || a.status === "rejected"),
    };
  }, [all, role]);

  const decide = useCallback(
    async (a: ApprovalRequest, decision: "approved" | "rejected", note: string) => {
      const updated = await core.decide(a.approval_id, roleRef.current, { decision, note: note.trim() || null });
      setAll((old) => old.map((x) => (x.approval_id === updated.approval_id ? updated : x)));
    },
    [],
  );

  const read = useCallback((n: HadaqNotification) => {
    if (n.read_at) return;
    setNotes((old) => old.map((x) => (x.notification_id === n.notification_id ? { ...x, read_at: new Date().toISOString() } : x)));
    core.readNotification(n.notification_id, roleRef.current).catch(() => undefined);
  }, []);

  const readAll = useCallback(() => {
    const now = new Date().toISOString();
    setNotes((old) => old.map((x) => (x.read_at ? x : { ...x, read_at: now })));
    core.readAllNotifications(roleRef.current).catch(() => undefined);
  }, []);

  return {
    online,
    loaded,
    role,
    setRole,
    policy,
    all,
    ...split,
    notes,
    unread: notes.filter((n) => !n.read_at).length,
    toast,
    dismissToast: () => setToast(null),
    reload,
    decide,
    read,
    readAll,
  };
}
