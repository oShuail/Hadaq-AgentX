// Field inspections the web shows when the core API (Spring, :8080) cannot be reached (owner: Omar). Built from the
// contract example (contracts/v2/examples/inspection.json), so they have exactly the shape the core sends; reviews and
// approval change them in memory for the session. api/core.ts answers from here only when the core is unreachable.
import example from "../../../../contracts/v2/examples/inspection.json";
import registryExample from "../../../../contracts/v2/examples/registry.json";
import type { DamageType, Escalation, Finding, Inspection, Registry, ReviewRequest, Severity, WorkOrderDraft } from "../types/contracts";

const WALL = { w: 32.8, h: 7.2, rows: 4, cols: 8 };
const RECTIFIED = "/camera/b01_wall_rectified.jpg";

interface Spec {
  zone: string; // R1C4
  type: DamageType;
  severity: Severity;
  confidence: number;
  escalation: Escalation;
  score: number;
  reason: [string, string];
  steps: [string[], string[]];
  materials: [string[], string[]];
  tools: [string[], string[]];
  water?: boolean;
  width?: number; // crack width, mm
}

const SPECS: Spec[] = [
  {
    zone: "R1C4", type: "base_erosion", severity: 3, confidence: 0.86, escalation: "urgent", score: 91, water: true,
    reason: ["Severe base erosion on a visitor route", "تآكل قاعدة شديد على مسار الزوار"],
    steps: [["Fix the moisture source and drainage first", "Repair the wall base with mud bricks and mud mortar"], ["معالجة مصدر الرطوبة والتصريف أولاً", "إصلاح قاعدة الجدار باللبن والمونة الطينية"]],
    materials: [["Mud bricks matching the original", "Mud mortar", "Foundation stone"], ["لبن مطابق للأصل", "مونة طينية", "حجر للأساس"]],
    tools: [["Trowel", "Spirit level", "Shovel"], ["مسطرين", "ميزان ماء", "مجرفة"]],
  },
  {
    zone: "R2C5", type: "crack", severity: 2, confidence: 0.83, escalation: "high", score: 74, width: 1.3,
    reason: ["Crack growing since the last survey", "شق يتسع منذ آخر مسح"],
    steps: [["Monitor the crack to see whether it is active", "Inject fine mud grout"], ["مراقبة الشق لمعرفة هل هو نشط", "حقن الشق بمونة طينية ناعمة"]],
    materials: [["Local earth matching the original mix", "Fine sand", "Chopped straw"], ["طين محلي مطابق للتركيبة الأصلية", "رمل ناعم", "تبن مقطع"]],
    tools: [["Grout syringe", "Trowel", "Soft brushes"], ["محقان", "مسطرين", "فرش ناعمة"]],
  },
  {
    zone: "R1C7", type: "salt_efflorescence", severity: 2, confidence: 0.72, escalation: "high", score: 68, water: true,
    reason: ["Salt at the base before the rain season", "أملاح عند القاعدة قبل موسم الأمطار"],
    steps: [["Fix the moisture source first", "Dry-brush the salt, then poultice after a small test"], ["معالجة مصدر الرطوبة أولاً", "إزالة الأملاح بالفرشاة الجافة ثم الكمادات بعد تجربة صغيرة"]],
    materials: [["Salt poultice", "Distilled water"], ["كمادات سحب الأملاح", "ماء مقطر"]],
    tools: [["Soft brushes", "Vacuum"], ["فرش ناعمة", "مكنسة شفط"]],
  },
  {
    zone: "R3C6", type: "plaster_loss", severity: 2, confidence: 0.74, escalation: "medium", score: 52,
    reason: ["Plaster loss on the main facade", "فقد لياسة على الواجهة الرئيسية"],
    steps: [["Clean the area and dampen it", "Re-plaster with compatible mud render"], ["تنظيف المنطقة وترطيبها", "إعادة اللياسة بلياسة طينية متوافقة"]],
    materials: [["Mud render", "Straw"], ["لياسة طينية", "تبن"]],
    tools: [["Trowel", "Sprayer"], ["مسطرين", "رشاش ماء"]],
  },
  {
    zone: "R4C7", type: "parapet_loss", severity: 1, confidence: 0.78, escalation: "medium", score: 44,
    reason: ["Parapet loss lets rain into the wall head", "فقد الشرفات يدخل المطر لرأس الجدار"],
    steps: [["Rebuild the wall head with a slope that sheds rain"], ["ترميم رأس الجدار بميول تصرّف المطر"]],
    materials: [["Local earth", "Mud bricks", "Straw"], ["طين محلي", "لبن", "تبن"]],
    tools: [["Trowel", "Spirit level"], ["مسطرين", "ميزان ماء"]],
  },
  {
    zone: "R3C2", type: "voids_burrows", severity: 1, confidence: 0.66, escalation: "low", score: 22,
    reason: ["Small voids, watch at the next survey", "فجوات صغيرة، تُتابع في المسح القادم"],
    steps: [["Clean the void and deal with pests", "Fill with mud mortar"], ["تنظيف الفجوة ومكافحة الآفات", "الملء بمونة طينية"]],
    materials: [["Mud mortar", "Broken mud brick for large voids"], ["مونة طينية", "كسر لبن للفراغات الكبيرة"]],
    tools: [["Small spoon trowel", "Trowel"], ["ملعقة صغيرة", "مسطرين"]],
  },
];

const base = example as unknown as Inspection;
const dayIso = (daysAgo: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 12, 0, 0);
  return d.toISOString();
};

