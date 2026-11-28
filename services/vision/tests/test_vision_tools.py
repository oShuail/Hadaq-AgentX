"""A1, A2, A4 tooling on made-up data only: no model, no site photos, no accuracy numbers."""

import importlib.util
import json
from pathlib import Path

import pytest

from hadaq_vision.detect import GLOSSARY_CLASSES, RawDetection, keep, load_thresholds
from hadaq_vision.evaluate import rows, score
from hadaq_vision.thresholds import ground_truth, iou, match_same_class, pick
from hadaq_vision.train import model_class

TOOLS = Path(__file__).resolve().parents[3] / "tools"


def tool(name: str):
    spec = importlib.util.spec_from_file_location(name, TOOLS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def coco_with_walls(walls: int = 6, photos: int = 2) -> dict:
    cats = [{"id": i + 1, "name": n} for i, n in enumerate(GLOSSARY_CLASSES)]
    images, anns = [], []
    for w in range(walls):
        for k in range(photos):
            img_id = len(images) + 1
            images.append({"id": img_id, "file_name": f"wall{w}/p{k}.jpg", "width": 100, "height": 100})
            for c in cats:
                anns.append({"id": len(anns) + 1, "image_id": img_id, "category_id": c["id"], "bbox": [1, 1, 10, 10]})
    return {"images": images, "annotations": anns, "categories": cats}


def test_split_keeps_each_wall_in_one_split():
    sbw = tool("split_by_wall")
    parts = sbw.split(coco_with_walls(walls=10))
    seen = [w for p in parts.values() for w in p["walls"]]
    assert sorted(seen) == sorted(set(seen)) and len(seen) == 10
    assert [len(parts[s]["walls"]) for s in ("train", "valid", "test")] == [7, 2, 1]
    assert all("__" in i["file_name"] for p in parts.values() for i in p["images"])
    with pytest.raises(ValueError):
        sbw.plan(["a", "b"])
    assert all(len(sbw.plan([f"w{i}" for i in range(n)])[s]) >= 1 for n in (3, 4, 5) for s in ("train", "valid", "test"))


def test_split_writes_the_rfdetr_layout(tmp_path, capsys):
    sbw = tool("split_by_wall")
    coco = coco_with_walls(walls=4, photos=1)
    for img in coco["images"]:
        (tmp_path / "raw" / img["file_name"]).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / "raw" / img["file_name"]).write_bytes(b"\xff\xd8 not a real photo")
    (tmp_path / "labels.json").write_text(json.dumps(coco))
    sbw.main(str(tmp_path / "labels.json"), str(tmp_path / "raw"), str(tmp_path / "out"))
    for s in ("train", "valid", "test"):
        part = json.loads((tmp_path / "out" / s / "_annotations.coco.json").read_text())
        assert part["images"] and all((tmp_path / "out" / s / i["file_name"]).exists() for i in part["images"])
    assert "train: walls" in capsys.readouterr().out


def test_thresholds_pick_the_highest_that_keeps_recall():
    assert iou([0, 0, 10, 10], [0, 0, 10, 10]) == 1.0 and iou([0, 0, 1, 1], [5, 5, 6, 6]) == 0.0
    gts = [("crack", [0, 0, 10, 10]), ("crack", [20, 20, 30, 30]), ("crack", [40, 40, 50, 50]), ("crack", [60, 60, 70, 70]),
           ("crack", [80, 80, 90, 90])]
    preds = [("crack", 0.9, [0, 0, 10, 10]), ("crack", 0.8, [20, 20, 30, 30]), ("crack", 0.6, [40, 40, 50, 50]),
             ("crack", 0.42, [60, 60, 70, 70]), ("crack", 0.9, [200, 200, 210, 210])]
    matched = match_same_class(preds, gts)
    assert sum(m for _, _, m in matched) == 4
    assert pick(matched, {"crack": 5}) == {"crack": 0.4}  # 4 of 5 = 0.8 recall from 0.40 down
    assert pick(matched, {"crack": 5}, target=0.95) == {"crack": 0.05}  # never reached: the lowest


def test_evaluate_counts_and_confusion():
    coco = coco_with_walls(walls=1, photos=1)
    gts = ground_truth(coco)
    hits = [RawDetection("plaster_loss", 0.9, [1, 1, 11, 11]), RawDetection("crack", 0.8, [1, 1, 11, 11]),
            RawDetection("voids_burrows", 0.7, [70, 70, 90, 90])]
    tp, fp, fn, confusion = score(coco["images"], gts, lambda img: hits)
    table = {r["class"]: r for r in rows(tp, fp, fn)}
    assert table["plaster_loss"]["recall"] == 1.0 and table["plaster_loss"]["precision"] == 1.0
    assert table["crack"]["recall"] == 1.0  # the second identical box matched the crack label
    assert table["voids_burrows"]["precision"] == 0.0 and confusion[("none", "voids_burrows")] == 1
    assert confusion[("base_erosion", "missed")] == 1 and table["base_erosion"]["recall"] == 0.0


def test_detector_threshold_rules(tmp_path):
    (tmp_path / "t.json").write_text('{"crack": 0.25}')
    per_class = load_thresholds(tmp_path / "t.json")
    assert keep("crack", 0.3, 0.4, per_class) and not keep("base_erosion", 0.3, 0.4, per_class)
    assert not keep("person", 0.99, 0.4, per_class)  # pretrained COCO classes are never damage
    assert load_thresholds(tmp_path / "missing.json") == {}


def test_train_picks_the_segmentation_class_this_rfdetr_has():
    class Fake:
        RFDETRSegMedium = "medium"
    assert model_class(Fake, "medium") == "medium" and model_class(Fake, "small") == "medium"
    with pytest.raises(SystemExit):
        model_class(object(), "small")
