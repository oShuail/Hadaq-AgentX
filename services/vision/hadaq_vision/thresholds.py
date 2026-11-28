"""Per-class confidence thresholds, recall first (A2 step 4): on the VALID split, the highest threshold per class that
keeps recall at least 0.8. DGDA (Q9): a missed damage is worse than a false alarm.

    python -m hadaq_vision.thresholds --data data/datasets/turaif_v1/valid \\
        --checkpoint data/models/turaif_v1/checkpoint_best_total.pth

Writes services/vision/thresholds.json, which RfdetrDetector reads. IoU 0.3 is loose on purpose: a crack box that
roughly covers the crack counts.
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

from hadaq_vision.detect import THRESHOLDS_FILE

TARGET_RECALL = 0.8
IOU_MATCH = 0.3
GRID = [x / 100 for x in range(95, 4, -5)]  # 0.95, 0.90, ..., 0.05


def iou(a: list[float], b: list[float]) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def ground_truth(coco: dict) -> dict[int, list[tuple[str, list[float]]]]:
    """image id -> [(class, [x0, y0, x1, y1])] from a COCO file."""
    names = {c["id"]: c["name"] for c in coco["categories"]}
    gts: dict[int, list[tuple[str, list[float]]]] = defaultdict(list)
    for ann in coco["annotations"]:
        x, y, w, h = ann["bbox"]
        gts[ann["image_id"]].append((names[ann["category_id"]], [x, y, x + w, y + h]))
    return gts


def match_same_class(preds: list[tuple[str, float, list[float]]], gts: list[tuple[str, list[float]]]
                     ) -> list[tuple[str, float, bool]]:
    """Greedy by confidence: each prediction matches at most one unused box of its own class (IoU >= 0.3)."""
    used: set[int] = set()
    out = []
    for cls, score, box in sorted(preds, key=lambda p: -p[1]):
        hit = next((j for j, (gcls, gbox) in enumerate(gts)
                    if j not in used and gcls == cls and iou(box, gbox) >= IOU_MATCH), None)
        if hit is not None:
            used.add(hit)
        out.append((cls, score, hit is not None))
    return out


def pick(matched: list[tuple[str, float, bool]], totals: dict[str, int], target: float = TARGET_RECALL) -> dict[str, float]:
    """For each class, the highest grid threshold whose recall is >= target (0.05 when none reaches it)."""
    thresholds = {}
    for cls, total in totals.items():
        best = GRID[-1]
        for t in GRID:
            tp = sum(1 for c, s, m in matched if c == cls and s >= t and m)
            if total and tp / total >= target:
                best = t
                break
        thresholds[cls] = best
    return thresholds


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--data", required=True, help="a split folder with _annotations.coco.json (the VALID split)")
    p.add_argument("--checkpoint", required=True)
    p.add_argument("--out", default=str(THRESHOLDS_FILE))
    a = p.parse_args(argv)

    import rfdetr  # heavy, only here

    coco = json.loads((Path(a.data) / "_annotations.coco.json").read_text(encoding="utf-8"))
    gts = ground_truth(coco)
    model = rfdetr.from_checkpoint(a.checkpoint)
    names = getattr(model, "class_names", None)
    names = list(names.values()) if isinstance(names, dict) else list(names or [])
    matched = []
    for img in coco["images"]:
        det = model.predict(str(Path(a.data) / img["file_name"]), threshold=0.05)
        preds = []
        for i in range(len(det)):
            cid = int(det.class_id[i])
            cls = (names[cid] if cid < len(names) else str(cid)).lower().replace(" ", "_")
            preds.append((cls, float(det.confidence[i]), [float(v) for v in det.xyxy[i]]))
        matched += match_same_class(preds, gts[img["id"]])
    totals: dict[str, int] = defaultdict(int)
    for items in gts.values():
        for gcls, _ in items:
            totals[gcls] += 1
    thresholds = pick(matched, totals)
    Path(a.out).write_text(json.dumps(thresholds, indent=2) + "\n", encoding="utf-8")
    print(thresholds)


if __name__ == "__main__":
    main()
