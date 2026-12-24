"""The copy that a phone job makes of what its phone sent (``tools/phone/restore-copy``)."""

import secrets
import subprocess
from collections.abc import Iterator
from pathlib import Path

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo
from tools.synthetic.submissions import append_submissions

from app.core.db import make_engine
from tests.databases import ADMIN_ADDRESS
from tests.stack.conftest import ROOT, run

SENT = 3


@pytest.fixture
def database() -> Iterator[str]:
    """The name of one as ``tools/phone/job-server`` makes it."""
    name = f"communitycensus_phone_{secrets.token_hex(4)}"
    yield name
    with psycopg.connect(ADMIN_ADDRESS, autocommit=True) as admin:
        admin.execute(
            sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name))
        )


@pytest.fixture
def job_server(database: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """What the server of a job leaves when it has stopped, with the households of its phone."""
    settings = subprocess.run(
        ["tools/dev/db-prepare", "--fresh", database],
        check=True, cwd=ROOT, stdout=subprocess.PIPE, text=True,
    ).stdout  # fmt: skip
    (tmp_path / "settings").write_text(settings)
    address = dict(line.split("=", 1) for line in settings.splitlines())["DATABASE_URL_APP"]
    engine = make_engine(address, pool_size=1)
    append_submissions(engine, seed=secrets.randbelow(2**31), count=SENT)
    engine.dispose()
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(tmp_path / "summary"))
    return tmp_path


def restore_copy(job_server: Path, sent: int = SENT, *, fails: bool = False) -> tuple[str, str]:
    """What it said, and its one line in the job's summary."""
    said = run("tools/phone/restore-copy", str(job_server), str(sent), "--here", fails=fails)
    networks = run("docker", "inspect", "--format", "{{.NetworkSettings.Networks}}",
                   "communitycensus-db")  # fmt: skip
    assert "census-stack" not in networks
    (line,) = (job_server / "summary").read_text().splitlines()
    return said, line.removeprefix("- the nightly copy of what the phone sent, restored: ")


def test_what_the_phone_sent_is_in_the_copy_and_comes_back(job_server: Path) -> None:
    _, line = restore_copy(job_server)
    assert line == "3 submissions, last ledger number 3, verified"


@pytest.mark.parametrize(
    "spoil",
    [
        """
        UPDATE submission SET payload = '{}', payload_hash = encode(sha256('{}'), 'hex')
        WHERE ledger_no = 2
        """,
        "DELETE FROM submission WHERE ledger_no = 2",
    ],
    ids=["changed", "missing"],
)
def test_a_submission_that_is_changed_or_missing_in_the_copy_fails(
    spoil: str, job_server: Path, database: str
) -> None:
    with psycopg.connect(make_conninfo(ADMIN_ADDRESS, dbname=database)) as admin:
        admin.execute("SET session_replication_role = replica")
        admin.execute(spoil)
    said, line = restore_copy(job_server, fails=True)
    assert '"code": "submission_differs"' in said
    assert line == "FAILED at the restore"


def test_a_household_that_never_came_fails(job_server: Path) -> None:
    said, line = restore_copy(job_server, SENT + 1, fails=True)
    assert "sent: 4" in said
    assert line == "FAILED at the comparison"
