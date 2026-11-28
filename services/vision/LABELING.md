# Labelling rules (A1)

Six classes, with the exact ids of the DGDA glossary (contract v2, `packages/hadaq_schemas/hadaq_schemas/inspection.py`).
Use these names in CVAT, in the COCO file and everywhere else, letter for letter (DGDA Q11).

| id | Arabic | Label it when | Do not label |
| --- | --- | --- | --- |
| `plaster_loss` | فقد اللياسة | The render is missing: brick or an older layer shows | A smooth recent repair; a shadow |
| `crack` | التشققات | A thin line in the render or the brick: label the whole line, one box per crack | Joints between bricks that are intact |
| `base_erosion` | تآكل القاعدة | Material lost at the wall foot (about the lowest metre), an undercut | A dark stain with no loss: that is moisture, not erosion |
| `rain_grooves` | أخاديد الأمطار | Vertical channels cut by running water, above the base | Vertical cracks (thin lines, no channel) |
| `salt_efflorescence` | تزهر الأملاح | A white crust or bloom, usually low on the wall | Lime wash or a recent repair (DGDA Q8: white spots can be either; label only a crust or bloom) |
| `voids_burrows` | الفجوات والجحور | Holes and cavities in the wall | Original openings (ventilation, timber sockets), windows, doors |

Not damage, never labelled: shadows, original openings, timber beams, recent smooth repairs, people (their faces are
hidden anyway).

Suspected-only types (`structural_deformation`, `incompatible_repair`) are not labelled: DGDA says they need 3D
measurement or a field check (Q11). The agent flags them as suspected.

## How

1. One folder per wall in `data/raw_photos/<wall_name>/` (for example `salwa_w01`), so the split goes by wall.
2. Pre-label with `tools/prelabel_sam3.py`, or CVAT's built-in SAM tool, then fix every mask by hand in CVAT running
   locally. Export COCO 1.0 to `data/labels_coco.json`.
3. `python tools/split_by_wall.py data/labels_coco.json data/raw_photos data/datasets/turaif_v1` (70/15/15 by wall) and
   post the counts it prints.
4. Under about 30 instances for a class: keep it and say so on the accuracy slide. Synthetic examples, if any, go in a
   separate `synthetic_*` folder so accuracy is reported with and without them.

DGDA images stay on our machines: no cloud labelling or training for their data (DGDA Q10).

## Decided while labelling

(add a line for every case the team agreed on, with the date)
