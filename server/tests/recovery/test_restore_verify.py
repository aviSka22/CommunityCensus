"""The restore check passes on a true copy, and names the step at which any other one fails."""

import json
import uuid
from collections.abc import Callable, Iterator
from pathlib import Path

import psycopg
import pytest
from sqlalchemy import Engine

from app.core.config import Settings
from app.core.ops.backup import NightlyCopy
from app.core.ops.offsite import OffsiteStore
from app.core.ops.restore import RestoreVerify
from app.core.ops.runs import Run, run_program
from app.core.settings import ConfigTable
from migrations.bootstrap import bootstrap
from tests.databases import ADMIN_ADDRESS, CensusDatabase, alone_with_the_roles, new_database
from tests.recovery.helpers import key_in, restored, rows, seed_register

type Check = Callable[..., Run]


@pytest.fixture
def target() -> Iterator[CensusDatabase]:
    with new_database() as database:
        yield database


@pytest.fixture
def check(
    copy_settings: Settings, engine: Engine, store: OffsiteStore, target: CensusDatabase,
    tmp_path: Path,
) -> Check:  # fmt: skip
    """The whole check, against ``target`` and with the true key unless another one is given."""

    def run(manifest_key: str, private_key: Path | None = None) -> Run:
        with alone_with_the_roles():
            return RestoreVerify(copy_settings, engine, store).check(
                manifest_key, private_key or key_in(tmp_path), target.admin
            )

    return run


@pytest.fixture
def copied(engine: Engine, copy_settings: Settings) -> str:
    """The manifest key of a copy of a seeded register."""
    seed_register(engine)
    return copy_now(copy_settings, engine)


def copy_now(settings: Settings, engine: Engine) -> str:
    run = NightlyCopy(settings, engine, ConfigTable(engine)).make()
    assert run.verified, run.detail
    return str(run.manifest_key)


def exists(database: CensusDatabase) -> bool:
    with psycopg.connect(ADMIN_ADDRESS) as admin:
        found = admin.execute("SELECT 1 FROM pg_database WHERE datname = %s", [database.name])
        return found.fetchone() is not None


def failed_with(engine: Engine, step: str, code: str) -> bool:
    last = rows(engine)[-1]
    return (last.kind, last.result, last.detail) == (
        "restore_verify", "failed", {"step": step, "code": code},
    )  # fmt: skip


def rewritten(store: OffsiteStore, key: str, **changes: object) -> str:
    """Another manifest beside the true one."""
    other = key.replace("manifest.json", f"{uuid.uuid4()}.json")
    store.put(other, json.dumps({**json.loads(store.get(key)), **changes}).encode())
    return other


def test_a_true_copy_is_verified_and_the_target_is_gone(
    copied: str, check: Check, target: CensusDatabase, engine: Engine, scratch: Path
) -> None:
    assert check(copied).verified
    _, row = rows(engine)
    assert (row.kind, row.result, row.manifest_key) == ("restore_verify", "verified", copied)
    assert row.detail == {"ledger_epoch": 1, "highest_ledger_no": 20}
    assert not exists(target)
    assert sorted(file.name for file in scratch.iterdir()) == [
        "nightly_copy.lock", "restore_verify.lock",
    ]  # fmt: skip


_CATALOGUE = {
    "relations": """
        SELECT oid::regclass::text, relkind, relowner::regrole::text,
               ARRAY(SELECT acl::text FROM unnest(relacl) acl ORDER BY 1)
        FROM pg_class WHERE relnamespace = 'public'::regnamespace ORDER BY 1
    """,
    "functions": """
        SELECT oid::regprocedure::text, proowner::regrole::text, prosecdef, proconfig,
               ARRAY(SELECT acl::text FROM unnest(proacl) acl ORDER BY 1), md5(prosrc)
        FROM pg_proc WHERE proowner::regrole::text ~ '^census_' ORDER BY 1
    """,
    "triggers": """
        SELECT tgrelid::regclass::text, tgname, tgenabled, pg_get_triggerdef(oid)
        FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2
    """,
    "constraints": """
        SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid)
        FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2
    """,
    "schema": """
        SELECT nspowner::regrole::text, ARRAY(SELECT a::text FROM unnest(nspacl) a ORDER BY 1)
        FROM pg_namespace WHERE nspname = 'public'
    """,
    "defaults": """
        SELECT defaclrole::regrole::text, defaclobjtype,
               ARRAY(SELECT acl::text FROM unnest(defaclacl) acl ORDER BY 1)
        FROM pg_default_acl ORDER BY 1, 2, 3
    """,
    "database": """
        SELECT ARRAY(SELECT acl::text FROM unnest(datacl) acl ORDER BY 1)
        FROM pg_database WHERE datname = current_database()
    """,
}


