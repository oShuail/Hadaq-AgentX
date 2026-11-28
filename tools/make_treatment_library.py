"""Skeleton for the treatment library v2 (B1) from the v1 table, or a check of the library against it.

    python tools/make_treatment_library.py > skeleton.json   # one row per type in treatments.json, severities to fill in
    python tools/make_treatment_library.py --check            # types in treatments.json the library has no row for

The skeleton copies names, materials and tools from treatments.json and leaves three severities to write by hand. A
citation names a category only (Crosby's specifications, as DGDA listed them in Q&A Q7) or is team_proposal.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

AGENTS = Path(__file__).resolve().parents[1] / "services" / "agents" / "hadaq_agents"
SUSPECTED_ONLY = {"structural_deformation", "incompatible_repair"}  # referred to the specialist, no treatment


def skeleton() -> dict:
    v1 = json.loads((AGENTS / "treatments.json").read_text(encoding="utf-8"))
    rows = []
    for t in v1["damage_types"]:
        if t["id"] in SUSPECTED_ONLY:
            continue
        empty = {"steps_ar": [], "steps_en": [], "fix_water_source_first": bool(t.get("fix_moisture_source_first")),
                 "refer_to_engineer": bool(t.get("refer_to_engineer")), "test_on_small_area_first": bool(t.get("test_on_small_area_first")),
                 "cordon_off": False, "extra_materials_ar": [], "extra_materials_en": []}
        rows.append({
            "id": t["id"], "name_ar": t["name_ar"], "name_en": t["name_en"],
            "citation": {"source": "team_proposal", "category_en": None, "category_ar": None, "section": None},
            "confirmed_by": None, "guidance": None,
            "materials_ar": t["materials_ar"], "materials_en": t["materials_en"], "tools_ar": t["tools_ar"], "tools_en": t["tools_en"],
            "severities": {"1": dict(empty), "2": dict(empty), "3": dict(empty)},
        })
    return {"schema_version": 2, "entries": rows}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="list types in treatments.json with no library row")
    args = parser.parse_args()
    if args.check:
        library = {e["id"] for e in json.loads((AGENTS / "treatment_library.json").read_text(encoding="utf-8"))["entries"]}
        missing = [r["id"] for r in skeleton()["entries"] if r["id"] not in library]
        print("missing: " + (", ".join(missing) if missing else "none"))
        return 1 if missing else 0
    json.dump(skeleton(), sys.stdout, ensure_ascii=False, indent=2)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
