// The core API (Spring, services/core, owner: Turki): contracts v2 under /api/v2. Every request says who is acting
// with the X-Hadaq-User header (hackathon only, no real auth). The review and the approval need "conservator".
import { CORE_URL, reachable } from "../config";
import { st } from "../twin3d/sceneLang";
import { coreSample } from "./coreSample";
import type {
  ApprovalPolicy,
  ApprovalRequest,
  ApproverRole,
  DecisionRequest,
  Finding,
  HadaqNotification,
  Inspection,
  Registry,
  ReviewRequest,
  Role,
  SimulationResult,
  SitePriorityRow,
  Survey,
  SurveyRequest,
  WeatherMode,
} from "../types/contracts";

const V2 = `${CORE_URL}/api/v2`;

/** An error from the core API with its HTTP status (409 = not allowed in this state, 403 = wrong role, 0 = unreachable). */
export class CoreError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, role: Role, init: RequestInit = {}, base = V2): Promise<T> {
  const headers: Record<string, string> = { "X-Hadaq-User": role };
  if (init.body) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    // the hosted site skips a localhost core at once (config.ts reachable): straight to the fallbacks below
    if (!reachable(base)) throw new TypeError("unreachable core");
    response = await fetch(`${base}${path}`, { ...init, headers });
  } catch {
    // The core is not running: inspections, approvals, notifications, priority and surveys come from coreSample.ts.
    const sample = base === V2 ? coreSample(path, init, role) : undefined;
    if (sample !== undefined) {
      const status = (sample as { __status?: number }).__status;
      if (status) throw new CoreError(`${path}: ${status}`, status);
      return sample as T;
    }
    // The browser could not reach the core at all ("Failed to fetch"): it is not running, or CORE_URL points elsewhere.
    throw new CoreError(st("The server is not reachable right now. Try again in a moment.", "الخادم غير متاح الحين. حاول بعد شوي."), 0);
  }
  if (!response.ok) {
    let detail = "";
    try {
      const body = (await response.json()) as { message?: string; error?: string };
      detail = body.message || body.error || "";
    } catch {
      // not JSON: keep the status only
    }
    throw new CoreError(detail || `${path}: ${response.status}`, response.status);
  }
  return (await response.json()) as T;
}

/** The weather a simulation runs on (v1 WeatherSpec; the core fills the rest with the contract defaults). */
export interface WeatherSpec {
  mode: WeatherMode;
  hours: number;
  date?: string; // YYYY-MM-DD, replay only
  peak_rain_mm_h?: number;
  wind_ms?: number;
  wind_dir_deg?: number; // where the wind comes FROM
  rain_multiplier?: number;
}

/** A simulation run as the core stores it (GET /simulations/{run_id}). */
export interface SimulationRun {
  run_id: string;
  status: "running" | "done" | "failed";
  error: string | null;
  result: SimulationResult | null;
}

export const core = {
  // one row per building, urgent first, then the longest since the last survey
  sitePriority: () => call<SitePriorityRow[]>("/site/priority", "site_manager"),
  // buildings and walls (wall size and columns): the review page and the survey planner
  registry: () => call<Registry>("/registry", "conservator"),
  // every survey, newest first (site manager's planner)
  surveys: () => call<Survey[]>("/surveys", "site_manager"),
  // site manager only; 201 with the new survey
  createSurvey: (request: SurveyRequest) =>
    call<Survey>("/surveys", "site_manager", { method: "POST", body: JSON.stringify(request) }),
  inspection: (id: string) => call<Inspection>(`/inspections/${encodeURIComponent(id)}`, "conservator"),
  // newest first
  buildingInspections: (buildingId: string) =>
    call<Inspection[]>(`/buildings/${encodeURIComponent(buildingId)}/inspections`, "conservator"),
  review: (findingId: string, request: ReviewRequest) =>
    call<Finding>(`/findings/${encodeURIComponent(findingId)}/review`, "conservator", {
      method: "PATCH",
      body: JSON.stringify(request),
    }),
  // 409 while any finding is pending, or when already approved
  approve: (inspectionId: string) =>
    call<Inspection>(`/inspections/${encodeURIComponent(inspectionId)}/approve`, "conservator", { method: "POST" }),
  // a simulation through the core: forwarded to the simulation service (:8200, B3), the Java model as the fallback
  simulate: (scenario: string, weather: WeatherSpec, buildingId = "B01", wallId = "W01", requestedBy = "web") =>
    call<{ run_id: string; status: string }>("/simulations", "site_manager", {
      method: "POST",
      body: JSON.stringify({ building_id: buildingId, wall_id: wallId, scenario, weather, requested_by: requestedBy }),
    }),
  // human in the loop: the agent's actions, the policy, a decision by the role whose turn it is, and notifications
  approvalPolicy: () => call<ApprovalPolicy>("/approvals/policy", "conservator"),
  approvals: (status: "all" | "pending" = "all") => call<ApprovalRequest[]>(`/approvals?status=${status}&limit=200`, "conservator"),
  decide: (approvalId: string, role: ApproverRole, request: DecisionRequest) =>
    call<ApprovalRequest>(`/approvals/${encodeURIComponent(approvalId)}/decision`, role, { method: "POST", body: JSON.stringify(request) }),
  notifications: (role: ApproverRole) => call<HadaqNotification[]>(`/notifications?role=${role}&limit=50`, role),
  readNotification: (id: string, role: ApproverRole) =>
    call<HadaqNotification>(`/notifications/${encodeURIComponent(id)}/read`, role, { method: "POST" }),
  readAllNotifications: (role: ApproverRole) => call<{ marked: number }>(`/notifications/read-all?role=${role}`, role, { method: "POST" }),
  simulation: (runId: string) => call<SimulationRun>(`/simulations/${encodeURIComponent(runId)}`, "site_manager", {}, CORE_URL),
};
