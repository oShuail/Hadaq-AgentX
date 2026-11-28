"""AI worker: the core API calls POST /ai/process; we answer 202, then post CaptureResults to callback_url.

It adds its routes to the agents app, so one process on :8100 serves /agents/* and /ai/*.

make ai   (uvicorn hadaq_ai.server:app --port 8100)
Env: HADAQ_DETECTOR=mock|rfdetr, HADAQ_CHECKPOINT=data/models/turaif_v1/checkpoint_best_total.pth

The mock detector draws its boxes for a generated wall, so on real photos its boxes are meaningless:
it only tests the plumbing, and its findings are labeled synthetic.
"""
from __future__ import annotations

import logging
import os
import tempfile
from pathlib import Path

import cv2
import httpx
import numpy as np
from fastapi import BackgroundTasks

from hadaq_agents.server import app
from hadaq_api.privacy import protect
from hadaq_schemas import CaptureResults
from hadaq_schemas.inspection import ProcessRequest
from hadaq_vision.detect import load_detector
from hadaq_vision.findings import label_change, to_findings
from hadaq_vision.rectify import rectify

log = logging.getLogger("hadaq_ai")

BACKEND = os.getenv("HADAQ_DETECTOR", "mock")
CHECKPOINT = os.getenv("HADAQ_CHECKPOINT")
# the real model loads once; the mock is built per photo so its boxes fit the orthophoto
DETECTOR = load_detector(BACKEND, CHECKPOINT) if BACKEND == "rfdetr" else None
DETECTOR_NAME = DETECTOR.name if DETECTOR else "mock-detector"
SYNTHETIC = DETECTOR is None
# The simulation service (B3). When set, priority gets the zones the 7-day forecast takes above critical moisture (B2).
SIM_URL = os.getenv("SIM_URL", "").rstrip("/")
REAL_FORECAST = {"forecast", "forecast_cache"}  # never escalate on a replayed or synthetic storm


def forecast_crossings(req: ProcessRequest) -> dict[str, float] | None:
    """zone -> first hour above critical in the next 7 days, from SIM_URL/sim/run. None when unavailable or not real."""
    if not SIM_URL:
        return None
    body = {
        "run_id": f"sim_fc_{req.capture_id}",
        "building_id": req.wall.building_id,
        "wall": req.wall.model_dump(mode="json"),
        "scenario": "baseline",
        "weather": {"mode": "forecast", "hours": 168},
        "approved_findings": [f.model_dump(mode="json") for f in req.previous_findings],
        "requested_by": "ai_worker",
    }
    try:
        response = httpx.post(f"{SIM_URL}/sim/run", json=body, timeout=15)
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError):
        log.warning("simulation service unreachable: priority runs without forecast crossings")
        return None
    if data.get("weather_provenance") not in REAL_FORECAST:
        return None
    return {zone: hour for zone, hour in (data.get("first_critical_hour") or {}).items() if hour is not None}


@app.get("/ai/health")
def ai_health() -> dict:
    return {"status": "ok", "detector": DETECTOR_NAME, "synthetic": SYNTHETIC}


@app.post("/ai/process", status_code=202)
def process(req: ProcessRequest, background: BackgroundTasks) -> dict:
    background.add_task(run, req)
    return {"accepted": True}


def run(req: ProcessRequest) -> None:
    try:
        results, rectified_jpg = analyse(req)
    except Exception as exc:  # tell the core API instead of failing silently
        log.exception("capture %s failed", req.capture_id)
        results, rectified_jpg = CaptureResults(capture_id=req.capture_id, ok=False, error=str(exc),
                                                detector=DETECTOR_NAME), None
    files = {"results": (None, results.model_dump_json(), "application/json")}
    if rectified_jpg is not None:
        files["rectified"] = ("rectified.jpg", rectified_jpg, "image/jpeg")
    try:
        httpx.post(req.callback_url, files=files, timeout=60).raise_for_status()
    except httpx.HTTPError:
        log.exception("callback for %s failed", req.capture_id)


def analyse(req: ProcessRequest) -> tuple[CaptureResults, bytes]:
    response = httpx.get(req.file_url, timeout=60)
    response.raise_for_status()

    # 1. Hide faces again on the server (the phone may not have done it).
    privacy = protect(response.content, ".jpg")
    image = cv2.imdecode(np.frombuffer(privacy.data, np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("the photo could not be decoded")

    # 2. Rectify to the wall's real size.
    wall = req.wall.model_dump()
    rect = rectify(image, req.corners_px, wall["width_m"], wall["height_m"])

    # 3. Detect on the orthophoto.
    h, w = rect.image.shape[:2]
    detector = DETECTOR or load_detector("mock", wall_bbox_px=[0, 0, w, h])
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / f"{req.capture_id}.jpg"
        cv2.imwrite(str(path), rect.image)
        raw = detector.detect(path)

    # 4. Findings in wall metres.
    findings = to_findings(raw, rect, wall, req.wall.building_id, req.capture_id, DETECTOR_NAME, SYNTHETIC)
    ok, jpg = cv2.imencode(".jpg", rect.image, [cv2.IMWRITE_JPEG_QUALITY, 88])
    rectified = jpg.tobytes() if ok else None
    px_per_m = round(rect.px_per_m, 2)

    # 5. Agent chain (O2): change, look-alikes, priority, cited work orders, verifier, summary.
    try:
        from hadaq_agents.chain import process as run_chain
    except ImportError:
        log.warning("hadaq_agents.chain not ready yet: sending findings only")
    else:
        return run_chain(req, findings, detector=DETECTOR_NAME, scale=rect.scale, px_per_m=px_per_m,
                         faces_hidden_server=privacy.faces_hidden, forecast=forecast_crossings(req)), rectified

    label_change(findings, req.previous_findings)
    return CaptureResults(
        capture_id=req.capture_id, scale=rect.scale, px_per_m=px_per_m,
        faces_hidden_server=privacy.faces_hidden, findings=findings, detector=DETECTOR_NAME,
    ), rectified
