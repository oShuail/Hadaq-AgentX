// What is wrong with the wall, always on the building's 3D model (owner: Omar): moisture, cracks and erosion, one
// marker per zone. The latest damage report, the camera's detections and moisture alerts come first; a fixed set
// for B01 fills in so the facade never looks clean in the demo (say in the presentation that it is simulated).
// Risk is NOT here: it shows only after the agent is asked (building/BuildingPage.tsx).
import type { Detection, HadaqEvent, SimulationResult } from "../types/contracts";
import { DAMAGE_FAMILIES, type DamageItem } from "./damage";

export type ProblemKind = "moisture" | "crack" | "erosion";

export const PROBLEM_KINDS: Record<ProblemKind, { en: string; ar: string; color: string; icon: string }> = {
  moisture: { en: "Moisture", ar: "رطوبة", color: DAMAGE_FAMILIES.water.color, icon: "drop" },
  crack: { en: "Crack", ar: "تشقق", color: DAMAGE_FAMILIES.cracks.color, icon: "crack" },
  erosion: { en: "Erosion", ar: "تآكل", color: DAMAGE_FAMILIES.loss.color, icon: "erosion" },
};

export const PROBLEM_ORDER: ProblemKind[] = ["moisture", "crack", "erosion"];

export interface ProblemItem {
  zoneId: string; // B01-W01-R1C3
  kinds: ProblemKind[]; // most important first
}

/** Damage report type (treatment table id) -> marker kind. */
const KIND_OF_TYPE: Record<string, ProblemKind> = {
  crack: "crack",
  structural_deformation: "crack",
  salt_efflorescence: "moisture",
  biological_growth: "moisture",
  base_erosion: "erosion",
  rain_grooves: "erosion",
  plaster_loss: "erosion",
  voids_burrows: "erosion",
  parapet_loss: "erosion",
};

/** Detector class -> marker kind. */
const KIND_OF_CLS: Record<string, ProblemKind> = {
  crack: "crack",
  moisture_stain: "moisture",
  efflorescence: "moisture",
  erosion: "erosion",
  spalling: "erosion",
};

// B01's standing picture: damp base, a crack in the middle and one high up, an eroded foot at two spots.
const BASELINE: [string, ProblemKind][] = [
  ["R1C3", "moisture"],
  ["R1C6", "moisture"],
  ["R2C5", "crack"],
  ["R3C2", "crack"],
  ["R1C4", "erosion"],
  ["R1C8", "erosion"],
];

export function problemItems(
  buildingId: string,
  wallId: string,
  damage: DamageItem[],
  detections: Detection[],
  events: HadaqEvent[],
  simulation: SimulationResult | null,
): ProblemItem[] {
  const zones = new Map<string, Set<ProblemKind>>();
  const add = (zoneId: string, kind: ProblemKind | undefined) => {
    if (!kind) return;
    const set = zones.get(zoneId) ?? new Set<ProblemKind>();
    set.add(kind);
    zones.set(zoneId, set);
  };

  for (const d of damage) add(d.zone_id, KIND_OF_TYPE[d.damage_type]);
  for (const d of detections) if (d.change !== "repaired") add(d.zone_id, KIND_OF_CLS[d.cls]);
  for (const e of events) {
    if (e.type === "demo_reset") break;
    const zone = e.payload?.zone_id;
    if (e.type === "moisture_anomaly" && typeof zone === "string") add(zone, "moisture");
  }
  if (simulation)
    for (const [zone, values] of Object.entries(simulation.zones))
      if (values.length && Math.max(...values) >= 0.7) add(zone, "moisture");

  if (buildingId === "B01")
    for (const [cell, kind] of BASELINE) {
      const id = `${buildingId}-${wallId}-${cell}`;
      if (!zones.has(id)) add(id, kind);
    }

  return [...zones]
    .filter(([id]) => id.startsWith(`${buildingId}-${wallId}-`))
    .map(([zoneId, set]) => ({ zoneId, kinds: PROBLEM_ORDER.filter((k) => set.has(k)) }));
}

/** Zone -> colour of its first problem (the wall grid's Damage layer when there is no damage report). */
export function problemZoneColors(items: ProblemItem[]): Record<string, string> {
  return Object.fromEntries(items.map((p) => [p.zoneId, PROBLEM_KINDS[p.kinds[0]].color]));
}

/** Small inline SVG icon for a kind (also used in the 3D markers, which are plain DOM). */
export function problemIconSvg(kind: ProblemKind): string {
  const s = 'viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  if (kind === "moisture") return `<svg ${s}><path d="M8 2.2C6 5 4.2 7.2 4.2 9.6a3.8 3.8 0 0 0 7.6 0C11.8 7.2 10 5 8 2.2z" fill="currentColor" stroke="none"/></svg>`;
  if (kind === "crack") return `<svg ${s}><path d="M9.5 1.8 6.6 6.2l3 1.6-3.2 6.4"/></svg>`;
  return `<svg ${s}><path d="M2 12.5h12M3 9.5c1.4-1.2 2.6-1.2 4 0s2.6 1.2 4 0 2.2-1 3 0"/></svg>`;
}
