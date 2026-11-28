"""Send one generated wall photo to the core API, as the surveyor app would, and stop there.

For trying the dashboard without the phone: the photo goes through the AI worker (or the core's mock), and the
findings, the review page, the approvals and the notifications for the engineer and the site manager appear.
Nothing is reviewed or approved (unlike tools/e2e_check.py). The photo is labelled synthetic.

    python tools/send_test_photo.py                       (core on http://localhost:8080)
    python tools/send_test_photo.py --core http://192.168.43.10:8080
"""

from __future__ import annotations

import argparse
import sys
import time
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from e2e_check import Core, capture_meta, photo  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--core", default="http://localhost:8080")
    args = parser.parse_args()
    core = Core(args.core)

    surveys = [s for s in core.get("/api/v2/surveys", params={"assignee": "surveyor"}).json()
               if any(t["wall_id"] == "W01" for t in s["tasks"])]
    meta = capture_meta(surveys[0]["survey_id"] if surveys else None, str(uuid.uuid4()))
    accepted = core.upload(meta, photo())
    if accepted.status_code != 202:
        print(f"upload refused: {accepted.status_code} {accepted.text[:300]}")
        return 1
    capture_id = accepted.json()["capture_id"]
    print(f"sent {capture_id}, waiting for the analysis ...")
    t0 = time.time()
    cap = core.wait_capture(capture_id)
    print(f"{cap['status']} in {time.time() - t0:.1f} s: {cap.get('findings_count', 0)} findings, urgent: {cap.get('urgent')}")
    pending = [a for a in core.get("/api/v2/approvals?status=pending", "conservator").json() if a.get("capture_id") == capture_id]
    for a in pending:
        print(f"  waiting for {a['next_approver']}: {a['title_en']}")
    print(f"review page: /inspection/{cap.get('inspection_id')}  (open it from the web app, or the Approvals tab)")
    return 0 if cap["status"] == "analyzed" else 1


if __name__ == "__main__":
    sys.exit(main())
