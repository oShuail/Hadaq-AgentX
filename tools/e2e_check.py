"""The whole loop against running services, as on demo day (task E1, without the phone).

    python tools/e2e_check.py --core http://localhost:8080

Needs: the core (AI_MODE=remote, SIM_URL set, DEMO_CAMERA=false, DEMO_VISION=false), the AI worker (make ai) and the
simulation service (make simsvc). It plays the phone and the conservator:

 1. registry and the surveyor's survey
 2. a photo of W01 with corners (multipart file + meta), then the same client_uuid again: stored once
 3. waits for analyzed: findings in wall metres with priority, look-alikes, cited work orders; rectified JPEG
 4. a surveyor cannot review (403); approve before review is refused (409)
 5. the conservator corrects one finding, accepts the rest, approves
 6. site priority for the site manager
 7. simulations through the core: baseline and drainage_fixed on the same storm (the simulation service, with the
    approved findings coupled), then the 7-day forecast
 8. a second photo: findings that were approved come back "unchanged"

The photo is generated (a plain wall texture) and the detector is the mock unless HADAQ_DETECTOR=rfdetr, so every
finding is labelled synthetic. This checks the plumbing, never the accuracy. Exit code 1 on the first failure.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import httpx
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
EXAMPLES = ROOT / "contracts" / "v2" / "examples"
CLOSING_AR = "القرار النهائي للمختص"
ROWS: list[tuple[str, str]] = []


def check(ok: bool, what: str, detail: str = "") -> None:
    ROWS.append(("pass" if ok else "FAIL", what + (f": {detail}" if detail else "")))
    print(("PASS " if ok else "FAIL ") + what + (f"  ({detail})" if detail else ""), flush=True)
    if not ok:
        report()
        sys.exit(1)


def report() -> None:
    summary = os.getenv("GITHUB_STEP_SUMMARY")
    if not summary:
        return
    with open(summary, "a", encoding="utf-8") as out:
        out.write("## Whole loop (tools/e2e_check.py)\n\n| Result | Check |\n| --- | --- |\n")
        out.writelines(f"| {r} | {w} |\n" for r, w in ROWS)


def photo() -> bytes:
    """A plain earth-coloured wall, 4032 x 3024, with some texture. No faces, no real damage."""
    rng = np.random.default_rng(7)
    img = np.full((3024, 4032, 3), (120, 160, 190), np.uint8)
    noise = rng.integers(-18, 18, size=(3024 // 8, 4032 // 8, 1), dtype=np.int16)
    img = np.clip(img.astype(np.int16) + cv2.resize(noise, (4032, 3024))[..., None], 0, 255).astype(np.uint8)
    ok, jpg = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return jpg.tobytes()


class Core:
    def __init__(self, base: str) -> None:
        self.http = httpx.Client(base_url=base.rstrip("/"), timeout=30)

    def get(self, path: str, user: str = "surveyor", **kw) -> httpx.Response:
        return self.http.get(path, headers={"X-Hadaq-User": user}, **kw)

    def post(self, path: str, user: str = "surveyor", **kw) -> httpx.Response:
        return self.http.post(path, headers={"X-Hadaq-User": user}, **kw)

    def patch(self, path: str, user: str, **kw) -> httpx.Response:
        return self.http.patch(path, headers={"X-Hadaq-User": user}, **kw)

    def upload(self, meta: dict, image: bytes) -> httpx.Response:
        files = {"file": ("wall.jpg", image, "image/jpeg"), "meta": (None, json.dumps(meta), "application/json")}
        return self.post("/api/v2/captures", files=files)

    def wait_capture(self, capture_id: str, seconds: float = 90) -> dict:
        end = time.time() + seconds
        while time.time() < end:
            cap = self.get(f"/api/v2/captures/{capture_id}").json()
            if cap["status"] in ("analyzed", "failed", "rejected"):
                return cap
            time.sleep(0.5)
        return cap

    def simulate(self, scenario: str, weather: dict, seconds: float = 120) -> dict:
        body = {"building_id": "B01", "wall_id": "W01", "scenario": scenario, "weather": weather, "requested_by": "e2e"}
        started = self.post("/api/v2/simulations", user="site_manager", json=body)
        check(started.status_code == 200, f"simulation {scenario} ({weather['mode']}) starts", str(started.status_code))
        run_id = started.json()["run_id"]
        end = time.time() + seconds
        while time.time() < end:
            run = self.get(f"/simulations/{run_id}").json()
            if run["status"] in ("done", "failed"):
                return run
            time.sleep(0.5)
        return run


def capture_meta(survey_id: str | None, client_uuid: str) -> dict:
    meta = json.loads((EXAMPLES / "capture_meta.json").read_text(encoding="utf-8"))
    meta.update(client_uuid=client_uuid, survey_id=survey_id, faces_hidden=None, provenance="synthetic",
                captured_at=datetime.now(timezone(timedelta(hours=3))).isoformat(timespec="seconds"))
    return meta


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--core", default="http://localhost:8080")
    args = parser.parse_args()
    core = Core(args.core)

    # 1. registry and survey
    check(core.get("/health").status_code == 200, "core is up")
    registry = core.get("/api/v2/registry").json()
    walls = {w["id"]: w for b in registry["buildings"] for w in b["walls"]}
    check("W01" in walls, "registry has B01-W01", f"{walls['W01']['width_m']} x {walls['W01']['height_m']} m")
    surveys = [s for s in core.get("/api/v2/surveys", params={"assignee": "surveyor"}).json()
               if any(t["wall_id"] == "W01" for t in s["tasks"])]
    check(bool(surveys), "the surveyor has a survey for W01", surveys[0]["survey_id"] if surveys else "")

    # 2. upload, then the same client_uuid again
    image = photo()
    meta = capture_meta(surveys[0]["survey_id"], str(uuid.uuid4()))
    t0 = time.time()
    first = core.upload(meta, image)
    check(first.status_code == 202 and first.json()["duplicate"] is False, "photo accepted (202)", first.json().get("capture_id", ""))
    capture_id = first.json()["capture_id"]
    again = core.upload(meta, image)
    check(again.json()["capture_id"] == capture_id and again.json()["duplicate"] is True,
          "the same client_uuid is stored once (offline retry)")

    # 3. analysed
    cap = core.wait_capture(capture_id)
    seconds = time.time() - t0
    check(cap["status"] == "analyzed", "the AI worker analysed it", f"{seconds:.1f} s from upload to findings; {cap.get('error') or ''}")
    check(cap["scale"] == "absolute" and (cap["px_per_m"] or 0) > 0, "rectified to wall metres", f"{cap['px_per_m']} px/m")
    check(cap["faces_hidden_server"] is not None, "faces checked on the server (the phone sent null)", str(cap["faces_hidden_server"]))
    check((cap.get("summary_ar") or "").endswith(CLOSING_AR), "the agent's Arabic summary reaches the core (O2)",
          (cap.get("summary_ar") or "")[:60])
    rect = core.get(f"/api/v2/captures/{capture_id}/rectified")
    check(rect.status_code == 200 and rect.content[:2] == b"\xff\xd8", "the rectified image opens (JPEG)")
    inspection_id = cap["inspection_id"]
    ins = core.get(f"/api/v2/inspections/{inspection_id}", user="conservator").json()
    findings = [f for f in ins["findings"] if f["capture_id"] == capture_id]
    check(len(findings) > 0, "findings on the wall", f"{len(findings)} findings, {cap['findings_count']} counted")
    width, height = walls["W01"]["width_m"], walls["W01"]["height_m"]
    check(all(0 <= f["box_wall_m"][0] < f["box_wall_m"][2] <= width and 0 <= f["box_wall_m"][1] < f["box_wall_m"][3] <= height
              for f in findings), "every box sits inside the wall, in metres")
    check(all(f.get("priority") and f["priority"]["escalation"] for f in findings), "every finding has a priority (B2)",
          ", ".join(sorted({f["priority"]["escalation"] for f in findings})))
    check(all(f["provenance"] == "synthetic" for f in findings) or os.getenv("HADAQ_DETECTOR") == "rfdetr",
          "mock findings are labelled synthetic")
    check(any(f.get("lookalike") for f in findings), "look-alike questions on the findings (O1)",
          ", ".join(sorted({f["lookalike"]["pair_id"] for f in findings if f.get("lookalike")})))
    orders = [o for o in ins["work_orders"] if set(o["finding_ids"]) & {f["finding_id"] for f in findings}]
    check(len(orders) > 0 and all(o["citation"]["source"] and o["status"] == "draft_needs_field_check" for o in orders),
          "cited work order drafts (B1, verifier)", f"{len(orders)} drafts")

    # 3b. human in the loop (contracts/approval_policy.json): the agent's work is logged, people are asked
    def approvals_for(action_id: str) -> list[dict]:
        for _ in range(40):
            rows = [a for a in core.get("/api/v2/approvals?status=all", "conservator").json()
                    if a["action_id"] == action_id and a.get("capture_id") == capture_id]
            if rows:
                return rows
            time.sleep(0.1)
        return []
    check(any(a["status"] == "auto_done" for a in approvals_for("detect_damage")), "the agent's detection is logged, no approval")
    review_request = approvals_for("approve_inspection")
    check(bool(review_request) and review_request[0]["next_approver"] == "conservator",
          "the damage map waits for the conservation engineer (approvals)")
    urgent = approvals_for("urgent_escalation")
    if urgent:
        uid = urgent[0]["approval_id"]
        check(core.post(f"/api/v2/approvals/{uid}/decision", user="site_manager", json={"decision": "approved"}).status_code == 403,
              "urgent: the site manager waits for the engineer (403)")
        step1 = core.post(f"/api/v2/approvals/{uid}/decision", user="conservator", json={"decision": "approved", "note": "e2e"})
        step2 = core.post(f"/api/v2/approvals/{uid}/decision", user="site_manager", json={"decision": "approved"})
        check(step1.json().get("next_approver") == "site_manager" and step2.json().get("status") == "approved",
              "urgent: engineer, then site manager decide")
    notes = core.get("/api/v2/notifications?role=conservator", "conservator").json()
    check(len(notes) > 0, "the conservation engineer is notified", f"{len(notes)} notifications")

    # 4. roles and order
    one = findings[0]["finding_id"]
    check(core.patch(f"/api/v2/findings/{one}/review", "surveyor", json={"status": "accepted"}).status_code == 403,
          "a surveyor cannot review (403)")
    check(core.post(f"/api/v2/inspections/{inspection_id}/approve", user="conservator").status_code == 409,
          "approve is refused while findings are pending (409)")

    # 5. correct one, accept the rest, approve
    correction = json.loads((EXAMPLES / "review_request.json").read_text(encoding="utf-8"))
    for i, f in enumerate(ins["findings"]):
        body = correction if i == 0 else {"status": "accepted"}
        r = core.patch(f"/api/v2/findings/{f['finding_id']}/review", "conservator", json=body)
        check(r.status_code == 200, f"review {f['finding_id']} ({body['status']})")
    approved = core.post(f"/api/v2/inspections/{inspection_id}/approve", user="conservator")
    check(approved.status_code == 200 and approved.json()["status"] == "approved", "the conservator approves")
    closed = [a for a in core.get("/api/v2/approvals?status=all", "conservator").json()
              if a["action_id"] == "approve_inspection" and a.get("inspection_id") == inspection_id]
    check(bool(closed) and closed[0]["status"] == "approved", "approving the inspection closes its approval request")
    told = core.get("/api/v2/notifications?role=site_manager", "site_manager").json()
    check(any("ready to schedule" in n["title_en"] for n in told), "the site manager is told the work orders are ready")

    # 6. site manager
    rows = core.get("/api/v2/site/priority", user="site_manager").json()
    b01 = next(r for r in rows if r["building_id"] == "B01")
    check(b01["last_survey_at"] is not None and rows[0]["building_id"] == "B01", "site priority puts B01 first",
          f"{b01['worst_escalation']}, {b01['open_findings']} open")

    # 7. simulations through the core, answered by the simulation service
    storm = {"mode": "synthetic_storm", "hours": 96}
    base = core.simulate("baseline", storm)
    check(base["status"] == "done" and base["result"]["engine"] == "bucket_v1", "the core forwards the simulation to :8200 (T5, B3)",
          base["result"].get("engine", base.get("error", "")))
    coupled = base["result"].get("coupling") or []
    check(len(coupled) > 0, "approved findings change their zones (coupling)", ", ".join(c["damage_type"] for c in coupled))
    drained = core.simulate("drainage_fixed", storm)
    base_rows = [z for z in base["result"]["summary"] if z.endswith(("R1C1", "R1C2", "R1C3", "R1C4", "R1C5", "R1C6", "R1C7", "R1C8"))]
    before = sum(base["result"]["summary"][z]["hours_above_threshold"] for z in base_rows)
    after = sum(drained["result"]["summary"][z]["hours_above_threshold"] for z in base_rows)
    check(after < before, "fixing the drainage lowers the base row", f"{before} h -> {after} h above critical (all R1 zones)")
    forecast = core.simulate("baseline", {"mode": "forecast", "hours": 168})
    check(forecast["status"] == "done" and forecast["result"].get("weather_provenance"), "the 7-day forecast runs",
          f"{forecast['result'].get('weather_provenance')}: {forecast['result'].get('weather_source')}")

    # 8. a second photo of the same wall
    second = core.upload(capture_meta(surveys[0]["survey_id"], str(uuid.uuid4())), image)
    cap2 = core.wait_capture(second.json()["capture_id"])
    check(cap2["status"] == "analyzed", "a second photo is analysed")
    ins2 = core.get(f"/api/v2/inspections/{cap2['inspection_id']}", user="conservator").json()
    changes = [f["change"] for f in ins2["findings"] if f["capture_id"] == cap2["capture_id"]]
    check("unchanged" in changes, "findings approved last time come back unchanged", ", ".join(sorted(set(changes))))

    report()
    print(f"\nAll {len(ROWS)} checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
