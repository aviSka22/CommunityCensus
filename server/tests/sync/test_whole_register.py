"""What the flows on the phones ask of the server at their end: `whole` of tools/fault-injection.

It runs as a program of its own, with the settings of the server, as `tools/phone/job-server ask`
starts it.
"""

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import psycopg
import pytest

from tests.conftest import STARTING_ENVIRONMENT, system_environment
from tests.sync.conftest import SyncWorld

ROOT = Path(__file__).parents[3]
FIRST = "record_id = (SELECT min(record_id::text)::uuid FROM submission)"
FIRST_HOUSEHOLD = "id = (SELECT min(id::text)::uuid FROM household)"


def whole(world: SyncWorld) -> dict[str, Any]:
    done = subprocess.run(
        [sys.executable, ROOT / "tools/fault-injection/compare"],
        input='{"ask": "whole"}\n',
        env={
            **system_environment(),
            "PYTHONPATH": str(ROOT / "server"),
            "ENVIRONMENT": "test",
            "DATABASE_URL_APP": world.database.app,
            "RECEIPT_SIGNING_KEY": STARTING_ENVIRONMENT["RECEIPT_SIGNING_KEY"],
        },
        capture_output=True,
        text=True,
        check=True,
    )
    answer: dict[str, Any] = json.loads(done.stdout)
    return answer


def test_the_whole_register_is_counted_and_right(sync_world: SyncWorld) -> None:
    assert whole(sync_world) == {"stored": 0, "held": 0, "problems": []}
    one, other = sync_world.senders[:2]
    records = one.records(3)
    one.answers(*records)
    one.answers(*records)
    other.answers(*other.records(2))
    nowhere = {"location": {"reason": "no_reading"}, "flags": ["location_missing", "head_under_18"]}
    other.answers(other.record(2, **nowhere), other.record(3, format=2))
    assert whole(sync_world) == {"stored": 7, "held": 1, "problems": []}


@pytest.mark.parametrize(
    ("forged", "said"),
    [
        (f"DELETE FROM receipt_log WHERE {FIRST}", ["stands 0 times in receipts"]),
        (
            (
                f"UPDATE receipt_log SET signature = (SELECT max(signature) FROM receipt_log l"
                f" WHERE l.signature <> receipt_log.signature) WHERE {FIRST}"
            ),
            ["has a receipt that this server did not sign"],
        ),
        (
            f"UPDATE receipt_log SET ledger_no = ledger_no + 1000 WHERE {FIRST}",
            ["has a receipt that this server did not sign"],
        ),
        (
            (
                "UPDATE submission SET payload = payload || ' '::bytea,"
                f" payload_hash = encode(sha256(payload || ' '::bytea), 'hex') WHERE {FIRST}"
            ),
            ["has a receipt for other bytes", "does not hold its submission"],
        ),
        (
            "UPDATE ledger_entry SET entry_hash = previous_hash WHERE ledger_no = 1",
            ["the ledger is broken at number 1"],
        ),
        *(
            (
                f"UPDATE household SET {change} WHERE {FIRST_HOUSEHOLD}",
                [f"has another {name} in the register than in its bytes"],
            )
            for name, change in (
                ("member_id", "collected_by = device_id"),
                ("consent_at", "consent_at = consent_at + interval '1 second'"),
                ("consent_notice_version", "consent_notice_version = 2"),
                ("consent_contact", "consent_contact = NOT consent_contact"),
                ("respondent", "respondent_person_id = id"),
                ("lat_ud", "location = ST_Translate(location, 0, -0.000001)"),
                ("lon_ud", "location = ST_Translate(location, 0.000001, 0)"),
                ("location_accuracy", "location_accuracy = location_accuracy + 1"),
                ("location_at", "location_at = location_at - interval '1 second'"),
                ("location_reason", "location_reason = 'no_reading'"),
                ("flags", "flags = '{location_missing}'"),
            )
        ),
    ],
)
def test_it_says_what_was_changed(sync_world: SyncWorld, forged: str, said: list[str]) -> None:
    sender = sync_world.senders[0]
    sender.answers(*sender.records(3))
    with psycopg.connect(sync_world.database.admin) as admin:
        admin.execute("SET session_replication_role = replica")
        assert admin.execute(forged.encode()).rowcount == 1
    answer = whole(sync_world)
    assert answer["stored"] == 3
    assert len(answer["problems"]) == len(said)
    for problem, end in zip(answer["problems"], said, strict=True):
        assert problem.endswith(end)
