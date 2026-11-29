// What the web shows when the core API (Spring) cannot be reached (owner: Omar): field inspections (inspection/sample.ts),
// the approvals and notifications of the engineer and the site manager, the site priority list and the surveys. Built
// from the contract examples (contracts/v2/examples/, contracts/approval_policy.json), so the shapes are the core's.
// Decisions, reads and new surveys change the sample in memory for the session. api/core.ts answers from here only
// when the core is unreachable, so a running core always wins.
import policy from "../../../../contracts/approval_policy.json";
import approvalExample from "../../../../contracts/v2/examples/approval_request.json";
import sitePriorityExample from "../../../../contracts/v2/examples/site_priority.json";
import surveyExample from "../../../../contracts/v2/examples/survey.json";
import { sampleAnswer as inspectionAnswer } from "../inspection/sample";
import type { ApprovalRequest, ApproverRole, DecisionRequest, HadaqNotification, Survey } from "../types/contracts";

const INSPECTION = "/inspection/ins_29a1d0c3"; // the open sample inspection (inspection/sample.ts)
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const base = approvalExample as unknown as ApprovalRequest;
const approval = (over: Partial<ApprovalRequest>): ApprovalRequest => ({
  ...base,
  decisions: [],
  decided_at: null,
  inspection_id: "ins_29a1d0c3",
  capture_id: "cap_29a1d0c3",
  finding_ids: [],
  event_id: null,
  run_id: null,
  link: INSPECTION,
  ...over,
});

const approvals: ApprovalRequest[] = [
  approval({
    approval_id: "apr_s1urgent",
    action_id: "urgent_escalation",
    status: "pending",
    zone_ids: ["B01-W01-R1C4"],
    escalation: "urgent",
    title_en: "Urgent: severe base erosion at R1C4 on a visitor route",
    title_ar: "عاجل: تآكل قاعدة شديد في R1C4 على مسار الزوار",
    approvers: ["conservator", "site_manager"],
    step: 0,
    next_approver: "conservator",
    finding_ids: ["fnd_29a1d0c30"],
    created_at: ago(18),
  }),
  approval({
    approval_id: "apr_s2map",
    action_id: "approve_inspection",
    status: "pending",
    zone_ids: ["B01-W01-R1C4", "B01-W01-R2C5", "B01-W01-R1C7", "B01-W01-R3C6", "B01-W01-R4C7", "B01-W01-R3C2"],
    escalation: "urgent",
    title_en: "Approve the damage map and 6 work order drafts for wall W01",
    title_ar: "اعتماد خريطة التلف و6 مسودات أوامر عمل للجدار W01",
    detail_en: "Review each finding on the review page (accept, correct or reject), then approve.",
    detail_ar: "راجع كل نتيجة في صفحة المراجعة (قبول أو تصحيح أو رفض) ثم اعتمد.",
    approvers: ["conservator"],
    step: 0,
    next_approver: "conservator",
    created_at: ago(18),
  }),
  approval({
    approval_id: "apr_s3rain",
    action_id: "high_before_rain",
    status: "pending",
    zone_ids: ["B01-W01-R1C7"],
    escalation: "high",
    title_en: "High: salt at the base of R1C7 before the rain season",
    title_ar: "مرتفع: أملاح عند قاعدة R1C7 قبل موسم الأمطار",
    detail_en: "Treat as soon as possible and before the rain season.",
    detail_ar: "معالجة في أقرب فرصة وقبل موسم الأمطار.",
    approvers: ["site_manager"],
    step: 0,
    next_approver: "site_manager",
    created_at: ago(16),
  }),
  approval({
    approval_id: "apr_s4agent",
    action_id: "agent_recommendation",
    status: "pending",
    zone_ids: ["B01-W01-R2C5"],
    escalation: "high",
    title_en: "Agent recommendation: a structural engineer checks the growing crack at R2C5",
    title_ar: "توصية الوكيل: مهندس إنشائي يفحص الشق المتزايد في R2C5",
    detail_en: "The crack grew 18% since the last survey. No filling before the check.",
    detail_ar: "الشق اتسع 18% منذ آخر مسح. لا تعبئة قبل الفحص.",
    approvers: ["conservator"],
    step: 0,
    next_approver: "conservator",
    created_at: ago(12),
  }),
  approval({
    approval_id: "apr_s5det",
    action_id: "detect_damage",
    status: "auto_done",
    title_en: "6 damage findings detected in the field photo of W01",
    title_ar: "كُشفت 6 نتائج تلف في صورة الماسح للجدار W01",
    detail_en: null,
    detail_ar: null,
    approvers: [],
    step: 0,
    next_approver: null,
    created_at: ago(19),
    decided_at: ago(19),
  }),
  approval({
    approval_id: "apr_s6faces",
    action_id: "hide_faces",
    status: "auto_done",
    title_en: "1 face hidden in the field photo",
    title_ar: "أُخفي وجه واحد في صورة الماسح",
    detail_en: null,
    detail_ar: null,
    approvers: [],
    step: 0,
    next_approver: null,
    created_at: ago(19),
    decided_at: ago(19),
  }),
  approval({
    approval_id: "apr_s7old",
    action_id: "approve_inspection",
    status: "approved",
    title_en: "Damage map of 26 Nov approved",
    title_ar: "اعتُمدت خريطة تلف 26 نوفمبر",
    approvers: ["conservator"],
    step: 1,
    next_approver: null,
    decisions: [{ role: "conservator", decision: "approved", note: null, at: ago(3 * 24 * 60) }],
    link: "/inspection/ins_26b7e4f1",
    created_at: ago(3 * 24 * 60 + 30),
    decided_at: ago(3 * 24 * 60),
  }),
];

