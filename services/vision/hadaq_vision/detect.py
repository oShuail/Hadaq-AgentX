"""Defect detectors.

RfdetrDetector  real model (pip install -e "services/vision[rfdetr]"). Fine-tune first (train.py), then pass --checkpoint.
MockDetector    no model: fake but deterministic detections so the whole pipeline can be built and filmed today.
                Its output is labeled provenance "synthetic".
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

from hadaq_vision.demo_frames import STATIC_DAMAGE
from hadaq_vision.demo_frames import WALL_BBOX as DEMO_WALL_BBOX

CLASSES = ["crack", "erosion", "plaster_loss", "moisture_stain", "missing_material"]  # the mock's old classes (A3 maps them)
# The DGDA glossary ids (contract v2): what the fine-tuned model is trained on (A1, A2).
GLOSSARY_CLASSES = ["plaster_loss", "crack", "base_erosion", "rain_grooves", "salt_efflorescence", "voids_burrows"]
THRESHOLDS_FILE = Path(__file__).resolve().parents[1] / "thresholds.json"  # services/vision/thresholds.json (A2 step 4)


@dataclass
class RawDetection:
    cls: str
    confidence: float
    bbox_xyxy: list[float]
    area_px: float | None = None
    length_px: float | None = None


def load_thresholds(path: Path | str | None = None) -> dict[str, float]:
    """Per-class confidence thresholds picked on the valid split (hadaq_vision.thresholds); empty when not made yet."""
    p = Path(path) if path else THRESHOLDS_FILE
    return {k: float(v) for k, v in json.loads(p.read_text(encoding="utf-8")).items()} if p.exists() else {}


def keep(name: str, score: float, threshold: float, per_class: dict[str, float]) -> bool:
    """A detection is kept when it is a damage class and clears its class threshold (or the default one)."""
    return name in GLOSSARY_CLASSES + CLASSES and score >= per_class.get(name, threshold)


class RfdetrDetector:
    synthetic = False

    def __init__(self, checkpoint: str | None = None, threshold: float = 0.4,
                 thresholds_file: Path | str | None = None) -> None:
        import rfdetr  # heavy import, only when the real model is used

        self.model = rfdetr.from_checkpoint(checkpoint) if checkpoint else rfdetr.RFDETRSegMedium()
        self.name = f"rfdetr-seg@{Path(checkpoint).parent.name}" if checkpoint else "rfdetr-seg-medium"
        self.threshold = threshold
        self.per_class = load_thresholds(thresholds_file)
        names = getattr(self.model, "class_names", None)
        self.class_names = list(names.values()) if isinstance(names, dict) else list(names or GLOSSARY_CLASSES)

    def detect(self, image_path: Path) -> list[RawDetection]:
        floor = min([self.threshold, *self.per_class.values()])
        detections = self.model.predict(str(image_path), threshold=floor)
        out: list[RawDetection] = []
        for i in range(len(detections)):
            class_id = int(detections.class_id[i])
            name = self.class_names[class_id] if class_id < len(self.class_names) else str(class_id)
            name = name.lower().replace(" ", "_")
            score = float(detections.confidence[i])
            if not keep(name, score, self.threshold, self.per_class):
                continue  # pretrained COCO classes (person, car...) are not wall defects
            x0, y0, x1, y1 = (float(v) for v in detections.xyxy[i])
            mask = detections.mask[i] if getattr(detections, "mask", None) is not None else None
            area = float(mask.sum()) if mask is not None else (x1 - x0) * (y1 - y0)
            out.append(RawDetection(name, score, [x0, y0, x1, y1], area, max(x1 - x0, y1 - y0)))
        return out


def _fractions(box: tuple[int, int, int, int]) -> tuple[float, float, float, float]:
    """Photo pixels of the generated series -> fractions of its wall box, so any wall_bbox_px works."""
    x0, y0, x1, y1 = DEMO_WALL_BBOX
    return ((box[0] - x0) / (x1 - x0), (box[1] - y0) / (y1 - y0), (box[2] - x0) / (x1 - x0), (box[3] - y0) / (y1 - y0))


# (detector class, confidence, wall-box fractions): one low, several medium, so the demo shows every priority once
# the crack grows (high). The agent maps each class and row onto the treatment table.
STATIC_FINDINGS = [
    ("missing_material", 0.66, *_fractions(STATIC_DAMAGE["holes"])),        # R3C2 -> holes and burrows (low)
    ("erosion", 0.74, *_fractions(STATIC_DAMAGE["gullies"])),               # R3C6 -> rain gullies (medium)
    ("moisture_stain", 0.69, *_fractions(STATIC_DAMAGE["salt"])),           # R1C7 -> salt efflorescence (medium)
    ("missing_material", 0.78, *_fractions(STATIC_DAMAGE["parapet"])),      # R4C7 -> parapet loss (medium)
    ("erosion", 0.81, *_fractions(STATIC_DAMAGE["base_erosion"])),          # R1C4 -> base erosion (medium)
]


class MockDetector:
    """Frame N of the 'damage' series shows a crack that grows 15% per frame; 'baseline' frames show a small crack."""

    name = "mock-detector"
    synthetic = True

    def __init__(self, wall_bbox_px: list[float] | None = None) -> None:
        x0, y0, x1, y1 = wall_bbox_px or [0, 0, 4000, 3000]
        self.cx = x0 + (4.5 / 8) * (x1 - x0)  # W01 R2C5
        self.cy = y0 + (2.5 / 4) * (y1 - y0)
        self.scale = (y1 - y0) / 3000
        self.wall_bbox_px = [x0, y0, x1, y1]

    def _x(self, f: float) -> float:
        return self.wall_bbox_px[0] + f * (self.wall_bbox_px[2] - self.wall_bbox_px[0])

    def _y(self, f: float) -> float:
        return self.wall_bbox_px[1] + f * (self.wall_bbox_px[3] - self.wall_bbox_px[1])

    def detect(self, image_path: Path) -> list[RawDetection]:
        frame_match = re.search(r"(\d+)", image_path.stem)
        frame = int(frame_match.group(1)) if frame_match else 1
        damaged = "damage" in str(image_path).lower()
        length = 300.0 * self.scale * (1.15 ** frame if damaged else 1.0)
        box = [self.cx - 20 * self.scale, self.cy - length / 2,
               self.cx + 20 * self.scale, self.cy + length / 2]
        detections = [RawDetection("crack", 0.83, box, area_px=length * 6, length_px=length)]
        # Older damage present in every frame (drawn by demo_frames.STATIC_DAMAGE), mapped to this wall box.
        for cls, conf, fx0, fy0, fx1, fy1 in STATIC_FINDINGS:
            fbox = [self._x(fx0), self._y(fy0), self._x(fx1), self._y(fy1)]
            detections.append(RawDetection(cls, conf, fbox, area_px=(fbox[2] - fbox[0]) * (fbox[3] - fbox[1]),
                                           length_px=max(fbox[2] - fbox[0], fbox[3] - fbox[1])))
        if damaged and frame >= 2:
            x0, y0, x1, y1 = self.wall_bbox_px
            box = [x0 + .13 * (x1 - x0), y0 + .83 * (y1 - y0),
                   x0 + .25 * (x1 - x0), y0 + .96 * (y1 - y0)]
            detections.append(RawDetection("plaster_loss", 0.71, box,
                                           area_px=(box[2] - box[0]) * (box[3] - box[1])))
        return detections


def load_detector(backend: str, checkpoint: str | None = None, wall_bbox_px: list[float] | None = None):
    return RfdetrDetector(checkpoint) if backend == "rfdetr" else MockDetector(wall_bbox_px)
