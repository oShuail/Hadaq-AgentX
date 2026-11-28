// Arabic names the web needs that the registry and the API do not carry (owner: Omar). English stays the registry's.
import type { RiskLevel } from "./types/contracts";

/** Sensors of contracts/building_b01.json, by id. */
export const SENSOR_LABELS_AR: Record<string, string> = {
  "B01-S01": "رطوبة القاعدة (عقدة الطوب)",
  "B01-S02": "الحرارة (عقدة الطوب)",
  "B01-S03": "الرطوبة الجوية (عقدة الطوب)",
  "B01-S04": "رطوبة القاعدة، الجهة الشرقية",
  "B01-S05": "رطوبة أعلى الجدار",
  "B01-S06": "مقياس الشق",
  "B01-S07": "رطوبة القاعدة، الركن الشمالي",
  "B01-S08": "رطوبة منتصف الجدار",
  "B01-S09": "ميلان الجدار (مقياس الميل)",
};

export const sensorLabel = (s: { id: string; label: string }, ar: boolean) => (ar ? SENSOR_LABELS_AR[s.id] ?? s.label : s.label);

export const RISK_NAMES: Record<RiskLevel, { en: string; ar: string }> = {
  low: { en: "low", ar: "منخفضة" },
  medium: { en: "medium", ar: "متوسطة" },
  high: { en: "high", ar: "مرتفعة" },
  very_high: { en: "very high", ar: "مرتفعة جداً" },
};

export const WALL_NAMES_AR: Record<string, string> = { W01: "الواجهة الرئيسية، الجدار الأمامي على الشارع" };

/** "R1C4" in words: row 1 from the base, column 4 from the left. */
export const zoneWords = (zoneId: string, ar: boolean) => {
  const m = zoneId.match(/R(\d+)C(\d+)$/);
  if (!m) return zoneId;
  return ar ? `الصف ${m[1]} من القاعدة، العمود ${m[2]}` : `row ${m[1]} from the base, column ${m[2]}`;
};
