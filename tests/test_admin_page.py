import html as htmllib
import json
import re

import pytest

from build import build
from conftest import EPILEPSY
from content import CONTENT

STATES = {"loading", "unavailable", "problem", "signed-out", "not-admin", "tools"}


def read(out, path="admin"):
    return (out / path / "index.html").read_text(encoding="utf-8")


def catalog(out):
    data = re.search(r'<script type="application/json" id="catalog">(.*?)</script>', read(out), re.S)
    return json.loads(data.group(1))


@pytest.fixture(scope="module")
def page(built):
    return htmllib.unescape(read(built))


def view(page, name):
    return re.search(rf'<section[^>]* data-view="{name}".*?</section>', page, re.S).group(0)


def test_catalog_lists_every_session(built):
    assert catalog(built) == [
        {"program": p["slug"], "programTitle": p["title"], "reviewed": bool(p.get("reviewed")), "paid": bool(p.get("price")),
         "session": s["slug"], "sessionTitle": s.get("title") or s["slug"]}
        for p in CONTENT["programs"] for s in p.get("sessions") or []]
    assert catalog(built)


def test_catalog_with_awkward_titles_and_a_second_program(tmp_path):
    first = {**EPILEPSY, "reviewed": False, "sessions": [{"slug": "session-1"}]}
    second = {**first, "slug": "second", "title": "</script><b>\"Second\" & more",
              "sessions": [{"slug": "one", "title": None}, {"slug": "two", "title": "Two"}]}
    build(tmp_path / "out", {**CONTENT, "programs": [first, second], "nav": [], "footer_links": []})
    rows = catalog(tmp_path / "out")
    assert [(r["program"], r["session"]) for r in rows] == [
        (first["slug"], "session-1"), ("second", "one"), ("second", "two")]
    assert rows[1]["programTitle"] == second["title"]
    assert rows[1]["sessionTitle"] == "one"  # no title yet: the same name as on its own page


def test_catalog_says_whether_a_program_is_reviewed(tmp_path):
    session = {"slug": "one", "title": "One", "minutes": 20, "steps": ["Breathe."]}
    programs = [{**EPILEPSY, "reviewed": True, "sessions": [session]},
                {**EPILEPSY, "nav": None, "slug": "second", "reviewed": False, "sessions": [session]}]
    build(tmp_path / "out", {**CONTENT, "programs": programs, "nav": [], "footer_links": []})
    assert [r["reviewed"] for r in catalog(tmp_path / "out")] == [True, False]


@pytest.mark.parametrize("private", [True, False])
def test_admin_page_is_never_indexed(tmp_path, private):
    build(tmp_path / "out", {**CONTENT, "private": private})
    assert '<meta name="robots" content="noindex, nofollow">' in read(tmp_path / "out")
    assert "canonical" not in read(tmp_path / "out")


def test_only_the_account_page_links_to_it_and_hides_that_link(built):
    linking = [f.parent.name for f in built.rglob("index.html")
               if re.search(r'href="[./]*admin/', f.read_text(encoding="utf-8"))]
    assert linking == ["account"]
    assert re.search(r'<p id="admin-link" hidden><a href="\.\./admin/">', read(built, "account"))


def test_every_state_has_a_view_and_only_loading_shows_at_first(page):
    tags = [(m.group(1), m.group(0)) for m in re.finditer(r'<\w+[^>]* data-view="([^"]+)"[^>]*>', page)]
    assert {name for name, _ in tags} == STATES
    assert [name for name, tag in tags if " hidden" not in tag] == ["loading"]


def test_wording_of_the_views(page):
    assert "This page is for administrators." in view(page, "not-admin")
    assert 'id="other-account-button"' in view(page, "not-admin")
    assert re.search(r'<a class="btn" id="sign-in-link"[^>]*>Sign in</a>', view(page, "signed-out"))


@pytest.mark.parametrize("reviewed", [(False, False), (True, False), (True, True)])
def test_inviting_warns_while_a_program_is_unreviewed(tmp_path, reviewed):
    session = {"slug": "one", "title": "One", "minutes": 20, "steps": ["Breathe."]}
    programs = [{**EPILEPSY, "nav": None, "slug": f"p{i}", "reviewed": yes, "sessions": [session]} for i, yes in enumerate(reviewed)]
    build(tmp_path / "out", {**CONTENT, "programs": programs, "nav": [], "footer_links": []})
    invites = re.search(r'<h2 id="invites-heading">.*?<form', read(tmp_path / "out"), re.S).group(0)
    assert ("medically reviewed" in invites) is (not all(reviewed))


def test_invites_say_that_no_email_is_sent(page):
    assert "doesn't send them an email" in page


def test_at_most_one_main_button_per_section(page):
    tools = page[page.index('data-view="tools"'):]
    parts = re.split(r"<h2|<template", tools)
    assert len(parts) > 4
    for part in parts:
        # A template is repeated, so a main button in it would appear several times.
        allowed = 0 if part.startswith(" id=") and "template" in part.split(">")[0] else 1
        assert len(re.findall(r'class="btn"', part)) <= allowed, part


def test_every_form_has_a_live_message_area(page):
    forms = re.findall(r"<form.*?</form>", page, re.S)
    assert len(forms) == 3  # invites, a course buyer (there is a paid course), and one video link
    for form in forms:
        assert 'aria-live="polite"' in form and 'method="post"' in form


def test_page_loads_its_script(page):
    assert '<script type="module" src="../assets/js/admin-page.js"></script>' in page


def test_privacy_page_says_that_we_can_remove_a_record_too(built):
    privacy = htmllib.unescape(read(built, "privacy"))
    assert ("until you delete your account. We can also remove them. These are two separate steps: if we remove "
            "only your member record, your sign-in account, with your email address, stays until we remove that "
            "too.") in privacy
