"""Priority and escalation for one finding (task B2). Replaces priority_fallback.py.

What comes from DGDA (Q&A):
- Q4, the six criteria in their order: safety, active damage, water before the rainy season, severity and area, value of
  the element, location. Water-related damage named there: blocked scuppers, damaged wall tops, base erosion.
- Q14, the four levels: urgent (a risk to safety or stability), high (active damage or an active water source),
  medium (stable and limited), low (surface damage that is not developing). Widening cracks, eroded bases that weaken
  the load and parts that can fall on visitors are escalated at once.

What is OURS and ASSUMED (one place each, below): how each criterion is scored 0..1, the weights, which damage types
count as a stability threat, a fall risk or water-related, and the severity cut-offs in the escalation rules.

Forecast input: zones the simulation (B3) expects to cross the critical moisture line in the next 7 days. Such a zone
is "water before rain" in the strongest sense, so its finding is at least high.

    prioritize(finding: Finding, wall: WallInfo, forecast: Mapping[str, float] | None = None) -> Priority
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping

from hadaq_schemas.inspection import (
    DAMAGE_NAMES_AR,
    SEVERITY_NAMES_AR,
    Finding,
    Priority,
    PriorityCriteria,
    WallInfo,
)

from hadaq_agents import knowledge as KB

METHOD = "DGDA criteria (Q4) and levels (Q14); scores, weights and rules ASSUMED (hadaq_agents.priority)"

# Weights in DGDA's order of criteria (Q4). ASSUMED: change them here only.
WEIGHTS = {"safety": 30, "active": 20, "water_before_rain": 15, "severity_x_area": 15, "value": 10, "location": 10}

# Which damage types count as what. ASSUMED mapping onto DGDA's words.
STABILITY_TYPES = {"structural_deformation", "base_erosion", "crack"}  # Q14: threat to structural stability
FALL_RISK_TYPES = {"plaster_loss", "parapet_loss", "crack", "base_erosion"}  # Q14: parts that can fall on visitors
WATER_TYPES = {"base_erosion", "rain_grooves", "salt_efflorescence", "biological_growth", "parapet_loss"}  # Q4 (wall tops)
DECORATIVE_TYPES = {"parapet_loss"}  # Q14: risk of losing an original or decorative element for good

ACTIVE_BY_CHANGE = {"grown": 1.0, "new": 0.5, None: 0.5, "unchanged": 0.0, "repaired": 0.0}  # unknown counts as maybe
VALUE_BY_FABRIC = {"original": 1.0, "mixed": 0.6, "unknown": 0.5, "restored": 0.2}
SEVERITY_EN = {1: "light", 2: "moderate", 3: "severe"}
LEVEL_ORDER = ["low", "medium", "high", "urgent"]


def _short(zone_id: str) -> str:
    return zone_id.split("-")[-1]


def normalize_forecast(forecast: Mapping[str, float] | Iterable[str] | None) -> dict[str, float | None]:
    """Zone -> first forecast hour above critical, keyed by the short zone id (R1C4). Accepts a mapping or a list."""
    if not forecast:
        return {}
    if isinstance(forecast, Mapping):
        return {_short(z): (None if h is None else float(h)) for z, h in forecast.items()}
    return {_short(z): None for z in forecast}


def criteria(finding: Finding, wall: WallInfo, crossing: bool = False) -> PriorityCriteria:
    kind, sev = finding.effective_type, finding.effective_severity
    if kind == "structural_deformation" or (kind in STABILITY_TYPES and sev == 3):
        safety = 1.0
    elif kind in STABILITY_TYPES or (kind in FALL_RISK_TYPES and wall.visitor_route):
        safety = 0.5
    else:
        safety = 0.0
    wall_area = wall.width_m * wall.height_m
    share = min(1.0, (finding.area_m2 or 0) / wall_area * 10) if finding.area_m2 and wall_area > 0 else 0.5
    location = 1.0 if wall.visitor_route else 0.7 if wall.main_facade else 0.3
    water = 1.0 if crossing else 0.6 if kind in WATER_TYPES else 0.0
    return PriorityCriteria(
        safety=safety,
        active=ACTIVE_BY_CHANGE.get(finding.change, 0.5),
        water_before_rain=water,
        severity_x_area=round(sev / 3 * 0.7 + share * 0.3, 2),
        value=VALUE_BY_FABRIC[wall.original_fabric],
        location=location,
    )


def escalation(finding: Finding, wall: WallInfo, c: PriorityCriteria, crossing: bool = False) -> str:
    """DGDA's Q14 levels. The cut-offs (severity 2 or 3) are ASSUMED."""
    kind, sev = finding.effective_type, finding.effective_severity
    widening = kind == "crack" and finding.change == "grown" and sev >= 2  # Q14: a crack that widens
    falls_on_visitors = wall.visitor_route and sev == 3 and kind in FALL_RISK_TYPES  # Q14: safety
    if c.safety >= 1.0 or widening or falls_on_visitors:
        return "urgent"
    level = "medium" if sev >= 2 else "low"
    if finding.change == "grown" or (kind in WATER_TYPES and sev >= 2) or crossing:
        level = "high"  # Q14: active damage, or an active water source before the rains
    if kind in DECORATIVE_TYPES and wall.original_fabric == "original" and sev >= 2:
        level = max(level, "high", key=LEVEL_ORDER.index)  # Q14: risk of losing an original element for good
    return level


def prioritize(finding: Finding, wall: WallInfo, forecast: Mapping[str, float] | Iterable[str] | None = None) -> Priority:
    crossings = normalize_forecast(forecast)
    zone = _short(finding.zone_id)
    crossing = zone in crossings
    c = criteria(finding, wall, crossing)
    score = sum(WEIGHTS[k] * getattr(c, k) for k in WEIGHTS) / sum(WEIGHTS.values()) * 100
    level = escalation(finding, wall, c, crossing)
    kind, sev = finding.effective_type, finding.effective_severity
    name_en = KB.types().get(kind, {}).get("name_en", kind.replace("_", " "))
    ar = [f"{DAMAGE_NAMES_AR.get(kind, kind)} (الشدة: {SEVERITY_NAMES_AR[sev]})"]
    en = [f"{SEVERITY_EN[sev].capitalize()} {name_en.lower()}"]
    if c.safety >= 1.0:
        ar.append("يهدد ثبات الجدار")
        en.append("threatens the wall's stability")
    if finding.change == "grown":
        ar.append("نشط ويتسع")
        en.append("active and growing")
    if crossing:
        hour = crossings[zone]
        when_ar = f" بعد نحو {round(hour)} ساعة" if hour is not None else ""
        when_en = f" in about {round(hour)} h" if hour is not None else ""
        ar.append(f"يتوقع أن تتجاوز رطوبة المنطقة الحد الحرج خلال 7 أيام{when_ar}، يعالج قبل المطر")
        en.append(f"the forecast takes this zone above critical moisture within 7 days{when_en}; treat before the rain")
    elif kind in WATER_TYPES:
        ar.append("مرتبط بالماء، يعالج قبل موسم الأمطار")
        en.append("water-related, treat before the rainy season")
    if wall.visitor_route:
        ar.append("على مسار الزوار")
        en.append("on a visitor route")
    return Priority(
        score=round(score, 1),
        criteria=c,
        escalation=level,
        reason_ar="، ".join(ar),
        reason_en=", ".join(en),
        method=METHOD,
    )
