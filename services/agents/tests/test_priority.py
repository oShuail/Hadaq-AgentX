"""B2: priority and escalation (DGDA Q4 criteria, Q14 levels; numbers ASSUMED)."""

import json
from pathlib import Path

from hadaq_agents.priority import WEIGHTS, prioritize
from hadaq_schemas import Finding, WallInfo

EXAMPLES = Path(__file__).resolve().parents[3] / "contracts" / "v2" / "examples"


def example(name: str) -> dict:
    return json.loads((EXAMPLES / name).read_text(encoding="utf-8"))


def wall(**changes) -> WallInfo:
    w = WallInfo.model_validate(example("registry.json")["buildings"][0]["walls"][0])  # B01-W01, visitor route
    return w.model_copy(update=changes)


def finding(**changes) -> Finding:
    data = example("finding.json")
    data.update(lookalike=None, priority=None)
    data.update(changes)
    return Finding.model_validate(data)


def test_contract_example_is_urgent_with_an_arabic_reason():
    p = prioritize(finding(), wall())  # severe base erosion at R1C4, on the visitor route
    assert p.escalation == "urgent"
    assert "تآكل القاعدة" in p.reason_ar and "شديد" in p.reason_ar and "على مسار الزوار" in p.reason_ar
    assert p.criteria.safety == 1.0 and 0 <= p.score <= 100 and "ASSUMED" in p.method


def test_forecast_crossing_makes_a_stable_finding_at_least_high():
    quiet = wall(visitor_route=False, main_facade=False)
    plaster = finding(damage_type="plaster_loss", zone_id="B01-W01-R1C2", severity=1, change="unchanged", area_m2=0.2)
    assert prioritize(plaster, quiet).escalation == "low"
    with_rain = prioritize(plaster, quiet, {"B01-W01-R1C2": 41.0})
    assert with_rain.escalation == "high" and with_rain.criteria.water_before_rain == 1.0
    assert "الحد الحرج خلال 7 أيام" in with_rain.reason_ar and "41" in with_rain.reason_ar
    assert prioritize(plaster, quiet, ["R1C2"]).escalation == "high"  # short ids and plain lists work too
    assert prioritize(plaster, quiet, {"R3C3": 10}).escalation == "low"  # another zone's crossing does not count


def test_low_case_surface_damage_that_is_not_developing():
    quiet = wall(visitor_route=False, main_facade=False, original_fabric="restored")
    hole = finding(damage_type="voids_burrows", zone_id="B01-W01-R3C6", severity=1, change="unchanged", area_m2=0.05)
    p = prioritize(hole, quiet)
    assert p.escalation == "low" and p.criteria.active == 0.0 and p.criteria.safety == 0.0


def test_a_widening_crack_is_escalated_at_once():
    quiet = wall(visitor_route=False, main_facade=False)
    crack = finding(damage_type="crack", zone_id="B01-W01-R2C5", severity=2, change="grown", area_m2=None)
    assert prioritize(crack, quiet).escalation == "urgent"
    assert prioritize(crack.model_copy(update={"severity": 1}), quiet).escalation == "high"  # hairline: active, not structural


def test_weights_follow_dgda_order_and_sum_to_100():
    assert list(WEIGHTS) == ["safety", "active", "water_before_rain", "severity_x_area", "value", "location"]
    assert sum(WEIGHTS.values()) == 100
