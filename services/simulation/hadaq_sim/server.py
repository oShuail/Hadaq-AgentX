"""Simulation service (B3) on :8200: the core API forwards simulations here (SIM_URL, task T5).

    make simsvc   (uvicorn hadaq_sim.server:app --port 8200)

POST /sim/run takes what the core sends (services/core/README.md, "Our choices"):

    {"run_id": "sim_...", "building_id": "B01", "wall": <WallInfo>, "scenario": "baseline",
     "weather": <WeatherSpec, mode replay | synthetic_storm | forecast>, "approved_findings": [<Finding>], "requested_by": "web"}

and answers a SimulationResult plus:
- first_critical_hour: zone -> the first hour at or above the critical moisture (None = never in this run)
- coupling: the approved findings that changed their zone, and how (all ASSUMED)
- weather_provenance: forecast | forecast_cache | replay | synthetic

The weather never fails offline (see hadaq_sim.weather.forecast_with_fallbacks). Every model parameter is ASSUMED.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from hadaq_schemas import SimulationRequest, WeatherSpec, load_registry
from hadaq_sim.coupling import apply_findings
from hadaq_sim.moisture import WallParams, first_critical_hour, run_simulation
from hadaq_sim.weather import resolve_weather

log = logging.getLogger("hadaq_sim.server")
ENGINE = "bucket_v1"  # bucket_v0 plus per-zone factors from approved findings

app = FastAPI(title="Hadaq simulation service", version="1.0")


class SimRunRequest(BaseModel):
    run_id: str | None = None
    building_id: str
    wall: dict[str, Any]  # WallInfo (id, azimuth_deg, rows, cols, ...)
    scenario: str = "baseline"
    weather: WeatherSpec = Field(default_factory=WeatherSpec)
    approved_findings: list[dict[str, Any]] = Field(default_factory=list)
    requested_by: str = "core"


def _site() -> tuple[float, float, str | None]:
    registry = load_registry()
    site = registry.get("site", {})
    center = site.get("center", {"lat": 24.7336, "lon": 46.5725})
    return center["lat"], center["lon"], site.get("demo_storm_date")


@app.get("/sim/health")
def health() -> dict:
    return {"status": "ok", "engine": ENGINE}


@app.post("/sim/run")
def run(req: SimRunRequest) -> dict:
    wall = req.wall
    if "id" not in wall:
        raise HTTPException(422, "wall.id is required")
    lat, lon, storm_date = _site()
    hours, source, provenance = resolve_weather(req.weather, lat, lon, storm_date)
    if not hours:
        raise HTTPException(503, "no weather hours")
    params = WallParams(
        azimuth_deg=float(wall.get("azimuth_deg", 270.0)),
        rows=int(wall.get("rows", 4)),
        cols=int(wall.get("cols", 8)),
    )
    coupling = apply_findings(params, req.approved_findings)
    request = SimulationRequest(building_id=req.building_id, wall_id=wall["id"], scenario=req.scenario,
                                weather=req.weather, requested_by=req.requested_by)
    result = run_simulation(request, hours, params, source)
    out = result.model_dump(mode="json")
    if req.run_id:
        out["run_id"] = req.run_id
    out["engine"] = ENGINE
    out["first_critical_hour"] = {z: first_critical_hour(v, result.threshold) for z, v in result.zones.items()}
    out["coupling"] = coupling
    out["weather_provenance"] = provenance
    if provenance == "synthetic":
        out["provenance"] = "synthetic"  # a made-up storm: never shown as a real forecast
    return out
