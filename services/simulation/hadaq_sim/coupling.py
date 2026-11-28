"""Approved findings change their zone in the moisture model (B3). Every effect and number here is ASSUMED.

- base erosion: the eroded base soaks up more water from the ground (capillary uptake) and from the surface
- plaster loss and cracks: bare or cracked earth absorbs more rain
- rain grooves: a groove concentrates the runoff onto its zone
- voids and burrows: a void dries slower

Only findings the conservator did not reject count (the core sends the non-rejected findings of the wall's last approved
inspection). The corrected type and severity win over the detector's. Each applied effect is listed in the result.
"""

from __future__ import annotations

from dataclasses import replace
from typing import Any

from hadaq_sim.moisture import NO_CHANGE, WallParams, ZoneFactors

# per severity step (1, 2, 3). ASSUMED.
EFFECTS: dict[str, dict[str, float]] = {
    "base_erosion": {"capillary": 0.5, "absorb": 0.15},
    "plaster_loss": {"absorb": 0.25},
    "crack": {"absorb": 0.15},
    "rain_grooves": {"incoming": 0.3},
    "voids_burrows": {"drying": -0.15},
}
WHY_EN = {
    "base_erosion": "eroded base soaks up more from the ground",
    "plaster_loss": "bare earth absorbs more rain",
    "crack": "a crack lets more water in",
    "rain_grooves": "the groove concentrates runoff",
    "voids_burrows": "the void dries slower",
}
WHY_AR = {
    "base_erosion": "القاعدة المتآكلة تمتص ماء أكثر من الأرض",
    "plaster_loss": "الطين المكشوف يمتص مطراً أكثر",
    "crack": "الشق يُدخل ماء أكثر",
    "rain_grooves": "الأخدود يركّز جريان الماء",
    "voids_burrows": "الفجوة تجف أبطأ",
}


def _zone(zone_id: str) -> tuple[int, int] | None:
    tail = zone_id.split("-")[-1]
    if not tail.startswith("R") or "C" not in tail:
        return None
    row, col = tail[1:].split("C")
    return int(row), int(col)


def _value(f: dict[str, Any], key: str, corrected: str) -> Any:
    review = f.get("review") or {}
    return review.get(corrected) or f.get(key)


def apply_findings(params: WallParams, findings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Set params.zone_factors from approved findings. Returns the effects applied (also added to the assumptions)."""
    applied = []
    for f in findings:
        if (f.get("review") or {}).get("status") == "rejected":
            continue
        kind = _value(f, "damage_type", "corrected_type")
        severity = int(_value(f, "severity", "corrected_severity") or 1)
        zone = _zone(f.get("zone_id", ""))
        if kind not in EFFECTS or zone is None or not (1 <= zone[0] <= params.rows and 1 <= zone[1] <= params.cols):
            continue
        current = params.zone_factors.get(zone, NO_CHANGE)
        changes = {k: max(0.1, getattr(current, k) * (1 + step * severity)) for k, step in EFFECTS[kind].items()}
        params.zone_factors[zone] = replace(current, **changes)
        effect = ", ".join(f"{k} x{1 + step * severity:.2f}" for k, step in EFFECTS[kind].items())
        applied.append({
            "finding_id": f.get("finding_id"), "zone_id": f.get("zone_id"), "damage_type": kind, "severity": severity,
            "effect": effect, "why_en": WHY_EN[kind], "why_ar": WHY_AR[kind],
        })
        params.assumptions.append(
            f"Coupling (ASSUMED): {kind} severity {severity} at R{zone[0]}C{zone[1]}: {WHY_EN[kind]} ({effect})."
        )
    return applied


def zone_factors_of(params: WallParams) -> dict[str, ZoneFactors]:
    return {f"R{r}C{c}": z for (r, c), z in params.zone_factors.items()}
