"""
Generate output/ from src/content.py and src/templates/.
Run from the project root: python src/build.py   (or ./build-output.sh)
With UPCOMING=1 it also shows the programs that aren't published yet.
"""
import json
import os
import re
import shutil
import sys
from itertools import groupby
from pathlib import Path

SRC_DIR = Path(__file__).resolve().parent
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from jinja2 import Environment, FileSystemLoader, StrictUndefined, pass_context

from content import CONTENT
from paths import page_path, rel

ROOT = SRC_DIR.parent
TEMPLATES_DIR = SRC_DIR / "templates"
OUT_DIR = ROOT / "output"
MARKER = ".sattva-build"  # in builds outside this repo: says that a next build may empty the folder
SLUG = re.compile(r"^[a-z0-9-]+$")


class ContentError(Exception):
    """src/content.py is invalid."""


def _check_links(name, links, page_ids):
    for link in links:
        if "label" not in link or ("page" in link) == ("href" in link):
            raise ContentError(f"{name}: each link needs a label and either a page or an href: {link}")
        if "page" in link and link["page"] not in page_ids:
            raise ContentError(f"{name}: unknown page {link['page']!r}")


RESERVED_PROGRAM_SLUGS = {"privacy", "sign-in", "account", "admin", "assets"}
RESERVED_SESSION_SLUGS = {"safety"}
SESSION_FIELDS = (("title", "title"), ("minutes", "length in minutes"), ("steps", "steps"))
SAFETY_FIELDS = ("intro", "points")
# The safety points beside each video. A free program can't do without them; a paid course may leave them out
# and point to its safety page from the course page and the menu only.
SHORT_SAFETY = ("short",)
# Seizure first aid. A free program can't do without it; a paid course may leave all of it out.
EMERGENCY_FIELDS = ("emergency_heading", "emergency_intro", "emergency_calls",
                    "firstaid_heading", "firstaid", "emergency_source_note", "our_note")
# What a program and a session may have besides the fields that the build asks for.
PROGRAM_EXTRAS = {
    "price": None,  # the program's entry in payments/prices.json: people have to buy it
    "eyebrow": "", "language_note": "", "includes": (),
    "draft_notice": "",  # instead of the site's own, while "reviewed" is False
    "video_shape": "upright",  # or "wide"
    "nav": None,  # its own links for the menu and the footer on its pages, instead of the site's
    # Its own look: a class on its pages, and a picture for each session in assets/images/<slug>/<session>.jpg.
    "look": "",
    "banners": {},  # a picture above a group of sessions: {group: file in assets/images/<slug>/}
    "sheets": (),  # pages of texts that go with the sessions, such as mantras: see blissbody_sheets.py
}
SESSION_EXTRAS = {"group": "", "about": ()}
PRICES = json.loads((ROOT / "payments" / "prices.json").read_text(encoding="utf-8"))


BREATH_KINDS = {"in", "hold-in", "out", "hold-out", "pump"}
BREATH_SHAPES = {"triangle", "stair", "square", "sides", "wave", "beats"}


