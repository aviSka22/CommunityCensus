"""``tools/ops/standin-marker``: a marker without a copy, for test servers and nowhere else."""

import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import pytest
from sqlalchemy import Engine, text
from tools.synthetic.submissions import append_submissions

from app.core.db import transaction
from app.core.ops.runs import Run, RunFailedError, database_time, write_row
from app.modules.sync import standin_marker
from app.modules.sync.pause import begin_pause
from tests.conftest import STARTING_ENVIRONMENT, system_environment
from tests.databases import CensusDatabase
from tests.sync.offsite import markers

ROOT = Path(__file__).resolve().parents[3]

type Tool = Callable[..., tuple[int, str]]


@pytest.fixture
def tool(
    database: CensusDatabase,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> Tool:
    """The command with a number, on a server whose ledger has ten entries."""
    append_submissions(engine, seed=5, count=10)
    given = {
        "ENVIRONMENT": "test",
        "DATABASE_URL_APP": database.app,
        "RECEIPT_SIGNING_KEY": STARTING_ENVIRONMENT["RECEIPT_SIGNING_KEY"],
        "SECURED_STANDIN_ENABLED": "true",
        "OPERATOR_ID": "synthetic.operator",
    }

    def run(up_to: int, **changes: str) -> tuple[int, str]:
        for name, value in (given | changes).items():
            monkeypatch.setenv(name, value)
        monkeypatch.setattr(sys, "argv", ["standin-marker", "--up-to", str(up_to)])
        code = standin_marker.main()
        said = capsys.readouterr()
        return code, said.out + said.err

    return run


def test_it_publishes_a_marker_that_names_no_copy(tool: Tool, engine: Engine) -> None:
    assert tool(6) == (0, "Phones may let go of every household up to 6.\n")
    assert tool(6)[0] == 0
    assert tool(10)[0] == 0
    assert markers(engine) == [(1, 6, "standin"), (1, 10, "standin")]
    with engine.connect() as connection:
        assert connection.execute(
            text(
                "SELECT (SELECT count(backup_run_id) FROM secured_marker),"
                " (SELECT count(*) FROM audit_event WHERE action = 'ops.used'"
                "  AND actor_type = 'technical' AND detail ->> 'command' = 'standin_marker')"
            )
        ).one() == (0, 3)


def test_the_rules_of_a_real_marker_hold(tool: Tool, engine: Engine) -> None:
    assert tool(0) == tool(11) == (2, "The ledger ends at 10.\n")
    assert tool(8)[0] == 0
    assert tool(7) == (2, "There is a marker up to 8 already.\n")
    with transaction(engine) as db:
        assert begin_pause(db, epoch=1, by="synthetic")
    assert tool(9) == (2, "The markers are paused: the server lost entries.\n")
    assert markers(engine) == [(1, 8, "standin")]


def test_a_failed_restore_check_stops_it(tool: Tool, engine: Engine) -> None:
    """No phone would be told of the marker, so the command does not say that they may let go."""
    check = Run("restore_verify", "test", database_time(engine))
    check.failed_at = RunFailedError("decrypt", "age_failed")
    write_row(engine, check)
    assert tool(5) == (2, "A restore check failed, so no phone is told a marker.\n")
    assert markers(engine) == []


@pytest.mark.parametrize(
    ("changes", "said"),
    [
        ({"ENVIRONMENT": "live"}, "SECURED_STANDIN_ENABLED is not for live"),
        ({"SECURED_STANDIN_ENABLED": ""}, "SECURED_STANDIN_ENABLED is missing"),
        ({"SECURED_STANDIN_ENABLED": "false"}, "SECURED_STANDIN_ENABLED is not true"),
        ({"OPERATOR_ID": ""}, "OPERATOR_ID is missing"),
    ],
)
def test_it_refuses_elsewhere(
    tool: Tool, engine: Engine, changes: dict[str, str], said: str
) -> None:
    code, told = tool(5, **changes)
    assert (code, said in told) == (2, True)
    assert markers(engine) == []


def test_the_script_runs_the_command() -> None:
    done = subprocess.run(
        [ROOT / "tools/ops/standin-marker", "--up-to", "5"],
        env={**system_environment(), "ENVIRONMENT": "live", "SECURED_STANDIN_ENABLED": "true"},
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )
    assert (done.returncode, done.stdout) == (2, "")
    assert "SECURED_STANDIN_ENABLED is not for live" in done.stderr
