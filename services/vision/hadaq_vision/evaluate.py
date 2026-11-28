"""Per-class recall and precision on the held-out TEST walls, at the per-class thresholds (A4).

    python -m hadaq_vision.evaluate --data data/datasets/turaif_v1/test \\
        --checkpoint data/models/turaif_v1/checkpoint_best_total.pth --out services/vision/eval/turaif_v1

Writes report.json and confusion.png (small, no site images: commit them). Recall first: a missed damage costs more than
a false alarm (DGDA Q9). Run it only on walls the model never saw (tools/split_by_wall.py), or the numbers are fake.
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from datetime import date
from pathlib import Path

from hadaq_vision.detect import GLOSSARY_CLASSES, RawDetection
from hadaq_vision.thresholds import IOU_MATCH, ground_truth, iou


def score(images: list[dict], gts: dict[int, list[tuple[str, list[float]]]], detect) -> tuple[dict, dict, dict, dict]:
    """tp, fp, fn per class and the confusion counts (true, predicted). `detect(image) -> list[RawDetection]`."""
    tp: dict[str, int] = defaultdict(int)
    fp: dict[str, int] = defaultdict(int)
    fn: dict[str, int] = defaultdict(int)
    confusion: dict[tuple[str, str], int] = defaultdict(int)
    for img in images:
        truth = gts.get(img["id"], [])
        preds: list[RawDetection] = sorted(detect(img), key=lambda d: -d.confidence)
        used: set[int] = set()
        for d in preds:
            best, best_j = 0.0, None
            for j, (_, gbox) in enumerate(truth):
                if j in used:
                    continue
                o = iou(d.bbox_xyxy, gbox)
                if o > best:
                    best, best_j = o, j
            if best_j is not None and best >= IOU_MATCH:
                used.add(best_j)
                true_cls = truth[best_j][0]
                confusion[(true_cls, d.cls)] += 1
                if true_cls == d.cls:
                    tp[d.cls] += 1
                else:
                    fp[d.cls] += 1
                    fn[true_cls] += 1
            else:
                fp[d.cls] += 1
                confusion[("none", d.cls)] += 1
        for j, (gcls, _) in enumerate(truth):
            if j not in used:
                fn[gcls] += 1
                confusion[(gcls, "missed")] += 1
    return tp, fp, fn, confusion


def rows(tp: dict, fp: dict, fn: dict, classes: list[str] = GLOSSARY_CLASSES) -> list[dict]:
    out = []
    for c in classes:
        n = tp[c] + fn[c]
        out.append({"class": c, "instances": n,
                    "recall": round(tp[c] / n, 3) if n else None,
                    "precision": round(tp[c] / (tp[c] + fp[c]), 3) if (tp[c] + fp[c]) else None})
    return out


def plot_confusion(confusion: dict, path: Path, classes: list[str] = GLOSSARY_CLASSES) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    true_rows, pred_cols = classes + ["none"], classes + ["missed"]
    grid = [[confusion.get((t, q), 0) for q in pred_cols] for t in true_rows]
    fig, ax = plt.subplots(figsize=(8, 6.5))
    ax.imshow(grid, cmap="Greens")
    ax.set_xticks(range(len(pred_cols)), pred_cols, rotation=40, ha="right")
    ax.set_yticks(range(len(true_rows)), true_rows)
    ax.set_xlabel("predicted")
    ax.set_ylabel("expert label")
    for i, row in enumerate(grid):
        for j, v in enumerate(row):
            if v:
                ax.text(j, i, v, ha="center", va="center")
    ax.set_title("Held-out walls (our labels)")
    fig.tight_layout()
    fig.savefig(path, dpi=160)


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--data", required=True, help="the TEST split folder (_annotations.coco.json + images)")
    p.add_argument("--checkpoint", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args(argv)

    from hadaq_vision.detect import RfdetrDetector  # heavy, only here

    coco = json.loads((Path(a.data) / "_annotations.coco.json").read_text(encoding="utf-8"))
    det = RfdetrDetector(a.checkpoint)  # uses services/vision/thresholds.json
    tp, fp, fn, confusion = score(coco["images"], ground_truth(coco), lambda img: det.detect(Path(a.data) / img["file_name"]))
    table = rows(tp, fp, fn)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    report = {"checkpoint": a.checkpoint, "date": date.today().isoformat(), "split": a.data, "images": len(coco["images"]),
              "iou_match": IOU_MATCH, "thresholds": det.per_class, "per_class": table,
              "confusion": [{"true": t, "pred": q, "n": n} for (t, q), n in sorted(confusion.items())]}
    (out / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    for r in table:
        print(f"{r['class']:<20}{r['instances']:>5}  recall {r['recall']}  precision {r['precision']}")
    plot_confusion(confusion, out / "confusion.png")


if __name__ == "__main__":
    main()
