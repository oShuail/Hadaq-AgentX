// The admin dashboard's data (owner: Omar): everything comes from the core API (Spring, contracts v2), the same calls
// the rest of the web uses, so with the core down it shows the same sample set as the review page and the Approvals tab
// (api/coreSample.ts, inspection/sample.ts). Reloads on the core's live messages and every 30 s.
import { useCallback, useEffect, useRef, useState } from "react";

import { connectLive } from "../api/client";
import { core } from "../api/core";
import { CORE_WS } from "../config";
import type { ApprovalRequest, Inspection, SitePriorityRow, Survey } from "../types/contracts";

export interface DashData {
  inspections: Inspection[]; // every building, newest first
  approvals: ApprovalRequest[];
  priority: SitePriorityRow[];
  surveys: Survey[];
  loaded: boolean;
  updatedAt: Date | null;
  reload: () => void;
}

const RELOAD_ON = new Set(["finding", "review", "inspection", "capture", "approval", "notification", "work_order"]);
const EVERY_MS = 30_000;

async function inspectionsOf(buildingIds: string[]): Promise<Inspection[]> {
  const lists = await Promise.allSettled(buildingIds.map((id) => core.buildingInspections(id)));
  const all = lists.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  return all.sort((a, b) => b.started_at.localeCompare(a.started_at));
}

export function useDashboardData(): DashData {
  const [state, setState] = useState<Omit<DashData, "reload">>({
    inspections: [],
    approvals: [],
    priority: [],
    surveys: [],
    loaded: false,
    updatedAt: null,
  });
  const alive = useRef(true);

  const load = useCallback(async () => {
    const [priority, approvals, surveys] = await Promise.allSettled([core.sitePriority(), core.approvals("all"), core.surveys()]);
    const rows = priority.status === "fulfilled" ? priority.value : [];
    const ids = rows.length ? rows.map((r) => r.building_id) : ["B01"];
    const inspections = await inspectionsOf(ids);
    if (!alive.current) return;
    setState({
      inspections,
      approvals: approvals.status === "fulfilled" ? approvals.value : [],
      priority: rows,
      surveys: surveys.status === "fulfilled" ? surveys.value : [],
      loaded: true,
      updatedAt: new Date(),
    });
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    let timer: number | undefined;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void load(), 400);
    };
    const stop = connectLive(CORE_WS, (m) => RELOAD_ON.has(m.channel) && soon(), (up) => up && soon());
    const every = window.setInterval(() => void load(), EVERY_MS);
    return () => {
      alive.current = false;
      window.clearTimeout(timer);
      window.clearInterval(every);
      stop();
    };
  }, [load]);

  return { ...state, reload: () => void load() };
}
