import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from build import build  # noqa: E402
from content import CONTENT  # noqa: E402


@pytest.fixture(scope="session")
def built(tmp_path_factory):
    """The site built from CONTENT as committed, once per test run."""
    out = tmp_path_factory.mktemp("site") / "out"
    build(out, CONTENT)
    return out