def check_breathe(breathe: dict, page_ids: set) -> None:
    """Raise ContentError unless the Breathe practices (src/breathe.py) can be breathed and drawn."""
    seen = set()
    for practice in breathe["practices"]:
        name = f"breathe {practice.get('id')!r}"
        for key in ("id", "name", "title", "safety_line"):
            _require_text(name, practice, key)
        if practice["id"] in seen:
            raise ContentError(f"{name}: twice")
        seen.add(practice["id"])
        if "confirm" in practice:
            _require_text(name, practice, "confirm")
        if not isinstance(practice.get("reviewed"), bool):
            raise ContentError(f"{name}: reviewed must be True or False")
        if practice.get("shape") not in BREATH_SHAPES:
            raise ContentError(f"{name}: shape must be one of {sorted(BREATH_SHAPES)}")
        versions = practice.get("versions", {})
        if set(versions) != {"gentle", "full"}:
            raise ContentError(f"{name}: needs a gentle and a full version, and nothing else")
        for label, version in versions.items():
            where = f"{name} {label}"
            _require_text(where, version, "label")
            if "safety_line" in version:
                _require_text(where, version, "safety_line")
            if not isinstance(version.get("rounds"), int) or version["rounds"] < 1:
                raise ContentError(f"{where}: rounds must be a whole number of at least 1")
            most = version.get("max_rounds")
            if isinstance(most, bool) or not isinstance(most, int) or most < version["rounds"]:
                raise ContentError(f"{where}: max_rounds must be a whole number, at least its rounds")
            if not version.get("phases"):
                raise ContentError(f"{where}: no phases")
            for phase in version["phases"]:
                if phase.get("kind") not in BREATH_KINDS:
                    raise ContentError(f"{where}: a phase's kind must be one of {sorted(BREATH_KINDS)}")
                seconds = phase.get("seconds")
                if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or seconds <= 0:
                    raise ContentError(f"{where}: a phase needs more than 0 seconds")
                _require_text(where, phase, "word")
                sips = phase["kind"] == "in" and practice["shape"] == "stair"
                pumps = phase["kind"] == "pump"
                if pumps and practice["shape"] != "beats":
                    raise ContentError(f"{where}: pumps only in a practice of beats")
                if pumps and "steps" not in phase:
                    raise ContentError(f"{where}: a pump phase needs its steps (the pumps)")
                if "steps" in phase and (not (sips or pumps) or isinstance(phase["steps"], bool)
                                         or not isinstance(phase["steps"], int) or phase["steps"] < 1):
                    raise ContentError(f"{where}: only the in-breath of a stair (sips) and pumps have steps")
                grow = phase.get("grow")
                if grow is not None and not (isinstance(grow, dict) and _number(grow.get("by")) and grow["by"] > 0
                                             and _number(grow.get("most")) and grow["most"] >= seconds):
                    raise ContentError(f"{where}: grow needs by > 0 and most ≥ seconds")
                if "quiet" in phase and not isinstance(phase["quiet"], bool):
                    raise ContentError(f"{where}: quiet must be True or False")
    text = breathe["text"]
    _check_links("breathe invitations", text["invitations"], page_ids)
    _check_links("breathe unlock link", [text["unlock_link"]], page_ids)


def _number(value) -> bool:
    return not isinstance(value, bool) and isinstance(value, (int, float))


def _require_text(where: str, item: dict, key: str) -> None:
    if not isinstance(item.get(key), str) or not item[key].strip():
        raise ContentError(f"{where}: missing {key}")


def check_pages(pages: list[dict]) -> None:
    """Raise ContentError if a page lacks a detail that the build needs."""
    for number, page in enumerate(pages, 1):
        where = f"page {page.get('id') or number}"
        for key in ("id", "template", "title"):
            _require_text(where, page, key)
        if not isinstance(page.get("slug"), str):  # "" is the home page
            raise ContentError(f"{where}: missing slug")


