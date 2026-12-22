"""The phones of a load run: the command that makes them, and what they send."""

import json
import subprocess
import uuid
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from tools.load.phone import SignedInPhone, body_of
from tools.load.steps import BATCH, fault_of

from app.core.tokens import token_hash
from tests.conftest import STARTING_ENVIRONMENT, system_environment
from tests.databases import CensusDatabase, load_form

ROOT = Path(__file__).resolve().parents[3]
FIELDS = {"member_id", "device_id", "device_code", "access_token", "upload_credential"}


def seed(file: Path, **settings: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [ROOT / "tools/load/seed-phones", "--count", "3", file],
        env={
            **system_environment(),
            **STARTING_ENVIRONMENT,
            "OPERATOR_ID": "load-test",
            **settings,
        },
        capture_output=True,
        text=True,
        check=False,
    )


def test_every_phone_has_a_session_and_a_credential_of_its_own(
    database: CensusDatabase, engine: Engine, tmp_path: Path
) -> None:
    file = tmp_path / "phones"
    made = seed(file, DATABASE_URL_APP=database.app)
    assert made.returncode == 0, made.stderr
    assert file.stat().st_mode & 0o777 == 0o600
    phones = [json.loads(line) for line in file.read_text("utf-8").splitlines()]
    assert len(phones) == 3
    assert all(set(phone) == FIELDS for phone in phones)
    assert all(len({phone[field] for phone in phones}) == 3 for field in FIELDS)
    # Nothing of it stands on the screen, where a CI log would keep it.
    assert made.stdout == ""
    assert not any(phone[field] in made.stderr for phone in phones for field in FIELDS)

    with engine.connect() as db:
        known = db.execute(
            text("""
                SELECT s.member_id, s.device_id, s.access_hash, d.upload_credential_hash
                FROM session s JOIN device d ON d.id = s.device_id AND d.member_id = s.member_id
                JOIN member m ON m.id = s.member_id
                WHERE s.ended_at IS NULL AND s.access_expires_at > now() + interval '30 minutes'
                  AND d.binding_state = 'bound' AND m.state = 'active'
            """)
        ).all()
    assert {tuple(row) for row in known} == {
        (
            uuid.UUID(phone["member_id"]),
            uuid.UUID(phone["device_id"]),
            token_hash(phone["access_token"]),
            token_hash(phone["upload_credential"]),
        )
        for phone in phones
    }


def test_what_they_send_is_received(
    database: CensusDatabase, database_client: TestClient, tmp_path: Path
) -> None:
    """All that the load does, but for the speed, so that it is right whenever it runs."""
    load_form(database)
    file = tmp_path / "phones"
    assert seed(file, DATABASE_URL_APP=database.app).returncode == 0
    for number, line in enumerate(file.read_text("utf-8").splitlines()):
        phone = SignedInPhone(line, seed=number)
        for _ in range(2):
            records = phone.next_records(BATCH)
            answer = database_client.post(
                "/v1/sync/batch", content=body_of(records), headers=phone.headers
            )
            assert answer.status_code == 200, answer.text
            assert fault_of(records, answer.json()) is None


def members(engine: Engine) -> int | None:
    with engine.connect() as db:
        return db.execute(text("SELECT count(*) FROM member")).scalar()


def test_it_never_writes_over_a_file(
    database: CensusDatabase, engine: Engine, tmp_path: Path
) -> None:
    file = tmp_path / "phones"
    file.write_text("kept")
    assert seed(file, DATABASE_URL_APP=database.app).returncode == 2
    assert file.read_text() == "kept"
    assert members(engine) == 0


def test_it_refuses_on_live(database: CensusDatabase, engine: Engine, tmp_path: Path) -> None:
    file = tmp_path / "phones"
    refused = seed(file, DATABASE_URL_APP=database.app, ENVIRONMENT="live")
    assert refused.returncode == 2
    assert refused.stderr == "Synthetic members are never entered on live.\n"
    assert not file.exists()
    assert members(engine) == 0
