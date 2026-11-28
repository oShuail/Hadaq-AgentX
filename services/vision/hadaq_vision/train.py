"""Fine-tune RF-DETR-Seg on the At-Turaif damage classes (A2).

    python -m hadaq_vision.train --data data/datasets/turaif_v1 --out data/models/turaif_v1 --size small --epochs 40

The dataset comes from tools/split_by_wall.py: <data>/{train,valid,test}/_annotations.coco.json + images, classes with
the DGDA glossary ids (plaster_loss, crack, base_erosion, rain_grooves, salt_efflorescence, voids_burrows). Split BY WALL,
not by photo, or the score is fake. DGDA images stay on our machines: no Colab or foreign cloud for their data.
Out of GPU memory: --batch 2 --accum 8. Check which classes your rfdetr has: python -m hadaq_vision.train --list
"""

from __future__ import annotations

import argparse

SIZES = {"small": "RFDETRSegSmall", "medium": "RFDETRSegMedium", "preview": "RFDETRSegPreview"}


def model_class(rfdetr, size: str):
    """The size asked for, or the first segmentation class this rfdetr version has (names changed between releases)."""
    wanted = SIZES[size]
    if hasattr(rfdetr, wanted):
        return getattr(rfdetr, wanted)
    for name in SIZES.values():
        if hasattr(rfdetr, name):
            print(f"{wanted} is not in this rfdetr; using {name}")
            return getattr(rfdetr, name)
    raise SystemExit(f"no RF-DETR segmentation class in rfdetr: {[n for n in dir(rfdetr) if n.startswith('RFDETR')]}")


def main(argv: list[str] | None = None) -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--data", "--dataset", dest="data", help="folder with train/valid/test")
    p.add_argument("--out", default="data/models/turaif_v1")
    p.add_argument("--size", default="small", choices=SIZES)
    p.add_argument("--epochs", type=int, default=40)
    p.add_argument("--batch", type=int, default=4)
    p.add_argument("--accum", "--grad-accum", dest="accum", type=int, default=4)  # effective batch 16
    p.add_argument("--lr", type=float, default=1e-4)
    p.add_argument("--list", action="store_true", help="print the RF-DETR classes and whether a GPU is there")
    a = p.parse_args(argv)

    import rfdetr  # heavy

    if a.list:
        import torch

        print([n for n in dir(rfdetr) if n.startswith("RFDETR")], "cuda:", torch.cuda.is_available())
        return
    if not a.data:
        p.error("--data is required")
    model = model_class(rfdetr, a.size)()
    model.train(dataset_dir=a.data, epochs=a.epochs, batch_size=a.batch, grad_accum_steps=a.accum, lr=a.lr,
                output_dir=a.out, early_stopping=True)


if __name__ == "__main__":
    main()
