"""The flows of signing in, beside programs that are played."""

import os
import shutil
import subprocess
from pathlib import Path

SCRIPT = Path(__file__).with_name("entry-flows")
PLAYED = """#!/usr/bin/env bash
{ echo run; grep runFlow "${@: -1}"; } >>"$CALLS"
"""
APP = "org.example.communitycensus.preview"


def test_no_flow_meets_the_first_question_to_the_server(tmp_path: Path) -> None:
    tools = tmp_path / "tools/phone"
    tools.mkdir(parents=True)
    (tmp_path / "members").write_text("0900000001\n0900000002\n0900000003\n", "utf-8")
    # It writes down the flows of each run: they stand in a file that is gone afterwards.
    (tools / "maestro").write_text(PLAYED, "utf-8")
    (tools / "job-server").write_text("#!/bin/sh\necho 123456\n", "utf-8")
    for name in ("maestro", "job-server"):
        (tools / name).chmod(0o755)
    shutil.copy(SCRIPT, tools)
    calls = tmp_path / "calls"
    subprocess.run(
        [tools / "entry-flows", APP, tmp_path, tmp_path / "out"],
        env={**os.environ, "CALLS": str(calls)}, check=True,
    )  # fmt: skip
    said = calls.read_text("utf-8").replace(f"- runFlow: {tmp_path}/apps/mobile/e2e/", "")
    first, *others = [run.split() for run in said.split("run\n")[1:]]
    assert first == [
        "parts/server-answers.yaml",
        "entry/first-run.yaml",
        "entry/language-switch.yaml",
        "entry/not-invited.yaml",
        "parts/ask-for-code.yaml",
    ]
    assert len(others) == 3
    assert not any("parts/server-answers.yaml" in run for run in others)
