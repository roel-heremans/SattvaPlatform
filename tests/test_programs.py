import copy
import html as htmllib
import re

import pytest

from build import ContentError, build, check_programs
from conftest import EPILEPSY as P
from content import CONTENT

DRAFT = "Draft, not yet medically reviewed. Please don't practise from this page yet."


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


def edited(reviewed=True, private=False, sessions=None):
    """A copy of CONTENT after the edits that the README describes."""
    content = copy.deepcopy(CONTENT)
    content["private"] = private
    p = next(p for p in content["programs"] if p["slug"] == P["slug"])
    p["reviewed"] = reviewed
    p["sessions"] = sessions or [session("session-1", title="New & better", minutes=16, steps=["A new step."]),
                                 session("session-2", title="Second", minutes=20, day="Monday")]
    return content


def test_the_owners_usual_edits_build(tmp_path):
    out = tmp_path / "out"
    assert not [w for w in build(out, edited()) if w.startswith(P["slug"])]
    program_page, first = text(out, P["slug"]), text(out, f"{P['slug']}/session-1")
    assert DRAFT not in program_page
    assert 'href="session-2/"' in program_page and "16 minutes" in program_page and "20 minutes · Monday" in program_page
    assert "New & better" in first and "A new step." in first and "Next session: Second" in first
    assert 'name="robots"' not in first


def test_mistakes_in_those_edits_still_fail(tmp_path):
    for sessions, message in (([session("session-1"), session("session-1")], "duplicate session slug"),
                              ([session("session-1", minutes=None)], "missing length")):
        with pytest.raises(ContentError, match=message):
            build(tmp_path / "out", edited(sessions=sessions))


def test_draft_notice_on_every_page_of_an_unreviewed_program(tmp_path):
    out = tmp_path / "out"
    build(out, edited(reviewed=False))
    for path in ("", "/safety", "/session-1", "/session-2"):
        assert DRAFT in text(out, P["slug"] + path), path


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
    html = text(built, f"{P['slug']}/{P['sessions'][0]['slug']}")
    assert re.search(r'<div id="video".*?<noscript><p>[^<]*JavaScript[^<]*</p></noscript>', html, re.S)
    for step in P["sessions"][0].get("steps") or []:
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


def test_ads_are_mentioned_beside_the_video_and_among_our_own_points(built):
    ads = ("YouTube may show an ad before or during the video. We can't check ads for flashing images. "
           "Look away or stop if that could affect you.")
    beside = re.search(r'<aside class="safety-short".*?</aside>', text(built, f"{P['slug']}/{P['sessions'][0]['slug']}"), re.S)
    assert ads in beside.group(0)
    full = text(built, f"{P['slug']}/safety")
    assert full.count(ads) == 1
    assert full.index(ads) < full.index(P["safety"]["emergency_heading"]) < full.index(CONTENT["emergency_source"]["href"])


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


# --- Details that are left out ---

def test_a_session_with_only_a_slug_builds_and_is_called_by_its_slug(tmp_path):
    out = tmp_path / "out"
    warnings = build(out, site([program("p", sessions=[session("full"), {"slug": "bare"}])]))
    assert warnings == ["p/bare: missing title", "p/bare: missing length in minutes", "p/bare: missing steps"]
    for path in ("p", "p/full", "p/bare", "admin"):
        assert "None" not in text(out, path), path
    assert re.search(r'<a href="bare/">bare</a>\s*<span class="session-meta">Length to be confirmed</span>', text(out, "p"))
    assert "Next session: bare" in text(out, "p/full")
    assert "Steps" not in re.sub(r'<div id="video".*<aside', "", text(out, "p/bare"), flags=re.S).split("</aside>")[1]


def test_an_empty_detail_is_the_same_as_one_that_is_left_out(tmp_path):
    empty = {"slug": "bare", "title": "", "minutes": None, "day": None, "needs": None, "steps": None}
    build(tmp_path / "a", site([program("p", sessions=[empty])]))
    build(tmp_path / "b", site([program("p", sessions=[{"slug": "bare"}])]))
    for path in ("p", "p/bare", "admin"):
        assert text(tmp_path / "a", path) == text(tmp_path / "b", path)


@pytest.mark.parametrize("field", ["title", "minutes", "steps"])
def test_a_left_out_detail_fails_once_reviewed(tmp_path, field):
    one = session("one")
    del one[field]
    with pytest.raises(ContentError, match="p/one: missing"):
        build(tmp_path / "out", site([program("p", reviewed=True, sessions=[one])]))


def test_a_program_may_leave_out_reviewed_and_sessions(tmp_path):
    bare = {key: P[key] for key in ("title", "intro", "safety")}
    out = tmp_path / "out"
    build(out, site([{**bare, "slug": "a"}, {**bare, "slug": "b", "sessions": None}]))
    assert DRAFT in text(out, "a") and DRAFT in text(out, "b")


@pytest.mark.parametrize("safety", [None, {}, "Be careful."])
def test_a_program_without_safety_text_is_named(safety):
    with pytest.raises(ContentError, match="program p: missing safety"):
        check_programs([program("p", safety=safety)])
    left_out = program("p")
    del left_out["safety"]
    with pytest.raises(ContentError, match="program p: missing safety"):
        check_programs([left_out])


@pytest.mark.parametrize("key", sorted(P["safety"]))
def test_a_missing_part_of_the_safety_text_is_named(key):
    for part in ({k: v for k, v in P["safety"].items() if k != key}, {**P["safety"], key: type(P["safety"][key])()}):
        with pytest.raises(ContentError, match=f"program p: safety: missing {key}"):
            check_programs([program("p", safety=part)])
