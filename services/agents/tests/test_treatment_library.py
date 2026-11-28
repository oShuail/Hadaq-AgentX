"""B1: the treatment library v2. Every core type has three severities that really differ and a valid citation."""

import json

import pytest

from hadaq_agents import chain
from hadaq_agents import treatment_library as TL
from hadaq_agents.verifier import check_work_order
from hadaq_schemas.inspection import CORE_DAMAGE_TYPES

Q7_CATEGORIES = {  # what DGDA listed for Crosby's specifications (Q&A Q7)
    "crack repair, mud-grouting", "stabilization of plaster/render", "repair of wall bases", "filling of voids",
    "capping of wall tops with mud bricks",
}


def test_core_types_match_the_contract():
    assert set(TL.CORE_TYPES) == set(CORE_DAMAGE_TYPES)


@pytest.mark.parametrize("kind", TL.CORE_TYPES)
def test_every_core_type_has_three_different_severities(kind):
    e = TL.entry(kind)
    assert e is not None and set(e["severities"]) == {"1", "2", "3"}
    steps = []
    for sev in ("1", "2", "3"):
        r = e["severities"][sev]
        assert r["steps_ar"] and len(r["steps_ar"]) == len(r["steps_en"])
        steps.append(tuple(r["steps_en"]))
    assert len(set(steps)) == 3  # severity 1, 2 and 3 really differ
    assert e["materials_ar"] and len(e["materials_ar"]) == len(e["materials_en"])
    assert e["tools_ar"] and len(e["tools_ar"]) == len(e["tools_en"])


@pytest.mark.parametrize("kind", [e["id"] for e in TL.load()["entries"]])
def test_every_citation_is_valid_and_never_invents_a_section(kind):
    e = TL.entry(kind)
    c = e["citation"]
    assert c["source"] in TL.load()["sources"] and c["section"] is None
    if c["source"] == "crosby_2009":
        assert c["category_en"] in Q7_CATEGORIES and c["category_ar"]
    else:
        assert c["source"] == "team_proposal" and c["category_en"] is None
    assert TL.status(kind) == "team_proposal"  # nothing is confirmed by a conservator yet


def test_no_em_dashes_in_the_library():
    assert "—" not in TL.DATA_FILE.read_text(encoding="utf-8")


def test_a_severe_base_erosion_work_order_comes_from_the_library():
    data = json.loads((TL.DATA_FILE.parents[3] / "contracts" / "v2" / "examples" / "finding.json").read_text(encoding="utf-8"))
    from hadaq_schemas import Finding, WallInfo
    from hadaq_agents.priority import prioritize

    registry = json.loads((TL.DATA_FILE.parents[3] / "contracts" / "v2" / "examples" / "registry.json").read_text(encoding="utf-8"))
    wall = WallInfo.model_validate(registry["buildings"][0]["walls"][0])
    finding = Finding.model_validate({**data, "lookalike": None, "priority": None})
    finding.priority = prioritize(finding, wall)
    order = chain.work_order_for(finding)
    assert order.treatment_id == "base_erosion" and order.fix_water_source_first
    assert any("عزل المنطقة" in step for step in order.steps_ar)  # severity 3: cordon off (Q14)
    assert "repair of wall bases" in order.citation.source and order.citation.status == "team_proposal"
    assert check_work_order(order, chain.library_source("base_erosion")) == []
