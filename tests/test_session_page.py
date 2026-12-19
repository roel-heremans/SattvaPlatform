import html as htmllib
import re

import pytest

from content import CONTENT

P = CONTENT["programs"][0]
PATH = f"{P['slug']}/session-1"
STATES = {"loading", "unavailable", "problem", "signed-out", "unconfirmed", "unfinished",
          "not-invited", "no-video", "allowed", "player"}


@pytest.fixture(scope="module")
def page(built):
    return htmllib.unescape((built / PATH / "index.html").read_text(encoding="utf-8"))


def view(page, name):
    m = re.search(rf'<(section|div)[^>]* data-view="{name}".*?</\1>', page, re.S)
    assert m, name
    return m.group(0)


def test_every_state_has_a_view_and_only_loading_shows_at_first(page):
    tags = {m.group(1): m.group(0) for m in re.finditer(r'<\w+[^>]* data-view="([^"]+)"[^>]*>', page)}
    assert set(tags) == STATES
    assert {name for name, tag in tags.items() if " hidden" not in tag} == {"loading"}


def test_nothing_from_youtube_is_in_the_page(page):
    assert "<iframe" not in page
    assert not re.search(r"youtube|youtu\.be", page, re.I)


def test_text_is_readable_without_javascript(page):
    readable = re.sub(r'<div id="video".*?<aside', "<aside", page, flags=re.S)
    for text in (*P["sessions"][0]["steps"], *P["safety"]["short"]):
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


def test_play_button_is_a_labelled_button(page):
    assert re.search(r'<button class="btn play-button" type="button" id="play-button">.*Play the video\s*</button>',
                     view(page, "allowed"), re.S)


def test_states_are_announced_but_the_player_is_outside_the_announced_part(page):
    states = re.search(r'<div class="video-states" aria-live="polite">.*?</div>', page, re.S).group(0)
    assert 'data-view="allowed"' in states and 'data-view="problem"' in states
    assert 'id="player"' not in states


def test_heading_can_take_focus_when_a_pressed_button_disappears(page):
    assert re.search(r'<h1 tabindex="-1">', page)


def test_page_loads_its_script(page):
    assert '<script type="module" src="../../assets/js/session-page.js"></script>' in page


def test_privacy_page_names_the_session_pages_among_those_that_load_firebase(built):
    privacy = htmllib.unescape((built / "privacy/index.html").read_text(encoding="utf-8"))
    assert "such as the sign-in, account and session pages, load Firebase's code from Google's servers" in privacy
