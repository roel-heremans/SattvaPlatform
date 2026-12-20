"""
Generate output/ from src/content.py and src/templates/.
Run from the project root: python src/build.py   (or ./build-output.sh)
"""
import re
import shutil
import sys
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
SAFETY_FIELDS = ("intro", "points", "short", "emergency_heading", "emergency_intro", "emergency_calls",
                 "firstaid_heading", "firstaid", "emergency_source_note", "our_note")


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
        for key in SAFETY_FIELDS:
            if not safety.get(key):
                raise ContentError(f"program {slug}: safety: missing {key}")
        seen_sessions = set()
        for session_number, session in enumerate(program.get("sessions") or [], 1):
            _require_text(f"{slug}: session {session_number}", session, "slug")
            sslug = session["slug"]
            if not SLUG.match(sslug) or sslug in RESERVED_SESSION_SLUGS:
                raise ContentError(f"{slug}: invalid session slug {sslug!r}")
            if sslug in seen_sessions:
                raise ContentError(f"{slug}: duplicate session slug {sslug!r}")
            seen_sessions.add(sslug)
            for key, label in SESSION_FIELDS:
                if not session.get(key):
                    message = f"{slug}/{sslug}: missing {label}"
                    if program.get("reviewed"):
                        raise ContentError(message)
                    warnings.append(message)
    return warnings


def complete_programs(programs: list[dict]) -> list[dict]:
    """The programs with every detail that may be left out filled in, so that the templates can rely on them."""
    return [{**program, "reviewed": bool(program.get("reviewed")), "sessions": [
        {"slug": session["slug"], "title": session.get("title") or session["slug"],
         "minutes": session.get("minutes"), "day": session.get("day"),
         "needs": session.get("needs") or [], "steps": session.get("steps") or []}
        for session in program.get("sessions") or []]} for program in programs]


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
             "reviewed": program["reviewed"],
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
    _check_links("nav", content["nav"], page_ids)
    _check_links("footer_links", content["footer_links"], page_ids)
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

    env.globals["url"] = url
    env.globals["catalog"] = catalog

    for page in all_pages:
        path = page_path(page)
        html = env.get_template(page["template"]).render(
            content=content, page=page, path=path, root=rel(path, ""))
        _write(out_dir, path, html)

    shutil.copytree(ROOT / "assets", out_dir / "assets")
    return warnings


def main():
    for warning in build(OUT_DIR, CONTENT):
        print(f"warning: {warning}")
    print(f"Done. Output is in {OUT_DIR}")


if __name__ == "__main__":
    main()