def check_programs(programs: list[dict]) -> list[str]:
    """Raise ContentError on missing program details or bad slugs, or on missing session details in a reviewed
    program.

    Missing session details in an unreviewed program are returned as warnings.
    """
    warnings = []
    seen_programs = set()
    for number, program in enumerate(programs, 1):
        _require_text(f"program {number}", program, "slug")
        slug = program["slug"]
        if not SLUG.match(slug) or slug in RESERVED_PROGRAM_SLUGS:
            raise ContentError(f"invalid program slug {slug!r}")
        if slug in seen_programs:
            raise ContentError(f"duplicate program slug {slug!r}")
        seen_programs.add(slug)
        for key in ("title", "intro"):
            _require_text(f"program {slug}", program, key)
        safety = program.get("safety")
        if not safety or not isinstance(safety, dict):
            raise ContentError(f"program {slug}: missing safety (the text of its safety page)")
        needed = SAFETY_FIELDS
        if not program.get("price") or any(safety.get(key) for key in EMERGENCY_FIELDS):
            needed += EMERGENCY_FIELDS
        if not program.get("price"):
            needed += SHORT_SAFETY
        for key in needed:
            if not safety.get(key):
                raise ContentError(f"program {slug}: safety: missing {key}")
        if program.get("price") and program["price"] not in PRICES:
            raise ContentError(f"program {slug}: no price {program['price']!r} in payments/prices.json")
        if program.get("price") and program["price"] != slug:
            raise ContentError(f"program {slug}: its price must have the same name as its slug")
        if program.get("video_shape", "upright") not in ("upright", "wide"):
            raise ContentError(f"program {slug}: video_shape must be upright or wide")
        if program.get("look") and not SLUG.match(program["look"]):
            raise ContentError(f"program {slug}: invalid look {program['look']!r}")
        pictures = ROOT / "assets" / "images" / slug
        groups = {session.get("group", "") for session in program.get("sessions") or []}
        for group, banner in (program.get("banners") or {}).items():
            if group not in groups:
                raise ContentError(f"program {slug}: a banner for {group!r}, which has no sessions")
            if not (pictures / banner).is_file():
                raise ContentError(f"program {slug}: no picture {banner} in assets/images/{slug}/")
        taken = {session.get("slug") for session in program.get("sessions") or []} | RESERVED_SESSION_SLUGS
        for sheet in program.get("sheets") or ():
            for key in ("slug", "title", "label"):
                _require_text(f"program {slug}: a sheet", sheet, key)
            if not SLUG.match(sheet["slug"]) or sheet["slug"] in taken:
                raise ContentError(f"program {slug}: the sheet slug {sheet['slug']!r} is invalid or taken")
            taken.add(sheet["slug"])
            downloads = ROOT / "assets" / "downloads" / slug
            for item in [sheet, *(sheet.get("items") or [])]:
                for file in (item.get("downloads") or {}).values():
                    if not (downloads / file).is_file():
                        raise ContentError(f"{slug}/{sheet['slug']}: no file {file} in assets/downloads/{slug}/")
            for item in sheet.get("items") or []:
                for link in ([item["link"]] if item.get("link") else []) + list(item.get("links", ())):
                    if not str(link.get("href", "")).startswith("https://") or not link.get("label"):
                        raise ContentError(f"{slug}/{sheet['slug']}: each link of {item.get('name')} needs a label "
                                           "and an https address")
                for key in ("id", "name"):
                    _require_text(f"{slug}/{sheet['slug']}", item, key)
                for step in item.get("steps") or ():
                    # A step is its text, or {"text", "image", "alt"}: a picture of that step in assets/images/<slug>/
                    if isinstance(step, dict):
                        for key in ("text", "image", "alt"):
                            _require_text(f"{slug}/{sheet['slug']}: a step of {item['name']}", step, key)
                        if not (pictures / step["image"]).is_file():
                            raise ContentError(f"{slug}/{sheet['slug']}: no picture {step['image']} in "
                                               f"assets/images/{slug}/")
                if item.get("group") and item["group"] not in groups:
                    raise ContentError(f"{slug}/{sheet['slug']}: {item['name']} is for {item['group']!r}, "
                                       "which has no sessions")
        seen_sessions = set()
        for session_number, session in enumerate(program.get("sessions") or [], 1):
            _require_text(f"{slug}: session {session_number}", session, "slug")
            sslug = session["slug"]
            if not SLUG.match(sslug) or sslug in RESERVED_SESSION_SLUGS:
                raise ContentError(f"{slug}: invalid session slug {sslug!r}")
            if sslug in seen_sessions:
                raise ContentError(f"{slug}: duplicate session slug {sslug!r}")
            seen_sessions.add(sslug)
            if program.get("look") and not (pictures / f"{sslug}.jpg").is_file():
                raise ContentError(f"{slug}/{sslug}: no picture {sslug}.jpg in assets/images/{slug}/")
            for key, label in SESSION_FIELDS:
                if not session.get(key):
                    message = f"{slug}/{sslug}: missing {label}"
                    if program.get("reviewed"):
                        raise ContentError(message)
                    warnings.append(message)
    return warnings