/** A box inside the zone, in wall metres (u from the column 1 end, v up from the base). */
function zoneBox(zone: string, k: number): [number, number, number, number] {
  const m = zone.match(/R(\d+)C(\d+)/)!;
  const r = Number(m[1]);
  const c = Number(m[2]);
  const cw = WALL.w / WALL.cols;
  const rh = WALL.h / WALL.rows;
  const inset = 0.18 + (k % 3) * 0.05;
  return [
    +((c - 1) * cw + cw * inset).toFixed(2),
    +((r - 1) * rh + rh * inset).toFixed(2),
    +(c * cw - cw * inset).toFixed(2),
    +(r * rh - rh * inset).toFixed(2),
  ];
}

function build(id: string, daysAgo: number, specs: Spec[], approved: boolean): Inspection {
  const started = dayIso(daysAgo, 9);
  const capture = { ...base.captures[0], capture_id: `cap_${id}`, inspection_id: `ins_${id}`, captured_at: started, created_at: started,
    file_url: RECTIFIED, rectified_url: RECTIFIED, findings_count: specs.length, urgent: specs.some((s) => s.escalation === "urgent") };
  const findings: Finding[] = specs.map((s, k) => {
    const box = zoneBox(s.zone, k);
    return {
      ...(base.findings[0] as Finding),
      finding_id: `fnd_${id}${k}`,
      capture_id: capture.capture_id,
      inspection_id: `ins_${id}`,
      zone_id: `B01-W01-${s.zone}`,
      damage_type: s.type,
      severity: s.severity,
      confidence: s.confidence,
      box_wall_m: box,
      area_m2: +((box[2] - box[0]) * (box[3] - box[1])).toFixed(2),
      width_mm: s.width ?? null,
      change: k === 1 ? "grown" : "new",
      lookalike: s.type === "base_erosion" ? base.findings[0].lookalike : null,
      priority: { ...base.findings[0].priority!, score: s.score, escalation: s.escalation, reason_en: s.reason[0], reason_ar: s.reason[1] },
      review: approved
        ? { status: "accepted", by: "conservator", at: dayIso(daysAgo, 13), corrected_type: null, corrected_severity: null, note: null }
        : { status: "pending", by: null, at: null, corrected_type: null, corrected_severity: null, note: null },
      evidence_ids: [capture.capture_id],
    } as Finding;
  });
  const work_orders: WorkOrderDraft[] = specs.map((s, k) => ({
    ...(base.work_orders[0] as WorkOrderDraft),
    work_order_id: `wo_${id}${k}`,
    inspection_id: `ins_${id}`,
    finding_ids: [findings[k].finding_id],
    location: { building_id: "B01", wall_id: "W01", zone_ids: [findings[k].zone_id], box_wall_m: findings[k].box_wall_m },
    treatment_id: s.type,
    steps_en: s.steps[0],
    steps_ar: s.steps[1],
    materials_en: s.materials[0],
    materials_ar: s.materials[1],
    tools_en: s.tools[0],
    tools_ar: s.tools[1],
    fix_water_source_first: !!s.water,
    escalation: s.escalation,
    created_at: started,
  }));
  return {
    ...base,
    inspection_id: `ins_${id}`,
    started_at: started,
    captures: [capture as Inspection["captures"][number]],
    findings,
    work_orders,
    status: approved ? "approved" : "open",
    approved_by: approved ? "conservator" : null,
    approved_at: approved ? dayIso(daysAgo, 14) : null,
  };
}

const store: Inspection[] = [
  build("29a1d0c3", 0, SPECS, false),
  build("26b7e4f1", 3, [SPECS[0], SPECS[2], SPECS[4], SPECS[5]], true),
  build("19c2a8d6", 10, [SPECS[3], SPECS[5]], true),
];

/** The answer for a core path when the core is unreachable, or undefined (no sample for it). */
export function sampleAnswer(path: string, init: RequestInit): unknown {
  const method = (init.method ?? "GET").toUpperCase();
  if (path === "/registry") return registryExample as unknown as Registry;
  let m = path.match(/^\/buildings\/([^/]+)\/inspections$/);
  if (m) return store.filter((i) => i.building_id === decodeURIComponent(m![1]));
  m = path.match(/^\/inspections\/([^/]+)\/approve$/);
  if (m && method === "POST") {
    const i = store.find((x) => x.inspection_id === decodeURIComponent(m![1]));
    if (!i) return undefined;
    if (i.status === "approved" || i.findings.some((f) => f.review.status === "pending")) return { __status: 409 };
    i.status = "approved";
    i.approved_by = "conservator";
    i.approved_at = new Date().toISOString();
    return structuredClone(i);
  }
  m = path.match(/^\/inspections\/([^/]+)$/);
  if (m) {
    const i = store.find((x) => x.inspection_id === decodeURIComponent(m![1]));
    return i ? structuredClone(i) : undefined;
  }
  m = path.match(/^\/findings\/([^/]+)\/review$/);
  if (m && init.body) {
    const id = decodeURIComponent(m[1]);
    const req = JSON.parse(String(init.body)) as ReviewRequest;
    for (const i of store) {
      const f = i.findings.find((x) => x.finding_id === id);
      if (!f) continue;
      f.review = { status: req.status, by: "conservator", at: new Date().toISOString(), corrected_type: req.corrected_type ?? null, corrected_severity: req.corrected_severity ?? null, note: req.note ?? null };
      return structuredClone(f);
    }
  }
  return undefined;
}
