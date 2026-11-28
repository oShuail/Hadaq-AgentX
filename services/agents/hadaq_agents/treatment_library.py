"""Treatment library v2 (B1): steps, materials and tools per severity (1, 2, 3) for each damage type.

Data in treatment_library.json. Every row is a team draft (`team_proposal`) until a conservator confirms it
(`confirmed_by`). A citation names a category only: Crosby's restoration specifications in the At-Turaif nomination
dossier (2009), whose categories DGDA listed in Q&A Q7. A section or page is never invented. treatments.json (the v1
table) stays for the chat agent and for types this library has no row for.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from hadaq_schemas.inspection import Citation

DATA_FILE = Path(__file__).parent / "treatment_library.json"
CORE_TYPES = ("plaster_loss", "crack", "base_erosion", "rain_grooves", "salt_efflorescence", "voids_burrows")


@lru_cache(maxsize=1)
def load() -> dict[str, Any]:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def entries() -> dict[str, dict[str, Any]]:
    return {e["id"]: e for e in load()["entries"]}


def entry(kind: str) -> dict[str, Any] | None:
    return entries().get(kind)


def row(kind: str, severity: int) -> dict[str, Any]:
    """The steps for one severity (1 light, 2 moderate, 3 severe). Raises KeyError for an unknown type."""
    return entries()[kind]["severities"][str(max(1, min(3, int(severity))))]


def status(kind: str) -> str:
    """approved_library only when a conservator confirmed the row AND it cites a named document; else team_proposal."""
    e = entries()[kind]
    source = load()["sources"][e["citation"]["source"]]
    confirmed = bool(e.get("confirmed_by")) and e["citation"]["source"] != "team_proposal" and bool(source.get("document"))
    return "approved_library" if confirmed else "team_proposal"


def citation(kind: str) -> Citation:
    e = entries()[kind]
    source = load()["sources"][e["citation"]["source"]]
    category = e["citation"].get("category_en")
    if category:
        text = f"{source['label_en']}, category: {category} (named by DGDA, Q&A Q7)"
    else:
        text = f"{source['label_en']}: library row '{kind}'"
    st = status(kind)
    if st == "team_proposal":
        text += "; steps are a team draft until a conservator confirms them"
    return Citation(source=text, section=e["citation"].get("section"), status=st)


def materials(kind: str, severity: int, lang: str) -> list[str]:
    e = entries()[kind]
    return list(dict.fromkeys(e[f"materials_{lang}"] + row(kind, severity)[f"extra_materials_{lang}"]))


def tools(kind: str, lang: str) -> list[str]:
    return list(entries()[kind][f"tools_{lang}"])
