"""The Breathe page: its practices are content, checked by the build and written into the page as data."""
import copy
import json
import re

import pytest

from build import ContentError, check_breathe
from content import CONTENT


def practice(practice_id):
    return next(p for p in CONTENT["breathe"]["practices"] if p["id"] == practice_id)


def phases(version):
    return [(p["kind"], p["seconds"], p.get("steps")) for p in version["phases"]]


def test_the_two_free_practices_have_the_drafted_counts():
    four = practice("4-7-8")["versions"]
    assert phases(four["full"]) == [("in", 4, None), ("hold-in", 7, None), ("out", 8, None)]
    assert phases(four["gentle"]) == [("in", 4, None), ("hold-in", 2, None), ("out", 6, None)]
    viloma = practice("viloma")["versions"]
    assert phases(viloma["full"]) == [("in", 7, 7), ("hold-in", 3, None), ("out", 8, None)]
    assert phases(viloma["gentle"]) == [("in", 7, 7), ("out", 8, None)]
    assert all(p["free"] for p in CONTENT["breathe"]["practices"])
    assert CONTENT["breathe"]["reviewed"] is False  # Nina hasn't approved the counts yet


BROKEN = {
    "no gentle version": lambda b: b["practices"][0]["versions"].pop("gentle"),
    "a phase of 0 seconds": lambda b: b["practices"][0]["versions"]["full"]["phases"][0].update(seconds=0),
    "an unknown kind of phase": lambda b: b["practices"][0]["versions"]["full"]["phases"][0].update(kind="breathe"),
    "an unknown shape": lambda b: b["practices"][0].update(shape="circle"),
    "no safety line": lambda b: b["practices"][0].update(safety_line=""),
    "the same practice twice": lambda b: b["practices"].append(copy.deepcopy(b["practices"][0])),
    "sips on a hold": lambda b: b["practices"][1]["versions"]["full"]["phases"][1].update(steps=3),
    "sips on a triangle": lambda b: b["practices"][0]["versions"]["full"]["phases"][0].update(steps=3),
    "no rounds": lambda b: b["practices"][0]["versions"]["full"].update(rounds=0),
    "a link to a page that doesn't exist": lambda b: b["text"]["invitations"][0].update(page="nowhere"),
}


@pytest.mark.parametrize("breakage", BROKEN.values(), ids=BROKEN.keys())
def test_the_build_refuses_a_broken_practice(breakage):
    breathe = copy.deepcopy(CONTENT["breathe"])
    breakage(breathe)
    page_ids = {p["id"] for p in CONTENT["pages"]} | {p["slug"] for p in CONTENT["programs"]}
    with pytest.raises(ContentError):
        check_breathe(breathe, page_ids)


def test_the_practices_as_committed_pass():
    page_ids = {p["id"] for p in CONTENT["pages"]} | {p["slug"] for p in CONTENT["programs"]}
    check_breathe(CONTENT["breathe"], page_ids)


def test_the_page_carries_the_practices_as_data(built):
    html = (built / "breathe" / "index.html").read_text()
    found = re.search(r'<script type="application/json" id="breathe-data">(.*?)</script>', html, re.S)
    data = json.loads(found.group(1))
    assert data["practices"] == CONTENT["breathe"]["practices"]
