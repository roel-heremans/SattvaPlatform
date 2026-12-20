import html as htmllib
import re
from html.parser import HTMLParser

import pytest

from conftest import EPILEPSY as P
from content import CONTENT

PATH = f"{P['slug']}/{P['sessions'][0]['slug']}"
STATES = {"loading", "unavailable", "problem", "signed-out", "unconfirmed", "unfinished",
          "not-invited", "no-video", "allowed", "player"}


@pytest.fixture(scope="module")
def page(built):
    return htmllib.unescape((built / PATH / "index.html").read_text(encoding="utf-8"))


def view(page, name):
    """The HTML of every section shown for this state."""
    found = [m.group(0) for m in re.finditer(r'<(section|div)[^>]* data-view="([^"]+)".*?</\1>', page, re.S)
             if name in m.group(2).split()]
    assert found, name
    return "\n".join(found)


def test_every_state_has_a_view_and_only_loading_shows_at_first(page):
    tags = [(m.group(1).split(), m.group(0)) for m in re.finditer(r'<\w+[^>]* data-view="([^"]+)"[^>]*>', page)]
    assert {name for names, _ in tags for name in names} == STATES
    assert [names for names, tag in tags if " hidden" not in tag] == [["loading"]]


def test_nothing_from_youtube_is_in_the_page(page):
    assert "<iframe" not in page
    assert not re.search(r"youtube[-.]|youtu\.be|ytimg", page, re.I)  # the safety text may name YouTube


def test_text_is_readable_without_javascript(page):
    readable = re.sub(r'<div id="video".*?<aside', "<aside", page, flags=re.S)
    for text in (*(P["sessions"][0].get("steps") or []), *P["safety"]["short"]):
        assert text in readable
    assert re.search(r"<noscript>.*JavaScript.*</noscript>", page)


def test_wording_of_each_state(page):
    assert re.search(r'<a class="btn"[^>]*>Sign in to watch</a>', view(page, "signed-out"))
    invited = view(page, "not-invited")
    assert "This program is by invitation for now" in invited
    assert f'href="mailto:{CONTENT["contact_email"]}"' in invited
    assert "This video will be here shortly" in view(page, "no-video")
    assert "Videos are not available yet" in view(page, "unavailable")
    assert re.search(r'<button[^>]*id="retry-button"', view(page, "problem"))
    unconfirmed = view(page, "unconfirmed")
    assert "I've confirmed" in unconfirmed and 'id="resend-button"' in unconfirmed
    assert 'href="../../sign-in/"' in view(page, "unfinished")


def test_people_who_are_not_invited_can_check_again(page):
    assert re.search(r'<button class="btn btn-secondary"[^>]*id="check-again-button">Check again</button>', view(page, "not-invited"))


def test_play_button_is_a_labelled_button(page):
    assert re.search(r'<button class="btn play-button" type="button" id="play-button">.*Play the video\s*</button>',
                     view(page, "allowed"), re.S)


def test_states_are_announced_but_the_player_is_outside_the_announced_part(page):
    states = re.search(r'<div class="video-states" aria-live="polite">.*?</div>', page, re.S).group(0)
    for name in STATES - {"problem", "player"}:  # a problem is announced by its own message
        assert re.search(rf'data-view="{name}"', states), name
    assert 'id="player"' not in states


class LiveAreas(HTMLParser):
    """Finds live areas inside other live areas."""

    VOID = {"meta", "link", "img", "input", "br"}

    def __init__(self, html):
        super().__init__()
        self.open, self.nested, self.count = [], [], 0
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        live = "aria-live" in dict(attrs)
        self.count += live
        if live and any(self.open):
            self.nested.append(attrs)
        if tag not in self.VOID:
            self.open.append(live)

    def handle_endtag(self, tag):
        self.open.pop()


def test_no_live_area_is_inside_another(built):
    for path in (PATH, "sign-in", "account", "admin"):
        areas = LiveAreas((built / path / "index.html").read_text(encoding="utf-8"))
        assert areas.count and not areas.open and areas.nested == [], path


def test_people_with_the_wrong_address_can_change_account(page):
    for state in ("unconfirmed", "not-invited"):
        assert re.search(r'Not the right address\?\s*<button[^>]*id="other-account-button">Use another account<',
                         view(page, state)), state
    assert "sign in with the address we invited, or write to us" in view(page, "not-invited")


def test_problem_view_has_our_address(built):
    for path in (PATH, "sign-in", "account", "admin"):
        html = htmllib.unescape((built / path / "index.html").read_text(encoding="utf-8"))
        assert f'href="mailto:{CONTENT["contact_email"]}"' in view(html, "problem"), path
        assert re.search(r'id="problem-account" hidden>.*<button[^>]*id="problem-sign-out">Sign out<', view(html, "problem"), re.S), path


def test_heading_can_take_focus_when_a_pressed_button_disappears(page):
    assert re.search(r'<h1 tabindex="-1">', page)


def test_page_loads_its_script(page):
    assert '<script type="module" src="../../assets/js/session-page.js"></script>' in page


def test_privacy_page_names_the_session_pages_among_those_that_load_firebase(built):
    privacy = htmllib.unescape((built / "privacy/index.html").read_text(encoding="utf-8"))
    assert "such as the sign-in, account and session pages, load Firebase's code from Google's servers" in privacy
