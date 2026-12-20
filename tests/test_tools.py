"""tools/with-emulators.sh checks Java before it starts anything."""
import os
import shutil
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parent.parent / "tools" / "with-emulators.sh"


def run(tmp_path, java_says):
    """Runs a copy of the script with a fake java and a fake Firebase CLI. `java_says` None: no java."""
    (tmp_path / "tools").mkdir()
    shutil.copy(SCRIPT, tmp_path / "tools")
    programs = tmp_path / "programs"
    cli = tmp_path / "node_modules" / ".bin"
    for folder in (programs, cli):
        folder.mkdir(parents=True)
    fake(cli / "firebase", "echo started")
    for name in ("bash", "dirname", "sed", "cat"):
        (programs / name).symlink_to(shutil.which(name))
    if java_says is not None:
        (tmp_path / "version").write_text(java_says)
        fake(programs / "java", f"cat '{tmp_path / 'version'}' >&2")
    return subprocess.run([tmp_path / "tools" / "with-emulators.sh", "firestore", "true"],
                          env={**os.environ, "PATH": str(programs)}, capture_output=True, text=True)


def fake(path, line):
    path.write_text(f"#!{shutil.which('bash')}\n{line}\n")
    path.chmod(0o755)


@pytest.mark.parametrize("version", [
    'openjdk version "21.0.13" 2026-10-20',
    'openjdk version "25" 2025-09-16',
    'Picked up JAVA_TOOL_OPTIONS: -Xmx1g\nopenjdk version "21.0.13" 2026-10-20',
])
def test_java_21_and_later_are_accepted(tmp_path, version):
    result = run(tmp_path, version)
    assert (result.returncode, result.stdout) == (0, "started\n"), result.stderr


@pytest.mark.parametrize("version", ['java version "1.8.0_402"', 'openjdk version "17.0.9" 2023-10-17', "no idea", ""])
def test_older_or_unknown_java_is_refused_with_what_to_do(tmp_path, version):
    result = run(tmp_path, version)
    assert result.returncode == 1
    assert "started" not in result.stdout
    assert "Java 21 or later is needed" in result.stderr and "tools/setup-java.sh" in result.stderr
    assert version in result.stderr


def test_missing_java_is_refused_with_what_to_do(tmp_path):
    result = run(tmp_path, None)
    assert result.returncode == 1
    assert "Java 21 or later is needed" in result.stderr and "tools/setup-java.sh" in result.stderr
