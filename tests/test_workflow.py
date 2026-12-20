"""The publishing workflow: tests gate deployment, and only main deploys."""
from pathlib import Path

import pytest
import yaml

WORKFLOW = Path(__file__).resolve().parent.parent / ".github" / "workflows" / "deploy.yml"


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
    assert [s.get("env") for s in steps] == [None, {"OLD": "1"}]
    assert all("timeout-minutes" in s for s in steps)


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


def test_no_step_may_fail_silently_and_pull_request_target_is_not_used(workflow):
    assert "pull_request_target" not in triggers(workflow)
    for job in workflow["jobs"].values():
        assert "continue-on-error" not in job
        for step in job["steps"]:
            assert "continue-on-error" not in step
