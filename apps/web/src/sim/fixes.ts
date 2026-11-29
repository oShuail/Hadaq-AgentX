// What to do about one wall zone after a simulation (owner: Omar): two or three short steps for the hazard at that
// height on the wall, then the damage already seen there (the agent's treatment table, the same source as the chat's
// damage cards). Plain words, a step each; the specialist still decides (Approvals tab).
import table from "../../../../services/agents/hadaq_agents/treatments.json";
import type { Hazard } from "./hazards";

type Pair = [string, string]; // [en, ar]

interface Row {
  id: string;
  name_ar: string;
  name_en: string;
  first_step_ar?: string;
  first_step_en?: string;
  materials_ar: string[];
  materials_en: string[];
  refer_to_engineer: boolean;
}

const ROWS = Object.fromEntries((table.damage_types as Row[]).map((r) => [r.id, r]));

// by hazard and by where the zone sits: base (row 1), top (last row) or the middle
const STEPS: Record<Hazard, { base: Pair[]; top: Pair[]; middle: Pair[]; after: Pair; materials: Pair[] }> = {
  rain: {
    base: [
      ["Before the rain: clear the drains and lead water away from the base", "قبل المطر: نظّف مجاري التصريف وأبعد الماء عن القاعدة"],
      ["Cover the base with a temporary cover that breathes (not sealed plastic)", "غطِّ القاعدة بغطاء مؤقت يتنفس (مو بلاستيك محكم)"],
    ],
    top: [
      ["Before the rain: cover the wall top and parapet with a temporary cap", "قبل المطر: غطِّ رأس الجدار والشرفات بغطاء مؤقت"],
      ["Make sure roof water does not run down the face", "تأكد إن ماء السطح ما يسيل على الواجهة"],
    ],
    middle: [["Before the rain: make sure no water runs down this part of the face", "قبل المطر: تأكد إن ما فيه ماء يسيل على هذا الجزء"]],
    after: ["After the rain: let the mud dry fully before any repair, then check the zone", "بعد المطر: لا ترمم قبل ما يجف الطين تماماً، وبعدها افحص المنطقة"],
    materials: [
      ["Breathable cover", "غطاء يتنفس"],
      ["Sandbags", "أكياس رمل"],
    ],
  },
  sand: {
    base: [
      ["Before the storm: put a temporary wind screen (mesh) in front of the base", "قبل العاصفة: ركّب حاجز رياح مؤقت (شبك) أمام القاعدة"],
      ["The base takes most of the sand: check its plaster right after", "القاعدة تاخذ أغلب الرمل: افحص لياستها بعد العاصفة مباشرة"],
    ],
    top: [["Before the storm: cover loose parapet pieces so the wind cannot strip them", "قبل العاصفة: ثبّت أو غطِّ أجزاء الشرفات المفككة"]],
    middle: [["Before the storm: put a temporary wind screen (mesh) in front of the face", "قبل العاصفة: ركّب حاجز رياح مؤقت (شبك) أمام الواجهة"]],
    after: ["After the storm: renew the worn mud plaster with the same mix", "بعد العاصفة: جدّد اللياسة الطينية المتآكلة بنفس الخلطة"],
    materials: [
      ["Wind mesh", "شبك رياح"],
      ["Local mud plaster", "لياسة طينية محلية"],
    ],
  },
  heat: {
    base: [["Mark the crack ends and measure their width morning and afternoon", "علّم أطراف الشقوق وقِس عرضها الصبح والعصر"]],
    top: [
      ["The top heats most: shade it temporarily at the hottest hours", "الجزء العلوي يسخن أكثر: ظلّله مؤقتاً وقت الذروة"],
      ["Mark the crack ends and measure their width morning and afternoon", "علّم أطراف الشقوق وقِس عرضها الصبح والعصر"],
    ],
    middle: [["Mark the crack ends and measure their width morning and afternoon", "علّم أطراف الشقوق وقِس عرضها الصبح والعصر"]],
    after: ["Do not repair at midday: the mud dries too fast and cracks", "لا ترمم وقت الظهر: الطين ينشف بسرعة ويتشقق"],
    materials: [
      ["Shade cloth", "قماش تظليل"],
      ["Crack gauge", "مقياس شقوق"],
    ],
  },
};

export interface Fix {
  steps: string[];
  materials: string[];
  damageName: string | null; // damage already seen in the zone
  engineer: boolean; // refer to an engineer
}

/** The fix for one zone under one hazard, in the language asked. */
export function fixFor(hazard: Hazard, zoneId: string, rows: number, damageType: string | null | undefined, ar: boolean): Fix {
  const m = zoneId.match(/R(\d+)C\d+$/);
  const r = m ? Number(m[1]) : 0;
  const plan = STEPS[hazard];
  const where = r === 1 ? plan.base : r === rows ? plan.top : plan.middle;
  const pick = (p: Pair) => (ar ? p[1] : p[0]);
  const steps = [...where.map(pick)];
  const row = damageType ? ROWS[damageType] : undefined;
  if (row) {
    const first = ar ? row.first_step_ar : row.first_step_en;
    if (first) steps.push(ar ? `عالج ${row.name_ar}: ${first}` : `Treat the ${row.name_en.toLowerCase()}: ${first}`);
  }
  steps.push(pick(plan.after));
  const materials = [...(row ? (ar ? row.materials_ar : row.materials_en).slice(0, 2) : []), ...plan.materials.map(pick)].slice(0, 4);
  return { steps: steps.slice(0, 4), materials, damageName: row ? (ar ? row.name_ar : row.name_en) : null, engineer: !!row?.refer_to_engineer };
}
