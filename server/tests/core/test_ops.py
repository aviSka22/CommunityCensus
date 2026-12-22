"""The commands of the technical team."""

import json
import os
import sys

import pytest
from sqlalchemy import Engine, text
from tools.synthetic.submissions import append_submissions

from app.core.ops.cli import main
from app.core.ops.status import read_status
from migrations.upgrade import known_revisions
from tests.conftest import STARTING_ENVIRONMENT
from tests.databases import CensusDatabase

OPERATOR = "synthetic.operator"


def run(monkeypatch: pytest.MonkeyPatch, *words: str, **settings: str) -> int:
    for name in list(os.environ):
        monkeypatch.delenv(name)
    for name, value in {**STARTING_ENVIRONMENT, "OPERATOR_ID": OPERATOR, **settings}.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(sys, "argv", ["entry ops", *words])
    return main()


def test_status_tells_numbers_and_names_the_operator(
    database: CensusDatabase,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    append_submissions(engine, seed=1, count=3)
    assert run(monkeypatch, "status", DATABASE_URL_APP=database.app) == 0
    told = json.loads(capsys.readouterr().out)
    assert told["schema_revision"] == known_revisions()[-1]
    assert (told["ledger_epoch"], told["ledger_head"]) == (1, 3)
    assert told["last_checkpoint_at"] is None
    assert told["connections_needed"] == 25
    assert told["connections_fit"] is True
    with engine.connect() as connection:
        used = connection.execute(
            text("SELECT actor_type, actor_label, action, detail FROM audit_event")
        ).one()
        payload = connection.execute(text("SELECT payload FROM submission LIMIT 1")).scalar_one()
    assert tuple(used) == ("technical", OPERATOR, "ops.used", {"command": "status"})
    # Every value it told is a number, a time, a code or a yes: nothing of a stored row.
    assert all(isinstance(value, int | str | None) for value in told.values())
    assert not any(str(value) in payload.decode() for value in told.values() if len(str(value)) > 4)


def test_status_gives_the_last_run_of_each_kind(engine: Engine) -> None:
    append_submissions(engine, seed=1, count=1)
    with engine.begin() as connection:
        for minutes, kind, result in (
            (2, "nightly_copy", "verified"),
            (1, "nightly_copy", "failed"),
            (3, "restore_verify", "verified"),
        ):
            connection.execute(
                text("""
                    INSERT INTO backup_run (id, kind, environment, started_at, finished_at, result,
                                            checksum, manifest_key)
                    VALUES (gen_random_uuid(), :kind, 'test', now(),
                            now() - make_interval(mins => :minutes), :result, repeat('0', 64), 'm')
                """),
                {"kind": kind, "result": result, "minutes": minutes},
            )
    told = read_status(engine, pools=20)
    assert told["nightly_copy_result"] == "failed"
    assert told["restore_verify_result"] == "verified"
    assert told["nightly_copy_at"] > told["restore_verify_at"]


def test_status_says_when_the_pools_do_not_fit(engine: Engine) -> None:
    limit = read_status(engine, pools=0)["connection_limit"]
    assert read_status(engine, pools=limit - 5)["connections_fit"] is True
    assert read_status(engine, pools=limit - 4)["connections_fit"] is False


def test_a_command_without_an_operator_is_refused(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(monkeypatch, "status", OPERATOR_ID="") == 2
    assert "OPERATOR_ID is missing" in capsys.readouterr().err


def test_the_settings_check_names_what_is_missing_and_touches_nothing(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(monkeypatch, "settings", "check", OPERATOR_ID="") == 0
    assert run(monkeypatch, "settings", "check", IDENTIFIER_HASH_KEY="") == 2
    assert "IDENTIFIER_HASH_KEY is missing" in capsys.readouterr().err


def test_a_database_out_of_reach_is_said_without_its_address(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    hidden = "synthetic-hidden-word"
    address = f"postgresql://census_app:{hidden}@127.0.0.1:1/none"
    assert run(monkeypatch, "status", DATABASE_URL_APP=address) == 1
    said = capsys.readouterr()
    assert "does not answer" in said.err
    assert hidden not in said.err + said.out
    assert "127.0.0.1" not in said.err + said.out
