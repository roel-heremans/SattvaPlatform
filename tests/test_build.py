import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

import pytest

import build as build_module
from build import ContentError, build
from content import CONTENT
from paths import rel


class Page(HTMLParser):
    """Collects what the tests need from one HTML page."""

    def __init__(self):
        super().__init__()
        self.links = []   # values of href and src
        self.ids = set()
        self.h1 = 0
        self.robots = None
        self.canonical = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "h1":
            self.h1 += 1
        if tag == "meta" and a.get("name") == "robots":
            self.robots = a.get("content")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href")
        for key in ("href", "src"):
            if key in a:
                self.links.append(a[key])
        if "id" in a:
            self.ids.add(a["id"])


def parse(path):
    p = Page()
    p.feed(path.read_text(encoding="utf-8"))
    return p


def pages(out):
    return sorted(out.rglob("index.html"))


def test_every_page_is_noindex_when_private(built):
    assert CONTENT["private"] is True
    for f in pages(built):
        assert parse(f).robots == "noindex, nofollow", f


def test_no_noindex_when_private_is_false(tmp_path):
    out = tmp_path / "out"
    build(out, {**CONTENT, "private": False})
    for f in pages(out):
        if f.parent.name == "admin":  # never indexed: see test_admin_page.py
            continue
        p = parse(f)
        assert p.robots is None, f
        assert p.canonical and p.canonical.startswith(CONTENT["base_url"]), f


def test_internal_links_resolve(built):
    checked = 0
    for f in pages(built):
        for link in parse(f).links:
            parts = urlsplit(link)
            if parts.scheme:  # external or mailto
                continue
            assert not link.startswith("/"), f"{f}: absolute link {link}"
            if not parts.path:  # same-page anchor
                assert parts.fragment in parse(f).ids, f"{f}: {link}"
                continue
            target = (f.parent / parts.path).resolve()
            if target.is_dir():
                target = target / "index.html"
            assert target.is_file(), f"{f}: broken link {link}"
            checked += 1
    assert checked > 0


ALLOWED_EXTERNAL_HOSTS = {"sattva-reset.com", "www.epilepsy.org.uk", "www.cnpd.pt"}


def test_external_links_are_only_known_hosts(built):
    for f in pages(built):
        for link in parse(f).links:
            parts = urlsplit(link)
            if parts.scheme in ("http", "https"):
                assert parts.hostname in ALLOWED_EXTERNAL_HOSTS, f"{f}: {link}"


def test_one_h1_per_page(built):
    for f in pages(built):
        assert parse(f).h1 == 1, f


def test_home_mentions_both_teachers(built):
    text = (built / "index.html").read_text(encoding="utf-8")
    assert "Roel" in text and "Nina" in text


def test_invalid_content_is_rejected(tmp_path):
    bad_slug = {**CONTENT, "programs": [{"slug": "Bad_Slug"}]}
    with pytest.raises(ContentError):
        build(tmp_path / "a", bad_slug)
    bad_link = {**CONTENT, "nav": [{"label": "X", "page": "nope"}]}
    with pytest.raises(ContentError):
        build(tmp_path / "b", bad_link)
    dup = {**CONTENT, "pages": CONTENT["pages"] * 2}
    with pytest.raises(ContentError):
        build(tmp_path / "c", dup)


def without(item, key):
    return {k: v for k, v in item.items() if k != key}


A_PROGRAM = {"slug": "one", "title": "One", "intro": "First", "sessions": []}


@pytest.mark.parametrize("key", ["slug", "title", "intro"])
@pytest.mark.parametrize("broken", [without, lambda item, key: {**item, key: ""}], ids=["missing", "empty"])
def test_a_program_without_a_needed_detail_is_named(tmp_path, key, broken):
    with pytest.raises(ContentError, match=f"program .*missing {key}"):
        build(tmp_path / "out", {**CONTENT, "programs": [broken(A_PROGRAM, key)]})


def test_a_session_without_a_slug_is_named(tmp_path):
    program = {**A_PROGRAM, "sessions": [{"title": "No slug"}]}
    with pytest.raises(ContentError, match="one: session 1: missing slug"):
        build(tmp_path / "out", {**CONTENT, "programs": [program]})


@pytest.mark.parametrize("key", ["id", "slug", "template", "title"])
def test_a_page_without_a_needed_detail_is_named(tmp_path, key):
    page = {"id": "extra", "slug": "extra", "template": "privacy.html.j2", "title": "Extra"}
    with pytest.raises(ContentError, match=f"page .*missing {key}"):
        build(tmp_path / "out", {**CONTENT, "pages": [*CONTENT["pages"], without(page, key)]})


def test_build_never_deletes_the_sources(tmp_path, monkeypatch):
    # A copy of the layout, so that a broken guard can't delete the real repo.
    root = tmp_path / "parent" / "repo"
    (root / "src" / "templates").mkdir(parents=True)
    (root / "assets").mkdir()
    monkeypatch.setattr(build_module, "ROOT", root)
    monkeypatch.setattr(build_module, "SRC_DIR", root / "src")
    (tmp_path / "link").symlink_to(root)
    for target in (root, root / "src", root.parent, root / "src" / "templates", root / "src" / ".." / "src",
                   tmp_path / "link"):
        with pytest.raises(ValueError, match="refusing"):
            build(target, CONTENT)
        assert (root / "src" / "templates").is_dir()


def test_build_returns_warning_list(tmp_path):
    assert isinstance(build(tmp_path / "out", CONTENT), list)


@pytest.mark.parametrize("src,dst,expected", [
    ("", "", "./"),
    ("", "a/", "a/"),
    ("a/", "", "../"),
    ("a/", "b/", "../b/"),
    ("a/b/", "", "../../"),
    ("a/", "assets/css/styles.css", "../assets/css/styles.css"),
    ("a/", "b/#x", "../b/#x"),
])
def test_rel(src, dst, expected):
    assert rel(src, dst) == expected
