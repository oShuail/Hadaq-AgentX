"""B3: the simulation service on :8200. Coupling, any row count, offline weather, the /sim/run answer."""

import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from hadaq_schemas import SimulationRequest, WeatherSpec
from hadaq_sim import weather as W
from hadaq_sim.coupling import apply_findings
from hadaq_sim.moisture import WallParams, run_simulation
from hadaq_sim.server import app

EXAMPLES = Path(__file__).resolve().parents[3] / "contracts" / "v2" / "examples"
WALL = json.loads((EXAMPLES / "registry.json").read_text(encoding="utf-8"))["buildings"][0]["walls"][0]
EROSION = {"finding_id": "fnd_test000001", "zone_id": "B01-W01-R1C4", "damage_type": "base_erosion", "severity": 3,
           "review": {"status": "accepted"}}


@pytest.fixture(autouse=True)
def offline(monkeypatch, tmp_path):
    """No network in tests: the forecast and the archive both fail, and the cache is empty."""
    def refuse(*args, **kwargs):
        raise httpx.ConnectError("offline in tests")
    monkeypatch.setattr(W.httpx, "get", refuse)
    monkeypatch.setattr(W, "CACHE_DIR", tmp_path)


def hours_above(findings, scenario="storm_replay", zone="B01-W01-R1C4"):
    weather = W.synthetic_storm(hours=96, peak_mm_h=12, wind_ms=8, wind_dir_deg=270)
    params = WallParams(azimuth_deg=270)
    apply_findings(params, findings)
    request = SimulationRequest(building_id="B01", scenario=scenario, weather=WeatherSpec())
    return run_simulation(request, weather, params, "test storm").summary[zone]


def test_eroded_base_is_wetter_and_drainage_lowers_it():
    clean = hours_above([])
    damaged = hours_above([EROSION])
    drained = hours_above([EROSION], scenario="drainage_fixed")
    assert damaged.hours_above_threshold > clean.hours_above_threshold
    assert damaged.peak_moisture > clean.peak_moisture
    assert drained.hours_above_threshold < damaged.hours_above_threshold


def test_rejected_findings_change_nothing():
    rejected = {**EROSION, "review": {"status": "rejected"}}
    assert hours_above([rejected]) == hours_above([])


def test_any_row_count():
    for rows in (3, 5, 6):
        params = WallParams(azimuth_deg=270, rows=rows, cols=4)
        request = SimulationRequest(building_id="B01", scenario="storm_replay", weather=WeatherSpec())
        result = run_simulation(request, W.synthetic_storm(hours=24), params, "test")
        assert len(result.zones) == rows * 4
    assert WallParams(rows=4).deposition(3) == 1.0 and WallParams(rows=7).deposition(6) == 1.0


def test_forecast_never_fails_offline():
    hours, source, provenance = W.forecast_with_fallbacks(24.7336, 46.5725, 168, storm_date="2023-01-05")
    assert provenance == "synthetic" and len(hours) == 168 and "offline" in source


def test_forecast_uses_the_cache_when_offline(tmp_path):
    cached = W.synthetic_storm(hours=48)
    path = W._forecast_cache(24.7336, 46.5725)
    path.write_text(json.dumps({"fetched_at": "2026-11-28T18:00+03:00",
                                "hours": [{**h.__dict__, "time": h.time.isoformat()} for h in cached]}), encoding="utf-8")
    hours, source, provenance = W.forecast_with_fallbacks(24.7336, 46.5725, 24)
    assert provenance == "forecast_cache" and len(hours) == 24 and "cached" in source


def test_sim_run_answers_a_simulation_result_with_the_extras():
    body = {"run_id": "sim_test0001", "building_id": "B01", "wall": WALL, "scenario": "baseline",
            "weather": {"mode": "synthetic_storm", "hours": 72}, "approved_findings": [EROSION], "requested_by": "test"}
    client = TestClient(app)
    assert client.get("/sim/health").json()["status"] == "ok"
    out = client.post("/sim/run", json=body).json()
    assert out["run_id"] == "sim_test0001" and out["engine"] == "bucket_v1" and len(out["summary"]) == 32
    assert set(out["first_critical_hour"]) == set(out["zones"])
    assert out["coupling"][0]["zone_id"] == "B01-W01-R1C4" and out["weather_provenance"] == "synthetic"
    assert any("Coupling (ASSUMED)" in a for a in out["assumptions"])
    forecast = client.post("/sim/run", json={**body, "weather": {"mode": "forecast", "hours": 168}}).json()
    assert forecast["weather_provenance"] == "synthetic" and forecast["provenance"] == "synthetic"  # offline here
