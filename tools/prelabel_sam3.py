"""Propose masks per damage class with SAM 3 text prompts (A1 step 2); a human fixes every one in CVAT afterwards.

    pip install git+https://github.com/facebookresearch/sam3.git   # needs checkpoint access on Hugging Face
    python tools/prelabel_sam3.py data/raw_photos data/prelabels_coco.json

Not run in CI (needs SAM 3 and a GPU). Check the import names against the sam3 README; if SAM 3 will not install in
time, label in CVAT with its built-in SAM tool. DGDA images stay on our machines: no cloud labelling for their data.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

PROMPTS = {  # the DGDA glossary ids (contract v2), in the order of the categories
    "plaster_loss": "missing mud plaster on a wall",
    "crack": "crack in a mud wall",
    "base_erosion": "eroded base of a mud wall",
    "rain_grooves": "vertical rain groove on a mud wall",
    "salt_efflorescence": "white salt crust on a wall",
    "voids_burrows": "hole in a mud wall",
}
CATS = [{"id": i + 1, "name": n} for i, n in enumerate(PROMPTS)]


def mask_to_polygon(mask: np.ndarray) -> list[float]:
    import cv2

    contours, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return []
    return max(contours, key=cv2.contourArea).reshape(-1).astype(float).tolist()


def main(src: str, out: str, min_score: float = 0.35) -> None:
    from PIL import Image
    from sam3.model.sam3_image_processor import Sam3Processor  # check names against the sam3 README
    from sam3.model_builder import build_sam3_image_model

    processor = Sam3Processor(build_sam3_image_model())
    images, anns = [], []
    for img_id, path in enumerate(sorted(Path(src).rglob("*.jp*g")), start=1):
        image = Image.open(path).convert("RGB")
        images.append({"id": img_id, "file_name": str(path.relative_to(src)), "width": image.width, "height": image.height})
        state = processor.set_image(image)
        for cat in CATS:
            res = processor.set_text_prompt(state=state, prompt=PROMPTS[cat["name"]])
            for mask, box, score in zip(res["masks"], res["boxes"], res["scores"]):
                if float(score) < min_score:
                    continue
                m = np.asarray(mask).squeeze() > 0.5
                x0, y0, x1, y1 = (float(v) for v in box)
                anns.append({"id": len(anns) + 1, "image_id": img_id, "category_id": cat["id"],
                             "bbox": [x0, y0, x1 - x0, y1 - y0], "area": float(m.sum()),
                             "segmentation": [mask_to_polygon(m)], "iscrowd": 0})
    Path(out).write_text(json.dumps({"images": images, "annotations": anns, "categories": CATS}), encoding="utf-8")
    print(f"{len(images)} images, {len(anns)} proposals -> {out} (fix every one in CVAT)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
