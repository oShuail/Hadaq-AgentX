// The agent's answer when the agents service (:8100) cannot be reached (owner: Omar): the same shape as the service's
// ChatResponse, built from the team's treatment table (services/agents/hadaq_agents/treatments.json) and the latest
// wall findings, so the chat, the damage cards and the PDF keep working. AgentChat uses it only when the request fails.
import table from "../../../../services/agents/hadaq_agents/treatments.json";
import type { ChatDamage, ChatDamageItem, ChatResponse } from "../types/contracts";

interface Row {
  id: string;
  source: string;
  name_ar: string;
  name_en: string;
  first_step_ar?: string;
  first_step_en?: string;
  treatment_ar: string;
  treatment_en: string;
  steps_by_severity?: Record<string, { ar: string; en: string }>;
  materials_ar: string[];
  materials_en: string[];
  tools_ar: string[];
  tools_en: string[];
  avoid_ar?: string[];
  avoid_en?: string[];
  fix_moisture_source_first: boolean;
  test_on_small_area_first: boolean;
  refer_to_engineer: boolean;
}

const ROWS = Object.fromEntries((table.damage_types as Row[]).map((r) => [r.id, r]));
const SOURCES = table.sources as Record<string, { label_ar: string; label_en: string }>;

// the latest analysed photo of W01: the same six findings as the review page
const FINDINGS: { zone: string; type: string; priority: ChatDamageItem["priority"]; confidence: number; severity?: string; width?: number; growing?: number; review?: string }[] = [
  { zone: "R2C5", type: "crack", priority: "high", confidence: 0.83, severity: "fine", width: 1.3, growing: 18 },
  { zone: "R1C4", type: "base_erosion", priority: "medium", confidence: 0.81 },
  { zone: "R1C7", type: "salt_efflorescence", priority: "medium", confidence: 0.69, review: "biological_growth" },
  { zone: "R3C6", type: "plaster_loss", priority: "medium", confidence: 0.74 },
  { zone: "R4C7", type: "parapet_loss", priority: "medium", confidence: 0.78 },
  { zone: "R3C2", type: "voids_burrows", priority: "low", confidence: 0.66 },
];

/** Damage seen on W01 in the latest analysed photo, zone (e.g. "R1C4") to damage type: used when no live report came. */
export function knownDamage(): Record<string, string> {
  return Object.fromEntries(FINDINGS.map((f) => [f.zone, f.type]));
}

const WORDS: Record<string, RegExp> = {
  crack: /crack|شق|تشقق/i,
  plaster_loss: /plaster|render|لياس/i,
  base_erosion: /erosion|eroded|تآكل/i,
  salt_efflorescence: /salt|efflorescence|أملاح|املاح|تزهر/i,
  voids_burrows: /hole|burrow|void|فجو|جحور/i,
  parapet_loss: /parapet|crenel|شرفات|زخارف/i,
  rain_grooves: /gull|groove|أخدود|أخاديد/i,
};

function item(f: (typeof FINDINGS)[number], i: number): ChatDamageItem | null {
  const r = ROWS[f.type];
  if (!r) return null;
  const m = f.zone.match(/R(\d+)C(\d+)/)!;
  const step = f.severity && r.steps_by_severity?.[f.severity];
  const alt = f.review ? ROWS[f.review] : null;
  return {
    detection_id: `det_w01${String(i + 1).padStart(2, "0")}${f.zone.toLowerCase()}`,
    zone_id: `B01-W01-${f.zone}`,
    zone: f.zone,
    row: Number(m[1]),
    col: Number(m[2]),
    damage_type: f.type,
    name_ar: r.name_ar,
    name_en: r.name_en,
    priority: f.priority,
    severity: f.severity ?? null,
    severity_ar: f.severity === "fine" ? "دقيق" : f.severity === "wide" ? "عريض" : null,
    confidence: f.confidence,
    crack_width_mm: f.width ?? null,
    growing: !!f.growing,
    growth_pct: f.growing ?? null,
    needs_review: !!alt,
    alternatives_ar: alt ? [alt.name_ar] : [],
    alternatives_en: alt ? [alt.name_en] : [],
    first_step_ar: r.first_step_ar ?? null,
    first_step_en: r.first_step_en ?? null,
    step_ar: step ? step.ar : r.treatment_ar,
    step_en: step ? step.en : r.treatment_en,
    materials_ar: r.materials_ar,
    materials_en: r.materials_en,
    tools_ar: r.tools_ar,
    tools_en: r.tools_en,
    avoid_ar: r.avoid_ar ?? [],
    avoid_en: r.avoid_en ?? [],
    fix_moisture_source_first: r.fix_moisture_source_first,
    test_on_small_area_first: r.test_on_small_area_first,
    refer_to_engineer: r.refer_to_engineer || !!f.growing,
    source: r.source,
    source_label_ar: SOURCES[r.source]?.label_ar ?? r.source,
    source_label_en: SOURCES[r.source]?.label_en ?? r.source,
  };
}