def test_rights_owners_and_triggers_come_back_as_they_were(
    copied: str, store: OffsiteStore, database: CensusDatabase, target: CensusDatabase,
    tmp_path: Path,
) -> None:  # fmt: skip
    restored(store, json.loads(store.get(copied)), tmp_path, target)
    with psycopg.connect(database.admin) as source, psycopg.connect(target.admin) as copy:
        for name, query in _CATALOGUE.items():
            before = source.execute(query).fetchall()
            assert before, name
            assert copy.execute(query).fetchall() == before, name
    with psycopg.connect(target.app) as as_app, pytest.raises(
        psycopg.errors.InsufficientPrivilege
    ):  # fmt: skip
        as_app.execute("DELETE FROM submission")


def test_a_wrong_key_fails_at_the_decryption(
    copied: str, check: Check, engine: Engine, tmp_path: Path, programs: Path
) -> None:
    other = tmp_path / "other.key"
    keygen = (programs / "age").read_text().replace("--entrypoint age ", "--entrypoint age-keygen ")
    (programs / "age-keygen").write_text(keygen)
    (programs / "age-keygen").chmod(0o755)
    run_program("age-keygen", "-pq=false", "-o", str(other))
    check(copied, other)
    assert failed_with(engine, "decrypt", "age_failed")


def test_a_changed_manifest_fails_at_the_comparison(
    copied: str, check: Check, engine: Engine, store: OffsiteStore, target: CensusDatabase
) -> None:
    counts = json.loads(store.get(copied))["row_counts"]
    check(rewritten(store, copied, row_counts={**counts, "submission": 21}))
    assert failed_with(engine, "counts", "differs_from_manifest")
    assert not exists(target)


def test_a_changed_head_fails_at_the_comparison(
    copied: str, check: Check, engine: Engine, store: OffsiteStore
) -> None:
    check(rewritten(store, copied, highest_entry_hash="0" * 64))
    assert failed_with(engine, "ledger_head", "differs_from_manifest")


def test_another_environment_is_refused_before_anything_is_fetched(
    copied: str, check: Check, engine: Engine, store: OffsiteStore, target: CensusDatabase,
    monkeypatch: pytest.MonkeyPatch,
) -> None:  # fmt: skip
    asked: list[str] = []
    monkeypatch.setattr(store, "download", lambda key, _file: asked.append(key))
    check(rewritten(store, copied, environment="live"))
    assert failed_with(engine, "manifest", "other_environment")
    monkeypatch.setattr(store, "get", asked.append)
    check(copied.replace("nightly/test/", "nightly/live/"))
    assert failed_with(engine, "target", "other_environment")
    assert asked == []
    assert exists(target)


@pytest.mark.parametrize(
    "holds",
    [
        "CREATE TABLE synthetic (id integer)",
        "CREATE SEQUENCE synthetic",
        "CREATE SCHEMA other CREATE TABLE synthetic (id integer)",
    ],
)
def test_a_database_with_something_in_it_is_refused_and_left_alone(
    holds: str, copied: str, check: Check, engine: Engine, store: OffsiteStore,
    target: CensusDatabase, monkeypatch: pytest.MonkeyPatch,
) -> None:  # fmt: skip
    with psycopg.connect(target.admin) as admin:
        admin.execute(holds)
    asked: list[str] = []
    monkeypatch.setattr(store, "get", asked.append)
    check(copied)
    assert failed_with(engine, "target", "target_not_empty")
    assert asked == []
    assert exists(target)


def test_a_prepared_but_empty_database_is_welcome(
    copied: str, check: Check, target: CensusDatabase
) -> None:
    with alone_with_the_roles():
        bootstrap(target.admin)
    assert check(copied).verified


@pytest.mark.parametrize(
    ("spoil", "step", "code"),
    [
        (
            "UPDATE ledger_entry SET content_hash = repeat('0', 64) WHERE ledger_no = 7",
            "chain", "chain_broken",
        ),
        (
            # The table's own check compares the two columns, so only the ledger can tell.
            """
            UPDATE submission SET payload = '{}', payload_hash = encode(sha256('{}'), 'hex')
            WHERE ledger_no = 7
            """,
            "submissions", "submission_differs",
        ),
    ],
)  # fmt: skip
def test_a_register_that_was_spoilt_before_the_copy_is_found(
    spoil: str, step: str, code: str,
    engine: Engine, copy_settings: Settings, check: Check, database: CensusDatabase,
) -> None:  # fmt: skip
    seed_register(engine)
    with psycopg.connect(database.admin) as admin:
        admin.execute("SET session_replication_role = replica")
        admin.execute(spoil)
    check(copy_now(copy_settings, engine))
    assert failed_with(engine, step, code)


def test_a_manifest_of_a_later_format_is_not_guessed_at(
    copied: str, check: Check, engine: Engine, store: OffsiteStore
) -> None:
    check(rewritten(store, copied, format_version=99))
    assert failed_with(engine, "manifest", "unknown_format")


def test_a_damaged_object_is_found_before_it_is_opened(
    copied: str, check: Check, engine: Engine, store: OffsiteStore
) -> None:
    check(rewritten(store, copied, dump_sha256="0" * 64))
    assert failed_with(engine, "fetch", "checksum_differs")