const notifications: HadaqNotification[] = [
  {
    notification_id: "ntf_s1",
    role: "conservator",
    approval_id: "apr_s1urgent",
    level: "urgent",
    title_en: "Urgent case at R1C4: assess on site",
    title_ar: "حالة عاجلة في R1C4: قيّمها ميدانياً",
    body_en: "Severe base erosion on a visitor route. Your assessment comes first, then the site manager decides.",
    body_ar: "تآكل قاعدة شديد على مسار الزوار. تقييمك أولاً ثم يقرر مدير الموقع.",
    link: INSPECTION,
    created_at: ago(18),
    read_at: null,
  },
  {
    notification_id: "ntf_s2",
    role: "conservator",
    approval_id: "apr_s4agent",
    level: "action",
    title_en: "The agent recommends a structural check at R2C5",
    title_ar: "الوكيل يوصي بفحص إنشائي في R2C5",
    body_en: "The crack grew 18% since the last survey.",
    body_ar: "الشق اتسع 18% منذ آخر مسح.",
    link: INSPECTION,
    created_at: ago(12),
    read_at: null,
  },
  {
    notification_id: "ntf_s3",
    role: "site_manager",
    approval_id: "apr_s1urgent",
    level: "urgent",
    title_en: "Urgent case at R1C4 (the engineer assesses first)",
    title_ar: "حالة عاجلة في R1C4 (يقيّمها مهندس الترميم أولاً)",
    body_en: "You decide after the conservation engineer: close the area and order temporary shoring?",
    body_ar: "قرارك بعد مهندس الترميم: عزل المنطقة وطلب تدعيم مؤقت؟",
    link: INSPECTION,
    created_at: ago(18),
    read_at: null,
  },
  {
    notification_id: "ntf_s4",
    role: "site_manager",
    approval_id: "apr_s3rain",
    level: "action",
    title_en: "Salt at R1C7 before the rain season: your decision",
    title_ar: "أملاح في R1C7 قبل موسم الأمطار: القرار لك",
    body_en: "Plan the treatment before the rain season?",
    body_ar: "جدولة المعالجة قبل موسم الأمطار؟",
    link: "/",
    created_at: ago(16),
    read_at: null,
  },
] as HadaqNotification[];

const surveys: Survey[] = [
  { ...(surveyExample as unknown as Survey), title: "قصر سلوى، دورة الشتاء", assignee: "الماسح الميداني", due: new Date(Date.now() + 26 * 3_600_000).toISOString() },
];

function decide(id: string, role: ApproverRole, req: DecisionRequest): ApprovalRequest | { __status: number } {
  const a = approvals.find((x) => x.approval_id === id);
  if (!a) return { __status: 404 };
  if (a.status !== "pending" || a.next_approver !== role) return { __status: 409 };
  const now = new Date().toISOString();
  a.decisions = [...a.decisions, { role, decision: req.decision, note: req.note ?? null, at: now }];
  const next = a.approvers[a.decisions.length] ?? null;
  if (req.decision === "rejected" || !next) {
    a.status = req.decision;
    a.next_approver = null;
    a.decided_at = now;
    a.step = a.approvers.length;
  } else {
    a.step = a.decisions.length;
    a.next_approver = next;
    notifications.unshift({
      notification_id: `ntf_${Date.now()}`,
      role: next,
      approval_id: a.approval_id,
      level: a.escalation === "urgent" ? "urgent" : "action",
      title_en: `Your decision: ${a.title_en}`,
      title_ar: `قرارك مطلوب: ${a.title_ar}`,
      body_en: "The conservation engineer confirmed it.",
      body_ar: "أكدها مهندس الترميم.",
      link: a.link,
      created_at: now,
      read_at: null,
    } as HadaqNotification);
  }
  return structuredClone(a);
}

/** The answer for a core path when the core is unreachable, or undefined (no sample for it). */
export function coreSample(path: string, init: RequestInit, role: string): unknown {
  const method = (init.method ?? "GET").toUpperCase();
  const [route, query = ""] = path.split("?");
  const q = new URLSearchParams(query);
  if (route === "/approvals/policy") return policy;
  if (route === "/approvals" && method === "GET") {
    const list = q.get("status") === "pending" ? approvals.filter((a) => a.status === "pending") : approvals;
    return structuredClone([...list].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }
  let m = route.match(/^\/approvals\/([^/]+)\/decision$/);
  if (m && init.body) return decide(decodeURIComponent(m[1]), role as ApproverRole, JSON.parse(String(init.body)) as DecisionRequest);
  if (route === "/notifications" && method === "GET") {
    const who = (q.get("role") ?? role) as ApproverRole;
    return structuredClone(notifications.filter((n) => n.role === who));
  }
  m = route.match(/^\/notifications\/([^/]+)\/read$/);
  if (m) {
    const n = notifications.find((x) => x.notification_id === decodeURIComponent(m![1]));
    if (!n) return { __status: 404 };
    n.read_at = new Date().toISOString();
    return structuredClone(n);
  }
  if (route === "/notifications/read-all") {
    const who = (q.get("role") ?? role) as ApproverRole;
    let marked = 0;
    for (const n of notifications) if (n.role === who && !n.read_at) {
      n.read_at = new Date().toISOString();
      marked++;
    }
    return { marked };
  }
  if (route === "/site/priority") return structuredClone(sitePriorityExample);
  if (route === "/surveys" && method === "GET") return structuredClone(surveys);
  if (route === "/surveys" && method === "POST" && init.body) {
    const req = JSON.parse(String(init.body)) as Partial<Survey>;
    const s = { ...(surveyExample as unknown as Survey), ...req, survey_id: `srv_${Date.now().toString(16)}` } as Survey;
    surveys.unshift(s);
    return structuredClone(s);
  }
  return inspectionAnswer(path, init);
}
