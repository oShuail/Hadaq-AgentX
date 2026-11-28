"""Split a COCO file into train / valid / test BY WALL (A1 step 4): photos of one wall never land in two splits.

    python tools/split_by_wall.py data/labels_coco.json data/raw_photos data/datasets/turaif_v1

Photos live in one folder per wall (data/raw_photos/<wall_name>/...). Writes the layout RF-DETR expects,
<out>/<split>/_annotations.coco.json + images, and prints the instance count per class and split (post it in the chat).
data/ is git-ignored: zip the dataset to the team Drive. DGDA images stay on our machines.
"""

from __future__ import annotations

import json
import math
import random
import shutil
import sys
from collections import defaultdict
from pathlib import Path

SHARES = (0.70, 0.15, 0.15)


def wall_of(file_name: str) -> str:
    return Path(file_name).parts[0]


def plan(walls: list[str], seed: int = 7) -> dict[str, list[str]]:
    """70/15/15 by wall. With 3 or more walls every split gets at least one."""
    walls = sorted(walls)
    random.Random(seed).shuffle(walls)
    n = len(walls)
    if n < 3:
        raise ValueError(f"need at least 3 walls to split by wall, got {n}")
    half_up = lambda x: math.floor(x + 0.5)  # noqa: E731 (Python's round() goes to even: 8.5 -> 8)
    cut1 = min(max(1, half_up(n * SHARES[0])), n - 2)
    cut2 = min(max(cut1 + 1, half_up(n * (SHARES[0] + SHARES[1]))), n - 1)
    return {"train": walls[:cut1], "valid": walls[cut1:cut2], "test": walls[cut2:]}


def split(coco: dict, seed: int = 7) -> dict[str, dict]:
    """The three COCO files (file names flattened: wall/photo.jpg -> wall__photo.jpg)."""
    by_wall: dict[str, list[dict]] = defaultdict(list)
    for img in coco["images"]:
        by_wall[wall_of(img["file_name"])].append(img)
    anns_by_img: dict[int, list[dict]] = defaultdict(list)
    for a in coco["annotations"]:
        anns_by_img[a["image_id"]].append(a)
    out = {}
    for name, wall_names in plan(list(by_wall), seed).items():
        imgs = [dict(i, source=i["file_name"], file_name=i["file_name"].replace("/", "__")) for w in wall_names for i in by_wall[w]]
        anns = [a for i in imgs for a in anns_by_img[i["id"]]]
        out[name] = {"walls": wall_names, "images": imgs, "annotations": anns, "categories": coco["categories"]}
    return out


def counts(part: dict) -> dict[str, int]:
    names = {c["id"]: c["name"] for c in part["categories"]}
    c: dict[str, int] = defaultdict(int)
    for a in part["annotations"]:
        c[names[a["category_id"]]] += 1
    return dict(sorted(c.items()))


def main(coco_path: str, img_root: str, out: str) -> None:
    coco = json.loads(Path(coco_path).read_text(encoding="utf-8"))
    for name, part in split(coco).items():
        d = Path(out) / name
        d.mkdir(parents=True, exist_ok=True)
        for img in part["images"]:
            shutil.copy(Path(img_root) / img.pop("source"), d / img["file_name"])
        walls = part.pop("walls")
        (d / "_annotations.coco.json").write_text(json.dumps(part), encoding="utf-8")
        print(f"{name}: walls {walls}, {len(part['images'])} photos, {counts(part)}")
    missing = [c["name"] for c in coco["categories"]
               if not all(counts(json.loads((Path(out) / s / "_annotations.coco.json").read_text())).get(c["name"]) for s in ("train", "test"))]
    if missing:
        print(f"WARNING: no instances in train or test for {missing} (A1 'Done when' needs every class in both)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
