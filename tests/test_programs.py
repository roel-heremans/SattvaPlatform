import copy
import html as htmllib
import re

import pytest

from build import ContentError, build, check_programs
from content import CONTENT

DRAFT = "Draft, not yet medically reviewed. Please don't practise from this page yet."
P = CONTENT["programs"][0]


def session(slug="one", **over):
    s = {"slug": slug, "title": "Title", "minutes": 10, "day": None, "needs": [], "steps": ["Breathe."]}
    s.update(over)
    return s


def program(slug="p", reviewed=False, sessions=None, **over):
    p = copy.deepcopy(P)
    p.update(slug=slug, reviewed=reviewed, sessions=sessions if sessions is not None else [session()])
    p.update(over)
    return p


def site(programs):
    """CONTENT with other programs; header and footer links are data too, so they are cleared."""
    return {**CONTENT, "programs": programs, "nav": [], "footer_links": []}


def text(out, path):
    return htmllib.unescape((out / path / "index.html").read_text(encoding="utf-8"))


def test_first_program_is_unreviewed_epilepsy_program():
    assert P["slug"] == "yoga-pranayama-epilepsy"
    assert P["reviewed"] is False
    assert [s["slug"] for s in P["sessions"]] == ["session-1"]
    assert P["sessions"][0]["minutes"] is None


def test_draft_notice_on_every_page_of_an_unreviewed_program(built):
    for path in ("yoga-pranayama-epilepsy", "yoga-pranayama-epilepsy/safety", "yoga-pranayama-epilepsy/session-1"):
        assert DRAFT in text(built, path), path


def test_no_draft_notice_once_reviewed(tmp_path):
    ready = program("yoga-pranayama-epilepsy", reviewed=True,
                    sessions=[session("session-1"), session("session-2")])
    out = tmp_path / "out"
    build(out, site([ready]))
    for f in out.rglob("index.html"):
        assert DRAFT not in htmllib.unescape(f.read_text(encoding="utf-8")), f


def test_incomplete_session_warns_while_unreviewed():
    bad = program(sessions=[session("one", title="", minutes=None, steps=[]), session("two")])
    warnings = check_programs([bad])
    assert warnings and all("one" in w for w in warnings)
    joined = " ".join(warnings)
    assert "title" in joined and "minutes" in joined and "steps" in joined


def test_incomplete_session_fails_once_reviewed():
    for field, empty in (("title", ""), ("minutes", None), ("steps", [])):
        bad = program(reviewed=True, sessions=[session("one", **{field: empty})])
        with pytest.raises(ContentError, match="one"):
            check_programs([bad])


@pytest.mark.parametrize("bad", [
    [program("Bad_Slug")],
    [program("a"), program("a")],
    [program("privacy")],
    [program("p", sessions=[session("safety")])],
    [program("p", sessions=[session("a_b")])],
    [program("p", sessions=[session("a"), session("a")])],
])
def test_bad_slugs_are_rejected(bad):
    with pytest.raises(ContentError):
        check_programs(bad)


def test_second_program_builds_with_data_only(tmp_path):
    second = program("second-program", title="Second", sessions=[session("first"), session("last")])
    out = tmp_path / "out"
    build(out, site([*CONTENT["programs"], second]))
    for path in ("second-program", "second-program/safety", "second-program/first", "second-program/last"):
        assert (out / path / "index.html").is_file()
    assert "Second" in text(out, "")


def test_session_page_has_safety_reminder_and_next_link(tmp_path):
    p = program("p", sessions=[session("one"), session("two")])
    out = tmp_path / "out"
    build(out, site([p]))
    first, last = text(out, "p/one"), text(out, "p/two")
    for html in (first, last):
        assert 'href="../safety/"' in html
        assert 'id="video" data-program="p" data-session="' in html
    assert 'href="../two/"' in first
    assert 'href="../one/"' not in last and 'class="next-session"' not in last


def test_video_area_has_noscript_and_steps_are_readable_without_js(built):
    html = text(built, "yoga-pranayama-epilepsy/session-1")
    assert re.search(r'<div id="video".*?<noscript><p>[^<]*JavaScript[^<]*</p></noscript>', html, re.S)
    for step in P["sessions"][0]["steps"]:
        assert step in html


def test_safety_page_covers_every_point(built):
    html = text(built, "yoga-pranayama-epilepsy/safety").lower()
    for phrase in ("talk to your doctor", "medication as prescribed", "alone", "clear the space", "chair",
                   "fast or forceful", "long holds", "dizzy", "short of breath", "warning signs",
                   "emergency", "112", "epilepsy.org.uk", "not medical advice", "may not suit everyone"):
        assert phrase in html, phrase


def test_safety_page_has_every_item_in_full(built):
    html = text(built, "yoga-pranayama-epilepsy/safety")
    safety = P["safety"]
    for item in (*safety["points"], *safety["emergency_calls"], *safety["firstaid"],
                 safety["emergency_intro"], safety["our_note"]):
        assert item in html, item


def test_no_benefit_claims():
    banned = ("cure", "treat epilepsy", "prevent seizures", "reduce seizures", "reduces seizures")
    blob = repr(P).lower()
    for b in banned:
        assert b not in blob, b
    assert "first made for" not in blob


def test_no_youtube_watch_links_in_output(built):
    for f in built.rglob("*"):
        if f.is_file() and f.suffix in (".html", ".css", ".js"):
            s = f.read_text(encoding="utf-8")
            # The admin page's script makes such links, so there only an actual video ID is wrong.
            if f.name == "admin-page.js":
                assert not re.search(r"(watch\?v=|youtu\.be/|/embed/|/shorts/|/live/)[A-Za-z0-9_-]{11}", s), f
            else:
                assert "youtube.com/watch" not in s and "youtu.be/" not in s, f
