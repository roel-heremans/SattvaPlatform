"""The Breathe page: its practices are content, checked by the build and written into the page as data."""
import copy
import html as htmllib
import json
import re

import pytest

from build import ContentError, build, check_breathe
from content import CONTENT


def practice(practice_id):
    return next(p for p in CONTENT["breathe"]["practices"] if p["id"] == practice_id)


def phases(version):
    return [(p["kind"], p["seconds"], p.get("steps")) for p in version["phases"]]


def test_the_two_free_practices_have_the_approved_counts():
    four = practice("4-7-8")["versions"]
    assert phases(four["full"]) == [("in", 4, None), ("hold-in", 7, None), ("out", 8, None)]
    assert phases(four["gentle"]) == [("in", 4, None), ("hold-in", 2, None), ("out", 6, None)]
    viloma = practice("viloma")["versions"]
    assert phases(viloma["full"]) == [("in", 7, 7), ("hold-in", 3, None), ("out", 8, None)]
    assert phases(viloma["gentle"]) == [("in", 7, 7), ("out", 8, None)]
    assert practice("4-7-8")["free"] and practice("viloma")["free"]
    assert practice("4-7-8")["reviewed"] is True and practice("viloma")["reviewed"] is True  # Roel, 25 Dec 2026


BROKEN = {
    "a pump without beats": lambda b: b["practices"][0]["versions"]["full"]["phases"].append(
        {"kind": "pump", "seconds": 30, "word": "Out"}),
    "pumps outside a practice of beats": lambda b: b["practices"][0]["versions"]["full"]["phases"].append(
        {"kind": "pump", "seconds": 30, "steps": 15, "word": "Out"}),
    "growing to less than it starts": lambda b: b["practices"][0]["versions"]["full"]["phases"][2].update(
        grow={"by": 1, "most": 2}),
    "growing by nothing": lambda b: b["practices"][0]["versions"]["full"]["phases"][2].update(
        grow={"by": 0, "most": 10}),
    "quiet that is not True or False": lambda b: b["practices"][0]["versions"]["full"]["phases"][1].update(
        quiet="yes"),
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


def test_the_page_can_be_added_to_the_home_screen(built):
    html = (built / "breathe" / "index.html").read_text()
    assert '<link rel="manifest" href="../assets/breathe.webmanifest">' in html
    assert '<script type="module" src="../assets/js/breathe-page.js"></script>' in html
    manifest = json.loads((built / "assets" / "breathe.webmanifest").read_text())
    assert manifest["id"] == "/SattvaPlatform/breathe/"  # fixed, so that a later move of the site stays possible
    assert manifest["start_url"] == "../breathe/"
    assert manifest["display"] == "standalone"
    sizes = {icon["sizes"] for icon in manifest["icons"]}
    assert sizes == {"192x192", "512x512"}
    for icon in manifest["icons"]:
        assert (built / "assets" / icon["src"]).is_file()


def test_the_start_screen_has_a_box_per_practice_with_gentle_and_full_and_the_safety_words(built):
    html = (built / "breathe" / "index.html").read_text()
    text = CONTENT["breathe"]["text"]
    for p in CONTENT["breathe"]["practices"]:
        box = re.search(rf'<fieldset class="breathe-practice[^"]*" data-practice="{re.escape(p["id"])}"[^>]*>(.*?)</fieldset>', html, re.S)
        assert box, p["id"]
        inner = htmllib.unescape(re.sub(r"</?span[^>]*>", "", box.group(1))).replace("\u00a0", " ")
        assert re.search(r"<legend[^>]*>.*" + re.escape(p["title"]), inner, re.S), p["title"]
        radios = re.findall(r'<input type="radio" name="choice" value="([^"]+)"', box.group(1))
        assert radios == [f'{p["id"]}/gentle', f'{p["id"]}/full'], "gentle on the left, full on the right"
        for version in ("gentle", "full"):
            assert p["versions"][version]["label"] in inner
    # one group for all boxes: only one practice-and-version can be chosen; the first gentle one to begin with
    checked = re.findall(r'<input type="radio" name="choice" value="([^"]+)"[^>]*checked', html)
    assert checked == [f'{CONTENT["breathe"]["practices"][0]["id"]}/gentle']
    assert 'name="version"' not in html and 'name="practice"' not in html
    assert text["safety_note"] in html
    shown = re.findall(r'data-practice="([^"]+)"(?:(?!</fieldset>).)*class="draft-notice"', html, re.S)
    assert shown == [p["id"] for p in CONTENT["breathe"]["practices"] if not p["reviewed"]]  # only the drafts


def test_the_box_titles_say_what_you_do():
    titles = {p["id"]: p["title"] for p in CONTENT["breathe"]["practices"] if p["free"]}
    assert titles == {"4-7-8": "Breathe in, hold, slow breath out",
                      "viloma": "Viloma – multiple breaths in, followed by one long out breath"}
    labels = {p["id"]: {v: p["versions"][v]["label"] for v in ("gentle", "full")} for p in CONTENT["breathe"]["practices"]}
    assert labels["4-7-8"] == {"gentle": "In 4 · Hold 2 · Out 6", "full": "In 4 · Hold 7 · Out 8"}
    assert labels["viloma"] == {"gentle": "In 7 sips · Out 8", "full": "In 7 sips · Hold 3 · Out 8"}


def test_the_site_pages_link_breathe_in_their_footer(built):
    # A program's own pages keep their own links (its "nav"), as they do now.
    for page in ("", "privacy", "sign-in"):
        html = (built / page / "index.html").read_text()
        footer = html[html.index("<footer"):]
        assert ">Breathe</a>" in footer, page


def test_the_privacy_page_says_what_breathe_keeps_on_the_device(built):
    device = next(s for s in CONTENT["privacy"]["sections"] if s["heading"] == "Your device")
    words = " ".join(device["paragraphs"]).lower()
    assert "breathe" in words and "never sent" in words
    html = htmllib.unescape((built / "privacy" / "index.html").read_text())
    assert device["paragraphs"][-1] in html


def test_breathe_loads_nothing_from_outside_the_site(built):
    html = (built / "breathe" / "index.html").read_text()
    assert not re.search(r'<(?:script|link|img|iframe|audio|video|source)\b[^>]+(?:src|href)="(?:https?:)?//', html)


def test_the_home_page_announces_breathe_below_the_teachers(built):
    html = (built / "index.html").read_text(encoding="utf-8")
    news = re.search(r'<section class="announcement"[^>]*>(.*?)</section>', html, re.S)
    assert news, "no announcement on the home page"
    assert 'href="breathe/"' in news.group(1)
    assert "Breathe" in htmllib.unescape(news.group(1))
    assert html.index('id="teachers"') < html.index('class="announcement"')


def test_an_announcement_to_a_page_that_does_not_exist_stops_the_build(tmp_path):
    from build import build
    content = copy.deepcopy(CONTENT)
    content["home"]["announcement"]["link"] = {"label": "Try it", "page": "nowhere"}
    with pytest.raises(ContentError, match="announcement"):
        build(tmp_path / "out", content)


def test_the_triangle_sides_have_short_words_in_the_page(built):
    html = (built / "breathe" / "index.html").read_text(encoding="utf-8")
    data = json.loads(htmllib.unescape(re.search(
        r'<script type="application/json" id="breathe-data">(.*?)</script>', html, re.S).group(1)))
    assert data["text"]["side_labels"] == {"in": "In", "hold-in": "Hold", "out": "Out", "hold-out": "Hold",
                                           "left": "Left", "right": "Right"}


def test_a_practice_description_names_no_counts_the_versions_differ_in():
    # The version line says the counts; a description with "hold for 7" would be wrong for Gentle.
    for p in CONTENT["breathe"]["practices"]:
        versions = p["versions"].values()
        p = {**p, "subtitle": p["title"]}
        for kind in ("in", "hold-in", "out"):
            counts = {next((ph["seconds"] for ph in v["phases"] if ph["kind"] == kind), None) for v in versions}
            if len(counts) > 1:
                for n in counts - {None}:
                    assert not re.search(rf"\b{n}\b", p["subtitle"]), (p["id"], p["subtitle"])


def test_roels_13_handpan_notes_are_in_the_site_and_small(built):
    names = ["D3", "F3", "G3", "A3", "Bb3", "C4", "D4", "E4", "F4", "G4", "A4", "C5", "D5"]
    total = 0
    for name in names:
        f = built / "assets" / "audio" / "handpan" / f"{name}.mp3"
        assert f.is_file(), name
        total += f.stat().st_size
    assert total < 1_300_000, f"{total} bytes: the notes load on a phone too"


def test_each_version_has_a_safe_most_rounds():
    most = {(p["id"], v): p["versions"][v]["max_rounds"] for p in CONTENT["breathe"]["practices"] for v in ("gentle", "full")}
    assert most == {("4-7-8", "gentle"): 12, ("4-7-8", "full"): 8, ("viloma", "gentle"): 10, ("viloma", "full"): 10,
                    ("box", "gentle"): 12, ("box", "full"): 12, ("nadi-shodhana", "gentle"): 10,
                    ("nadi-shodhana", "full"): 10, ("bhramari", "gentle"): 12, ("bhramari", "full"): 12,
                    ("lengthening", "gentle"): 6, ("lengthening", "full"): 8,
                    ("breath-of-fire", "gentle"): 3, ("breath-of-fire", "full"): 3}


def test_most_rounds_below_the_standard_rounds_stops_the_build():
    b = copy.deepcopy(CONTENT["breathe"])
    b["practices"][0]["versions"]["full"]["max_rounds"] = 2  # its standard is 4
    with pytest.raises(ContentError, match="max_rounds"):
        check_breathe(b, {"blissbody", "sign-in", "breathe"})


def test_the_start_screen_has_a_rounds_field_for_the_chosen_practice(built):
    html = (built / "breathe" / "index.html").read_text()
    field = re.search(r'<input[^>]*id="breathe-rounds"[^>]*>', html)
    assert field, "no rounds field"
    first = CONTENT["breathe"]["practices"][0]["versions"]["gentle"]
    assert f'value="{first["rounds"]}"' in field.group(0)
    assert 'min="1"' in field.group(0) and f'max="{first["max_rounds"]}"' in field.group(0)
    assert re.search(r'<label[^>]*for="breathe-rounds"', html)


def test_approval_is_kept_per_practice():
    assert "reviewed" not in CONTENT["breathe"]
    assert all(isinstance(p.get("reviewed"), bool) for p in CONTENT["breathe"]["practices"])


def test_a_practice_not_reviewed_shows_the_draft_line_in_its_own_box(tmp_path):
    b = copy.deepcopy(CONTENT["breathe"])
    next(p for p in b["practices"] if p["id"] == "viloma")["reviewed"] = False
    build(tmp_path, {**CONTENT, "breathe": b})
    html = (tmp_path / "breathe" / "index.html").read_text()
    box = lambda pid: re.search(rf'<fieldset[^>]*data-practice="{pid}".*?</fieldset>', html, re.S).group(0)
    assert 'class="draft-notice"' in box("viloma")
    assert "draft-notice" not in box("4-7-8")
    assert html.count("draft-notice") == 1 + sum(not p["reviewed"] for p in b["practices"] if p["id"] != "viloma")


def test_a_reviewed_that_is_not_true_or_false_stops_the_build():
    b = copy.deepcopy(CONTENT["breathe"])
    b["practices"][0]["reviewed"] = "yes"
    with pytest.raises(ContentError, match="reviewed"):
        check_breathe(b, {"blissbody", "sign-in", "breathe"})


def test_a_version_may_have_its_own_safety_line():
    b = copy.deepcopy(CONTENT["breathe"])
    b["practices"][0]["versions"]["gentle"]["safety_line"] = "Stop if you feel dizzy."
    check_breathe(b, {"blissbody", "sign-in", "breathe"})
    b["practices"][0]["versions"]["gentle"]["safety_line"] = "  "
    with pytest.raises(ContentError, match="safety_line"):
        check_breathe(b, {"blissbody", "sign-in", "breathe"})


def test_viloma_full_hold_is_quiet():
    hold = next(p for p in practice("viloma")["versions"]["full"]["phases"] if p["kind"] == "hold-in")
    assert hold.get("quiet") is True


MEMBERS = ["box", "nadi-shodhana", "bhramari", "lengthening", "breath-of-fire"]


def test_five_more_practices_follow_the_two_free_ones():
    assert [p["id"] for p in CONTENT["breathe"]["practices"]] == ["4-7-8", "viloma"] + MEMBERS
    for pid in MEMBERS:
        assert practice(pid)["free"] is False and practice(pid)["reviewed"] is False, pid
    assert "confirm" in practice("breath-of-fire")
    assert all("confirm" not in practice(pid) for pid in ["4-7-8", "viloma"] + MEMBERS[:-1])


def test_the_drafted_counts_of_the_five():
    assert phases(practice("box")["versions"]["full"]) == [("in", 4, None), ("hold-in", 4, None), ("out", 4, None), ("hold-out", 4, None)]
    assert phases(practice("box")["versions"]["gentle"]) == [("in", 4, None), ("hold-in", 2, None), ("out", 4, None), ("hold-out", 2, None)]
    nadi = practice("nadi-shodhana")["versions"]
    assert [(p["kind"], p["seconds"], p.get("side")) for p in nadi["gentle"]["phases"]] == [
        ("in", 4, "left"), ("out", 6, "right"), ("in", 4, "right"), ("out", 6, "left")]
    assert [p["kind"] for p in nadi["full"]["phases"]] == ["in", "hold-in", "out", "in", "hold-in", "out"]
    assert nadi["gentle"]["safety_line"] == "Stop if you feel dizzy."
    hum = practice("bhramari")["versions"]
    assert [(p["seconds"], p.get("sound")) for p in hum["full"]["phases"]] == [(4, None), (10, "hum")]
    grow = practice("lengthening")["versions"]
    assert [grow[v]["phases"][1]["grow"]["most"] for v in ("gentle", "full")] == [6, 8]
    fire = practice("breath-of-fire")["versions"]
    assert [fire[v]["phases"][0]["steps"] for v in ("gentle", "full")] == [15, 30]
    assert all(v["max_rounds"] == 3 for v in fire.values())


def _seconds(version):
    total = 0
    for r in range(version["rounds"]):
        for p in version["phases"]:
            g = p.get("grow")
            total += min(p["seconds"] + g["by"] * r, g["most"]) if g else p["seconds"]
    return total


def test_every_session_at_its_standard_rounds_is_under_six_minutes():
    for p in CONTENT["breathe"]["practices"]:
        for name, v in p["versions"].items():
            assert _seconds(v) < 6 * 60, (p["id"], name)


def test_the_five_are_shown_locked_with_free_with_an_account(built):
    html = (built / "breathe" / "index.html").read_text()
    locked = re.findall(r'<fieldset class="breathe-practice breathe-locked"[^>]*data-practice="([^"]+)".*?</fieldset>', html, re.S)
    assert locked == MEMBERS
    for pid in MEMBERS:
        box = re.search(rf'<fieldset[^>]*data-practice="{pid}".*?</fieldset>', html, re.S).group(0)
        radios = re.findall(r'<input type="radio"[^>]*>', box)
        assert len(radios) == 2 and all("disabled" in r for r in radios), pid
        assert re.search(r'<a class="breathe-unlock" href="[^"]*sign-in/">' + CONTENT["breathe"]["text"]["locked"] + "</a>", box), pid
    assert CONTENT["breathe"]["text"]["members_heading"] in html
def test_no_not_with_epilepsy_line_above_begin(built):
    """Roel, 26 Dec 2026: the practices' "Not with epilepsy…" line is not shown above Begin."""
    html = htmllib.unescape((built / "breathe" / "index.html").read_text())
    start = html[:html.index('id="breathe-begin"')]
    start = re.sub(r'<script type="application/json".*?</script>', "", start, flags=re.S)
    assert "breathe-safety-line" not in start
    start = start.replace(CONTENT["breathe"]["text"]["safety_note"], "")  # "Sit down. …" stays
    for p in CONTENT["breathe"]["practices"]:
        assert p["safety_line"] not in start, p["id"]


def test_a_blank_confirm_stops_the_build():
    b = copy.deepcopy(CONTENT["breathe"])
    next(p for p in b["practices"] if p["id"] == "breath-of-fire")["confirm"] = " "
    with pytest.raises(ContentError, match="confirm"):
        check_breathe(b, {"blissbody", "sign-in", "breathe"})
