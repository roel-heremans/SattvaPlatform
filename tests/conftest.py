import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from build import build  # noqa: E402
from content import CONTENT  # noqa: E402


# The owner may change lengths, texts, settings, sessions and the order of programs at any time, so tests
# take what they expect from CONTENT, or set it themselves. A published slug stays the same.
EPILEPSY = next(p for p in CONTENT["programs"] if p["slug"] == "yoga-pranayama-epilepsy")

# For a test site with programs of its own: no links to the real programs in the menu, the footer and Breathe.
_breathe_text = CONTENT["breathe"]["text"]
NO_PROGRAM_LINKS = {
    "nav": [], "footer_links": [],
    "breathe": {**CONTENT["breathe"], "text": {
        **_breathe_text, "invitations": [link for link in _breathe_text["invitations"] if "href" in link]}},
}


@pytest.fixture(scope="session")
def built(tmp_path_factory):
    """The site built from CONTENT as committed, once per test run."""
    out = tmp_path_factory.mktemp("site") / "out"
    build(out, CONTENT)
    return out
