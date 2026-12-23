import html as htmllib
import re

import pytest

from build import build
from conftest import EPILEPSY
from content import CONTENT


def text(out, path):
    return (out / path / "index.html").read_text(encoding="utf-8")


def test_the_site_menu_links_every_program_and_privacy(built):
    html = text(built, "")
    for target in ("yoga-pranayama-epilepsy/", "blissbody/", "privacy/"):
        assert html.count(f'href="{target}"') >= 2, target  # in the menu and the footer


def test_the_epilepsy_pages_link_their_program_safety_and_privacy(built):
    html = text(built, "yoga-pranayama-epilepsy/session-1")
    for target in ("../", "../safety/", "../../privacy/"):
        assert f'href="{target}"' in html, target


def test_home_card_links_to_program(built):
    assert re.search(r'<article class="card">.*?href="yoga-pranayama-epilepsy/"', text(built, ""), re.S)


def test_program_page_lists_sessions_in_order(built):
    html = text(built, "yoga-pranayama-epilepsy")
    links = [html.index(f'href="{slug}/"') for slug in ("safety", *(s["slug"] for s in EPILEPSY["sessions"]))]
    assert links == sorted(links)


def test_privacy_page_covers_every_point(built):
    html = htmllib.unescape(text(built, "privacy"))
    assert CONTENT["privacy"]["controller"] in html
    low = html.lower()
    assert "Caminho de Jangao 154, 9360-523 Ponta do Sol" in html
    assert "info@sattva-reset.com" in html
    for phrase in ("nina reiss and roel heremans", "firebase", "youtube", "github", "outside the eu",
                   "contact permission", "invite", "delete your account", "your rights", "cnpd",
                   "health", "analytics", "play"):
        assert phrase in low, phrase


@pytest.mark.parametrize("note", ["Only for people we know.", ""])
def test_people_read_who_the_videos_are_for_before_they_make_an_account(tmp_path, note):
    build(tmp_path / "out", {**CONTENT, "invitation_note": note})
    session = f"{EPILEPSY['slug']}/{EPILEPSY['sessions'][0]['slug']}"
    places = {EPILEPSY["slug"]: r"<main.*?<h2", session: r'<section data-view="signed-out".*?</section>',
              "sign-in": r'<section id="create".*?<form'}
    for path, part in places.items():
        before = re.search(part, text(tmp_path / "out", path), re.S).group(0)
        assert f"<p>{note}</p>" in before if note else "<p></p>" not in before, path