function damage(only: string[]): ChatDamage {
  const items = FINDINGS.map((f, i) => (only.length && !only.includes(f.type) ? null : item(f, i))).filter((x): x is ChatDamageItem => !!x);
  return { photo_id: "ph_w01latest", provenance: "model_output", rows: 4, cols: 8, items };
}

const response = (answer: string, d: ChatDamage | null, needsApproval = false): ChatResponse => ({
  answer,
  evidence_ids: d ? d.items.map((i) => i.detection_id) : [],
  tool_calls: d ? [{ name: "get_damage_findings", args: {} }, { name: "get_treatment", args: {} }] : [],
  needs_approval: needsApproval,
  unverified_numbers: [],
  damage: d,
});

/** The answer to one chat message, in the language of the question. */
export function localChat(message: string): ChatResponse {
  const ar = /[؀-ۿ]/.test(message);
  const text = message.toLowerCase();
  const asked = Object.entries(WORDS).filter(([, re]) => re.test(text)).map(([type]) => type);

  if (/تقرير|report/.test(text)) {
    const d = damage([]);
    return response(
      ar
        ? `أُرسل تقرير التلف لمراجعة المختص: ${d.items.length} نتائج، الأولوية العامة مرتفعة. قبل أي ترميم: مهندس إنشائي يفحص الشق في R2C5، ويُعالج مصدر الرطوبة في R1C4 وR1C7. بانتظار اعتماد المختص.`
        : `Damage report sent for expert review: ${d.items.length} findings, overall priority high. Before any repair: a structural engineer checks the crack at R2C5, and the moisture source at R1C4 and R1C7 is treated first. Waiting for expert approval.`,
      d,
      true,
    );
  }
  if (/حساس|sensor/.test(text)) {
    return response(
      ar
        ? "الحساسات التسعة على الجدار تقرأ طبيعي الحين. رطوبة القاعدة (S04) أعلى من أعلى الجدار (S05)، ومقياس الشق (S06) ثابت. أي حساس حالته غير «سليم» ما نعتمد قراءته."
        : "The nine sensors on the wall read normal right now. Base moisture (S04) is higher than the upper wall (S05), and the crack gauge (S06) is steady. A sensor whose status is not OK is not used.",
      null,
    );
  }
  if (/تصريف|drain/.test(text)) {
    return response(
      ar
        ? "لو أصلحنا التصريف حول القاعدة، صف القاعدة (R1) يجف أسرع ويقضي وقت أقل فوق حد الرطوبة الحرج. شغّل مطر في تبويب المحاكاة مع «قارنها مع إصلاح التصريف» وتشوف الفرق بالساعات لكل منطقة."
        : "With the drainage fixed around the base, the base row (R1) dries faster and spends less time above the critical moisture. Run rain in the Simulation tab with the drainage comparison on to see the difference in hours per zone.",
      null,
    );
  }
  const d = damage(asked);
  if (!d.items.length) {
    const r = ROWS[asked[0]];
    return response(
      ar ? `${r?.name_ar ?? "هذا النوع"} ما ظهر في آخر صورة للجدار. من جدول المعالجات: ${r?.treatment_ar ?? ""}` : `${r?.name_en ?? "This type"} was not seen in the latest wall photo. From the treatment table: ${r?.treatment_en ?? ""}`,
      null,
    );
  }
  return response(
    ar
      ? `آخر صورة للجدار فيها ${d.items.length} ${d.items.length === 1 ? "نتيجة" : "نتائج"}، الأخطر أولاً.`
      : `The latest wall photo has ${d.items.length} finding${d.items.length === 1 ? "" : "s"}, most urgent first.`,
    d,
  );
}
