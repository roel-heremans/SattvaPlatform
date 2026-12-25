from html.parser import HTMLParser
import re

import pytest

from build import build
from conftest import EPILEPSY, NO_PROGRAM_LINKS
from content import CONTENT

SESSION = f"{EPILEPSY['slug']}/{EPILEPSY['sessions'][0]['slug']}"
PERMISSION = "You may email me about new sessions and programs."


class Form(HTMLParser):
    """Collects inputs, labels, live areas and scripts."""

    def __init__(self, html):
        super().__init__()
        self.inputs, self.labels, self.live, self.scripts = [], {}, [], []
        self.body = {}
        self.account_link = None
        self._label = None
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "input":
            self.inputs.append(a)
        if tag == "label":
            self._label = a["for"]
            self.labels[self._label] = ""
        if tag == "body":
            self.body = a
        if tag == "script":
            self.scripts.append(a)
        if "aria-live" in a:
            self.live.append(a)
        if "data-account-link" in a:
            self.account_link = a

    def handle_endtag(self, tag):
        if tag == "label":
            self._label = None

    def handle_data(self, data):
        if self._label:
            self.labels[self._label] += data


def html(out, path):
    return (out / path / "index.html").read_text(encoding="utf-8")


def form(out, path):
    return Form(html(out, path))


@pytest.mark.parametrize("path", ["sign-in", "account"])
def test_permission_box_is_unticked_optional_and_worded_exactly(built, path):
    f = form(built, path)
    boxes = [i for i in f.inputs if i.get("type") == "checkbox"]
    assert len(boxes) == 1
    assert "checked" not in boxes[0] and "required" not in boxes[0]
    assert f.labels[boxes[0]["id"]].strip() == PERMISSION


def test_permission_wording_matches_the_privacy_page(built):
    assert PERMISSION in html(built, "privacy").replace("&#34;", '"')


@pytest.mark.parametrize("path", ["sign-in", "account"])
def test_every_input_has_a_label_and_autocomplete(built, path):
    f = form(built, path)
    assert f.inputs
    assert len({i["id"] for i in f.inputs}) == len(f.inputs)
    for i in f.inputs:
        assert f.labels.get(i["id"], "").strip(), i
        if i["type"] != "checkbox":
            assert i.get("autocomplete"), i


def test_autocomplete_and_types_fit_each_field(built):
    fields = {i["id"]: (i["type"], i.get("autocomplete"))
              for path in ("sign-in", "account") for i in form(built, path).inputs}
    assert fields["sign-in-email"] == ("email", "username")
    assert fields["sign-in-password"] == ("password", "current-password")
    assert fields["create-email"] == ("email", "username")
    assert fields["create-password"] == ("password", "new-password")
    assert fields["reset-email"] == ("email", "username")
    assert fields["finish-name"] == ("text", "name")
    assert fields["account-name"] == ("text", "name")
    assert fields["delete-password"] == ("password", "current-password")


def test_create_account_asks_only_for_email_and_password(built):
    section = re.search(r'<section id="create".*?</section>', html(built, "sign-in"), re.S).group(0)
    assert re.findall(r'<input[^>]*type="(\w+)"', section) == ["email", "password"]


@pytest.mark.parametrize("path", ["sign-in", "account"])
def test_every_form_has_a_live_message_area(built, path):
    page = html(built, path)
    forms = re.findall(r"<form.*?</form>", page, re.S)
    assert forms
    for f in forms:
        assert 'aria-live="polite"' in f
        assert 'method="post"' in f  # so a password never ends up in the address if the script fails


def test_confirmation_screen_warns_people_who_did_not_sign_up(built):
    page = html(built, "sign-in").replace("&#39;", "'")
    assert "If you didn't create this account, please don't confirm it." in page


def test_pages_know_the_site_root_and_load_their_script(built):
    for path, root in (("", "./"), ("sign-in", "../"), ("account", "../"),
                       (SESSION, "../../")):
        f = form(built, path)
        assert f.body["data-root"] == root
        assert {"type": "module", "src": f"{root}assets/js/header.js"} in f.scripts
        if path in ("sign-in", "account"):
            assert {"type": "module", "src": f"{root}assets/js/{path}-page.js"} in f.scripts


def test_header_links_to_sign_in_on_every_page(built):
    for path, root in (("", ""), ("privacy", "../"), (SESSION, "../../")):
        link = form(built, path).account_link
        assert link["href"] == f"{root}sign-in/"
        assert link["data-account-href"] == f"{root}account/"


def test_account_pages_say_so_without_javascript(built):
    for path in ("sign-in", "account"):
        assert "<noscript>" in html(built, path)


def test_account_pages_do_not_mention_health(built):
    for path in ("sign-in", "account"):
        main = re.search(r"<main.*?</main>", html(built, path), re.S).group(0)
        assert not re.search(r"health|epilep|seizure|medica", main, re.I)


def test_account_pages_work_without_programs(tmp_path):
    content = {**CONTENT, "programs": [], **NO_PROGRAM_LINKS}
    build(tmp_path / "out", content)
    assert (tmp_path / "out/sign-in/index.html").is_file()


def test_page_after_a_stopped_deletion_offers_home_and_our_address(built):
    ended = re.search(r'<section data-view="ended".*?</section>', html(built, "account"), re.S).group(0)
    assert re.search(r'<a class="btn" id="ended-home" href="\.\./"', ended)
    assert f'href="mailto:{CONTENT["contact_email"]}"' in ended
