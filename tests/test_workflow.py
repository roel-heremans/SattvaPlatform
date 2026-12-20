"""The publishing workflow: tests gate deployment, and only main deploys."""
import re
from pathlib import Path

import pytest
import yaml

WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "deploy.yml"
RUN_JS = WORKFLOW.parents[2] / "tests" / "e2e" / "run.js"


@pytest.fixture(scope="module")
def workflow():
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))


def triggers(workflow):
    return workflow.get("on", workflow.get(True))  # YAML reads a bare `on` as True


def commands(job):
    return [step["run"] for step in job["steps"] if "run" in step]


def uses(job):
    return [step["uses"] for step in job["steps"] if "uses" in step]


def test_runs_on_pushes_to_main_and_on_pull_requests(workflow):
    on = triggers(workflow)
    assert on["push"]["branches"] == ["main"]
    assert "pull_request" in on


def test_test_job_runs_every_suite(workflow):
    run = "\n".join(commands(workflow["jobs"]["test"]))
    for command in ("pytest", "npm ci", "npm test", "npm run test:rules", "npm run test:e2e"):
        assert command in run
    assert any(u.startswith("actions/setup-java@") for u in uses(workflow["jobs"]["test"]))
    java = next(s for s in workflow["jobs"]["test"]["steps"] if s.get("uses", "").startswith("actions/setup-java@"))
    assert str(java["with"]["java-version"]) == "21"


def test_browser_tests_also_run_without_newer_functions(workflow):
    steps = [s for s in workflow["jobs"]["test"]["steps"] if s.get("run") == "npm run test:e2e"]
    assert [s["env"] for s in steps] == [{"E2E_GOOGLE": "skip"}, {"E2E_GOOGLE": "skip", "OLD": "1"}]


def test_browser_tests_stop_themselves_before_github_does(workflow):
    own = int(re.search(r"WHOLE_RUN = (\d+) \* 60 \* 1000", RUN_JS.read_text(encoding="utf-8")).group(1))
    steps = [s for s in workflow["jobs"]["test"]["steps"] if "test:e2e" in s.get("run", "")]
    assert len(steps) == 3
    assert all(s["timeout-minutes"] > own for s in steps)


def test_deploy_needs_the_tests_and_only_runs_from_main(workflow):
    deploy = workflow["jobs"]["deploy"]
    assert deploy["needs"] == "test" or deploy["needs"] == ["test"]
    assert deploy["if"] == "github.event_name == 'push' && github.ref == 'refs/heads/main'"


def test_pull_requests_cannot_publish(workflow):
    # Only the deploy job gets write access to Pages, and the default is read-only.
    assert workflow["permissions"] == {"contents": "read"}
    assert "pages" not in workflow["jobs"]["test"].get("permissions", {})
    assert workflow["jobs"]["deploy"]["permissions"] == {"contents": "read", "pages": "write", "id-token": "write"}


def test_the_site_is_built_for_publication(workflow):
    deploy = workflow["jobs"]["deploy"]
    assert any("build-output.sh" in c for c in commands(deploy))
    assert any(u.startswith("actions/upload-pages-artifact@") for u in uses(deploy))
    assert any(u.startswith("actions/deploy-pages@") for u in uses(deploy))


def test_actions_use_a_major_version_tag(workflow):
    for job in workflow["jobs"].values():
        for action in uses(job):
            assert "@v" in action, action


def test_nothing_is_sent_anywhere_but_github_pages(workflow):
    text = WORKFLOW.read_text(encoding="utf-8").lower()
    for word in ("strato", "secrets.", "firebase deploy", "ftp"):
        assert word not in text


def test_only_the_tests_that_need_google_may_fail_without_stopping(workflow):
    assert all("continue-on-error" not in job for job in workflow["jobs"].values())
    free = [s for job in workflow["jobs"].values() for s in job["steps"] if "continue-on-error" in s]
    assert [(s["run"], s["env"]) for s in free] == [
        ("npm run test:e2e && OLD=1 npm run test:e2e", {"E2E_GOOGLE": "only"}),
    ]


def test_downloads_are_kept_until_their_versions_change(workflow):
    cache = next(s for s in workflow["jobs"]["test"]["steps"] if s.get("uses", "").startswith("actions/cache@"))
    assert cache["with"]["path"].split() == [".tools/e2e-files", ".tools/emulators"]
    for source in ("package-lock.json", "tests/e2e/helpers/pinned-files.js"):
        assert source in cache["with"]["key"]
        assert (WORKFLOW.parents[2] / source).is_file()


def test_pull_request_target_is_not_used(workflow):
    assert "pull_request_target" not in triggers(workflow)
