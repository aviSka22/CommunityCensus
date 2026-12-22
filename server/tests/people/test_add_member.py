"""The script that enters a member."""

import subprocess
import unicodedata
import uuid
from pathlib import Path

import pytest
from sqlalchemy import Engine, text

from app.core.actor import Actor, acting_as
from app.core.db import transaction
from app.modules.people.add_member import RefusedMemberError, add_member
from tests.conftest import system_environment
from tests.databases import CensusDatabase

ROOT = Path(__file__).resolve().parents[3]
MOBILE, NAME = "0912345678", "ಸಿಂಥೆಟಿಕಾ ಉದಾಹರಣೆ"
OPERATOR = Actor("technical", label="synthetic.operator")


def members(engine: Engine) -> list[tuple[object, ...]]:
    with transaction(engine) as db:
        query = text("SELECT mobile, name, language, state, frozen, former_ids FROM member")
        return [tuple(row) for row in db.execute(query)]


def run(database: CensusDatabase, *given: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [ROOT / "tools/people/add-member", *given],
        env={
            **system_environment(),
            "DATABASE_URL_APP": database.app,
            "OPERATOR_ID": "synthetic.operator",
        },
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )


def test_the_script_enters_a_member(database: CensusDatabase, engine: Engine) -> None:
    given = (
        "--mobile",
        MOBILE,
        "--name",
        f"  {unicodedata.normalize('NFD', NAME)} ",
        "--language",
        "kn",
    )
    done = run(database, *given)
    assert done.returncode == 0, done.stderr
    member_id = uuid.UUID(done.stdout.strip())
    assert members(engine) == [(MOBILE, NAME, "kn", "active", False, [])]
    with transaction(engine) as db:
        written = db.execute(
            text("SELECT actor_type, actor_label, action, subject_type, subject_id, detail"
                 " FROM audit_event")
        ).all()  # fmt: skip
    assert [tuple(row) for row in written] == [
        ("technical", "synthetic.operator", "member.created", "member", member_id, None)
    ]
    again = run(database, *given)
    assert (again.returncode, again.stdout) == (2, "")
    assert MOBILE not in again.stderr
    assert "exists already" in again.stderr
    assert len(members(engine)) == 1


@pytest.mark.parametrize(
    ("mobile", "name"),
    [
        ("912345678", NAME),
        ("09123456789", NAME),
        ("+910912345", NAME),
        ("೦೯೧೨೩೪೫೬೭೮", NAME),
        ("091234567\n", NAME),
        (MOBILE, "  "),
        (MOBILE, "x" * 101),
        (MOBILE, "a\x00b"),
        (MOBILE, "a\u202eb"),
    ],
)
def test_what_is_refused(engine: Engine, mobile: str, name: str) -> None:
    with acting_as(OPERATOR), pytest.raises(RefusedMemberError) as refused:
        add_member(engine, mobile, name, "kn")
    assert mobile not in str(refused.value)
    assert members(engine) == []


def test_the_script_needs_a_person(database: CensusDatabase) -> None:
    done = subprocess.run(
        [ROOT / "tools/people/add-member", "--mobile", MOBILE, "--name", NAME, "--language", "kn"],
        env={**system_environment(), "DATABASE_URL_APP": database.app},
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )
    assert done.returncode == 2
    assert "OPERATOR_ID is missing" in done.stderr