def price_label(price: dict) -> str:
    """For example "€65", or "€65.50"."""
    if price["currency"] != "EUR":
        raise ContentError(f"no way to write prices in {price['currency']!r}")
    return "€" + price["amount"].removesuffix(".00")


def complete_programs(programs: list[dict]) -> list[dict]:
    """The programs with every detail that may be left out filled in, so that the templates can rely on them."""
    completed = []
    for program in programs:
        sessions = [{**SESSION_EXTRAS, **{key: session[key] for key in SESSION_EXTRAS if session.get(key)},
                     "slug": session["slug"], "title": session.get("title") or session["slug"],
                     "minutes": session.get("minutes"), "day": session.get("day"),
                     "needs": session.get("needs") or [], "steps": session.get("steps") or []}
                    for session in program.get("sessions") or []]
        price = PRICES[program["price"]] if program.get("price") else None
        completed.append({**PROGRAM_EXTRAS, **program, "reviewed": bool(program.get("reviewed")),
                          "price": price and price_label(price), "sessions": sessions,
                          "groups": [(name, list(group)) for name, group in groupby(sessions, lambda s: s["group"])]})
    return completed


TIMED_STEP = re.compile(r"^(?P<label>[^()]+?) \((?P<min>\d+):(?P<sec>[0-5]\d)(?:[–-]\d+:[0-5]\d)?\): (?P<rest>.+)$", re.S)


def timed_step(step: str):
    """Splits "Posture (2:12–2:25): text" into its label with the times, the start in seconds and the text.
    None for a step without a time."""
    found = TIMED_STEP.match(step)
    if not found:
        return None
    label = step[:step.index("): ") + 1]
    return {"label": label, "start": int(found["min"]) * 60 + int(found["sec"]), "rest": found["rest"]}


def with_upcoming(content: dict) -> dict:
    """The site with the programs that aren't published yet."""
    return {**content, "programs": [*content["programs"], *content["upcoming"]]}


def generated_pages(content: dict) -> list[dict]:
    """Program, safety and session pages, made from complete_programs()."""
    pages = []
    for program in content["programs"]:
        slug = program["slug"]
        sessions = program["sessions"]
        pages.append({"id": slug, "slug": slug, "template": "program.html.j2",
                      "title": program["title"], "css": "program", "program": program})
        pages.append({"id": f"{slug}/safety", "slug": f"{slug}/safety", "template": "safety.html.j2",
                      "title": "Practising safely", "css": "safety", "program": program})
        for sheet in program["sheets"]:
            pages.append({"id": f"{slug}/{sheet['slug']}", "slug": f"{slug}/{sheet['slug']}",
                          "template": "sheet.html.j2", "title": sheet["title"], "css": "sheet",
                          "program": program, "sheet": sheet})
        for i, session in enumerate(sessions):
            following = sessions[i + 1] if i + 1 < len(sessions) else None
            pages.append({
                "id": f"{slug}/{session['slug']}", "slug": f"{slug}/{session['slug']}",
                "template": "session.html.j2", "title": session["title"],
                "css": "session", "program": program, "session": session,
                "number": i + 1, "next": following,
                "next_id": f"{slug}/{following['slug']}" if following else None,
            })
    return pages


def catalog(programs: list[dict]) -> list[dict]:
    """Every session, for the admin page. It holds nothing that isn't on the public pages."""
    return [{"program": program["slug"], "programTitle": program["title"],
             "reviewed": program["reviewed"], "paid": bool(program["price"]),
             "session": session["slug"], "sessionTitle": session["title"]}
            for program in programs for session in program["sessions"]]


