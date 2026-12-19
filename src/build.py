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
SLUG = re.compile(r"^[a-z0-9-]+$")


class ContentError(Exception):
    """src/content.py is invalid."""


def _check_links(name, links, page_ids):
    for link in links:
        if "label" not in link or ("page" in link) == ("href" in link):
            raise ContentError(f"{name}: each link needs a label and either a page or an href: {link}")
        if "page" in link and link["page"] not in page_ids:
            raise ContentError(f"{name}: unknown page {link['page']!r}")


def validate(content: dict) -> list[str]:
    """Raise ContentError on invalid content; return a list of warnings."""
    page_ids = set()
    for page in content["pages"]:
        if page["id"] in page_ids:
            raise ContentError(f"duplicate page id {page['id']!r}")
        page_ids.add(page["id"])
        if page["slug"] != "" and not all(SLUG.match(part) for part in page["slug"].split("/")):
            raise ContentError(f"invalid page slug {page['slug']!r}")
    for program in content["programs"]:
        if not SLUG.match(program.get("slug", "")):
            raise ContentError(f"invalid program slug {program.get('slug')!r}")
    _check_links("nav", content["nav"], page_ids)
    _check_links("footer_links", content["footer_links"], page_ids)
    return []


def _write(out_dir: Path, path: str, html: str) -> None:
    target = out_dir / path / "index.html"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding="utf-8")


def build(out_dir: Path, content: dict) -> list[str]:
    """Write the site to out_dir and return warnings. Raises ContentError on invalid content."""
    warnings = validate(content)
    out_dir = Path(out_dir)
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.mkdir(parents=True)

    pages = {p["id"]: p for p in content["pages"]}
    env = Environment(loader=FileSystemLoader(str(TEMPLATES_DIR)), autoescape=True,
                      undefined=StrictUndefined)

    @pass_context
    def url(ctx, page_id, anchor=""):
        target = page_path(pages[page_id]) + (f"#{anchor}" if anchor else "")
        return rel(ctx["path"], target)

    env.globals["url"] = url

    for page in content["pages"]:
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
