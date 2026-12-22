"""A folder of tests that nothing runs would look like a pass."""

import tomllib
from pathlib import Path

ROOT = Path(__file__).parents[3]


def test_every_folder_of_tests_is_run_by_default_or_by_the_stack_job() -> None:
    settings = tomllib.loads((ROOT / "server/pyproject.toml").read_text())
    by_default = set(settings["tool"]["pytest"]["ini_options"]["testpaths"])
    stack_job = (ROOT / "tools/checks/stack-tests").read_text().replace(")", " ").split()
    folders = {
        path.parent.relative_to(ROOT / "server").as_posix()
        for path in (ROOT / "server/tests").rglob("test_*.py")
    }
    assert "tests/recovery" in folders
    assert {folder for folder in folders - by_default if folder not in stack_job} == set()
    workflow = (ROOT / ".github/workflows/ci.yml").read_text()
    assert "- run: tools/checks/stack-tests\n" in workflow