def validate(content: dict) -> tuple[dict, list[str]]:
    """Raise ContentError on invalid content; return it with complete programs, and a list of warnings."""
    check_pages(content["pages"])
    warnings = check_programs(content["programs"])
    content = {**content, "programs": complete_programs(content["programs"])}
    page_ids = set()
    for page in content["pages"] + generated_pages(content):
        if page["id"] in page_ids:
            raise ContentError(f"duplicate page id {page['id']!r}")
        page_ids.add(page["id"])
        if page["slug"] != "" and not all(SLUG.match(part) for part in page["slug"].split("/")):
            raise ContentError(f"invalid page slug {page['slug']!r}")
    check_breathe(content["breathe"], page_ids)
    announcement = content["home"].get("announcement")
    if announcement:
        for key in ("eyebrow", "heading", "text"):
            _require_text("home announcement", announcement, key)
        _check_links("home announcement", [announcement.get("link", {})], page_ids)
    _check_links("nav", content["nav"], page_ids)
    _check_links("footer_links", content["footer_links"], page_ids)
    for program in content["programs"]:
        if program["nav"]:
            _check_links(f"{program['slug']} nav", program["nav"], page_ids)
        for sheet in program["sheets"]:
            if sheet.get("link"):
                _check_links(f"{program['slug']}/{sheet['slug']} link", [sheet["link"]], page_ids)
    return content, warnings


def _write(out_dir: Path, path: str, html: str) -> None:
    target = out_dir / path / "index.html"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding="utf-8")


def _check_may_empty(out_dir: Path) -> bool:
    """Raises ValueError unless build() may delete what is in out_dir. Returns whether it needs a MARKER."""
    target = out_dir.resolve()  # follows links and "..", so that neither can lead somewhere else
    root = ROOT.resolve()
    if target == root / "output" or root / "test-results" in target.parents:
        return False
    if target == root or root in target.parents or target in root.parents:
        raise ValueError(f"refusing to build in {target}: in this repo only output/ and folders in test-results/ are emptied")
    if target.exists() and not (target.is_dir() and ((target / MARKER).is_file() or not any(target.iterdir()))):
        raise ValueError(f"refusing to build in {target}: it holds something that isn't an earlier build")
    return True


def build(out_dir: Path, content: dict) -> list[str]:
    """Write the site to out_dir and return warnings. Raises ContentError on invalid content."""
    content, warnings = validate(content)
    out_dir = Path(out_dir)
    needs_marker = _check_may_empty(out_dir)
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)
    if needs_marker:
        (out_dir / MARKER).touch()

    all_pages = content["pages"] + generated_pages(content)
    pages = {p["id"]: p for p in all_pages}
    env = Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True,
                      undefined=StrictUndefined)

    @pass_context
    def url(ctx, page_id, anchor=""):
        target = page_path(pages[page_id]) + (f"#{anchor}" if anchor else "")
        return rel(ctx["path"], target)

    def length(session):
        text = content["program_text"]
        if not session["minutes"]:
            return text["length_unknown"]
        return text["one_minute"] if session["minutes"] == 1 else text["minutes"].format(session["minutes"])

    env.globals["url"] = url
    env.globals["length"] = length
    env.globals["timed"] = timed_step
    env.globals["catalog"] = catalog

    for page in all_pages:
        path = page_path(page)
        html = env.get_template(page["template"]).render(
            content=content, page=page, path=path, root=rel(path, ""))
        _write(out_dir, path, html)

    shutil.copytree(ROOT / "assets", out_dir / "assets")
    return warnings


def main():
    content = with_upcoming(CONTENT) if os.environ.get("UPCOMING") == "1" else CONTENT
    for warning in build(OUT_DIR, content):
        print(f"warning: {warning}")
    print(f"Done. Output is in {OUT_DIR}")


if __name__ == "__main__":
    main()
