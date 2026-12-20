import html as htmllib
import re

from conftest import EPILEPSY
from content import CONTENT


def text(out, path):
    return (out / path / "index.html").read_text(encoding="utf-8")


def test_nav_and_footer_link_program_safety_and_privacy(built):
    html = text(built, "")
    for target in ("yoga-pranayama-epilepsy/", "yoga-pranayama-epilepsy/safety/", "privacy/"):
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
