"""The package as it is deployed. Each test leaves the stack as it found it."""

import json
import os
import secrets
import ssl
import subprocess
import uuid
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import psycopg
import pytest
from psycopg import sql
from sqlalchemy import Engine
from tools.synthetic.generator import as_line, make_household
from tools.synthetic.submissions import append_submissions

from app.core import audit
from app.core.actor import SYSTEM, Actor, acting_as
from app.core.config import load_settings
from app.core.db import transaction
from app.core.ops.offsite import OffsiteStore
from app.modules.people.add_member import add_member
from tests.stack.conftest import ROOT, in_stack, run
from tests.stack_settings import FOLDER, container, from_host, image_in_service

type Json = dict[str, Any]

NAME = "api.example.org"
SMOKE = (
    "ops/smoke/run", NAME, "--connect", "127.0.0.1:55444",
    "--authority", str(FOLDER / "authority.pem"),
)  # fmt: skip


def last_deployment() -> dict[str, str]:
    line = (FOLDER / "deployments.log").read_text().splitlines()[-1]
    return dict(word.split("=", 1) for word in line.split()[1:])


def id_of(service: str) -> str:
    return in_stack("docker", "compose", "ps", "--quiet", service).strip()


def test_every_program_runs_from_one_image_and_as_nobody() -> None:
    image = image_in_service()
    images = in_stack(
        "env", f"CENSUS_IMAGE={image}", "docker", "compose", "--profile", "migrate",
        "config", "--format", "json",
    )  # fmt: skip
    services = json.loads(images)["services"]
    assert {services[name]["image"] for name in ("api", "worker", "migrate")} == {image}
    for service in ("api", "worker"):
        name = container(service)
        assert run("docker", "inspect", "--format", "{{.Image}}", name).strip() == image
        assert run("docker", "exec", name, "id", "-u").strip() == "10001"
        assert "Read-only file system" in run("docker", "exec", name, "touch", "/srv/x", fails=True)
        given = run("docker", "exec", name, "env")
        assert "DATABASE_URL_APP=" in given
        assert "DATABASE_URL_RELEASE" not in given
        assert "DATABASE_URL_ADMIN" not in given


def test_two_deployments_in_a_row(variant: Callable[[str], str]) -> None:
    first = image_in_service()
    for image in (variant("LABEL synthetic=1"), first):
        said = in_stack("ops/deploy/deploy", image)
        assert "ok    connections" in said
        assert "deploy: in service" in said
        assert last_deployment()["to"] == image_in_service() == image
        assert last_deployment()["result"] == "deployed"


def test_the_first_deployment_brought_the_form_and_the_places_and_no_later_one_adds() -> None:
    """Every record names a version of the form, so a server without one would hold them all."""
    in_stack("ops/deploy/deploy", image_in_service())
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"]) as admin:
        loaded = admin.execute("SELECT version_no, status FROM form_version").fetchall()
        places = admin.execute(
            "SELECT level, count(*) FROM area WHERE list_id = 'base' GROUP BY 1 ORDER BY 2"
        ).fetchall()
        rules = admin.execute("""
            SELECT a.level, r.rule, r.status FROM location_rule r JOIN area a ON a.id = r.area_id
        """).fetchall()
        told = admin.execute("""
            SELECT count(*) FILTER (WHERE action LIKE 'form.%'),
                count(*) FILTER (WHERE detail->>'list_id' = 'base')
            FROM audit_event
        """).fetchone()
    assert loaded == [(1, "published")]
    assert places == [("state", 1), ("district", 31), ("taluk", 240)]
    assert rules == [("state", "try", "active")]
    # The form, its first location rule, and the places.
    assert told == (2, 1)
    # The files that they came from are in the image, for the commands.
    forms = ("docker", "exec", "-e", "OPERATOR_ID=synthetic", container("worker"), "entry", "forms")
    said = run(*forms, "validate", "form-v0001.json")
    assert said.startswith("This is loaded. Version 1 is published")
    assert run(*forms, "location-rules", "check").startswith("This can be applied.")


def test_a_failing_migration_replaces_nothing(variant: Callable[[str], str]) -> None:
    before = (image_in_service(), id_of("api"), id_of("worker"))
    bad = variant(migration('raise RuntimeError("synthetic")'))
    said = in_stack("ops/deploy/deploy", bad, fails=True)
    assert "RuntimeError: synthetic" in said
    assert "Nothing was replaced" in said
    assert (image_in_service(), id_of("api"), id_of("worker")) == before
    assert last_deployment() == {"from": before[0], "to": bad, "result": "migration_failed"}
    run(*SMOKE)


def migration(act: str) -> str:
    """A revision on top of whatever the image holds."""
    return f"""
COPY <<EOF /srv/server/synthetic_revision
from alembic import op
revision = "9999"
down_revision = "HEAD"
def upgrade():
    {act}
EOF
RUN head=$(ls migrations/versions | sed -n 's/^\\(0[0-9]*\\)_.*/\\1/p' | tail -1) \\
 && sed "s/HEAD/$head/" synthetic_revision > migrations/versions/9999_synthetic.py
"""


@pytest.fixture
def _newer_schema_taken_back() -> Iterator[None]:
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"], autocommit=True) as admin:
        before = admin.execute("SELECT version_num FROM alembic_version").fetchone()
        yield
        admin.execute("DROP TABLE IF EXISTS synthetic")
        admin.execute("UPDATE alembic_version SET version_num = %s", before)


@pytest.mark.usefixtures("_newer_schema_taken_back")
def test_a_failing_smoke_test_puts_the_earlier_image_back_on_the_newer_schema(
    variant: Callable[[str], str],
) -> None:
    before = image_in_service()
    bad = variant(
        migration('op.execute("CREATE TABLE synthetic (id integer)")')
        + 'RUN sed -i \'s/"not_found"/"synthetic"/\' app/core/errors/*.py'
    )
    said = in_stack("ops/deploy/deploy", bad, fails=True)
    assert "FAIL  errors" in said
    assert "The earlier image is back in service" in said
    assert image_in_service() == before
    assert last_deployment() == {"from": before, "to": bad, "result": "failed_put_back"}
    status = json.loads(operate("status"))
    assert status["schema_revision"] == "9999"
    # The whole smoke test, readiness by name included, on the schema that it does not know.
    run(*SMOKE)


def operate(*words: str) -> str:
    return run("docker", "exec", "-e", "OPERATOR_ID=synthetic", container("worker"), "entry", "ops",
               *words)  # fmt: skip


@pytest.fixture
def _store_stopped() -> Iterator[None]:
    in_stack("docker", "compose", "stop", "store")
    yield
    in_stack("docker", "compose", "start", "store")
    run(*SMOKE, "--wait", "30")


@pytest.mark.usefixtures("_store_stopped")
def test_the_smoke_test_names_what_is_down() -> None:
    said = run(*SMOKE, fails=True)
    assert "FAIL  ready: not ready (503); failed checks: file_store" in said


def test_the_served_key_is_the_one_that_was_made(tmp_path: Path) -> None:
    served = tmp_path / "served.pem"
    served.write_text(ssl.get_server_certificate(("127.0.0.1", 55444)))
    held = dict(line.split(" ", 1) for line in (FOLDER / "tls-hashes").read_text().splitlines())
    assert run("ops/tls/key-hash", str(served)).strip() == held["key"]
    assert held["key"] != held["spare-key"]
    assert "ok    plain: no answer without TLS" in run(*SMOKE)


def ask(path: str, *more: str) -> Json:
    """From outside, over TLS, as a phone does."""
    said = run(
        "curl", "--noproxy", "*", "--silent", "--show-error",
        "--cacert", str(FOLDER / "authority.pem"), "--resolve", f"{NAME}:55444:127.0.0.1",
        f"https://{NAME}:55444/v1/{path}", *more,
    )  # fmt: skip
    answer: Json = json.loads(said)
    assert "error" not in answer, answer
    return answer


def send(path: str, body: Json, install_id: str) -> Json:
    return ask(
        path,
        "--header", "Content-Type: application/json", "--header", f"X-Install-Id: {install_id}",
        "--header", f"Idempotency-Key: {uuid.uuid4()}", "--data", json.dumps(body),
    )  # fmt: skip


def sign_in(register: Engine) -> Json:
    """A new member, with a code of the stand-in. What the phone gets."""
    mobile, install_id = f"0{secrets.randbelow(10**9):09}", str(uuid.uuid4())
    with acting_as(Actor("technical", label="synthetic.operator")):
        member_id = add_member(register, mobile, "Synthetika Udaharane", "kn")
    asked = send("signin/otp/request", {"mobile": mobile}, install_id)
    assert asked["resend_after_seconds"] == 30
    reader = ("python", "-m", "app.modules.signin.sms.peek", "--mobile", mobile)
    code = run("docker", "exec", container("api"), *reader).strip()
    signed_in = send(
        "signin/otp/verify",
        {
            "mobile": mobile, "code": code, "language": "kn", "has_upload_credential": False,
            "platform": "android", "os_version": "14", "model": "Synthetic One",
        },
        install_id,
    )  # fmt: skip
    assert signed_in["member_id"] == str(member_id)
    return signed_in


def test_a_member_signs_in_with_a_code_of_the_stand_in(register: Engine) -> None:
    assert len(sign_in(register)["device_code"]) == 4


@pytest.fixture
def _places_taken_back() -> Iterator[None]:
    yield
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"], autocommit=True) as admin:
        # Nobody may delete a place. Here the triggers are told to look away.
        admin.execute("SET session_replication_role = replica")
        admin.execute("DELETE FROM area WHERE list_id <> 'base'")
        admin.execute("UPDATE config SET value = '\"base\"' WHERE key = 'places_list_id'")


def load_places(folder: Path) -> str:
    """With the command of the image, as an operator does. The list is no part of the image."""
    return in_stack(
        "env", f"CENSUS_IMAGE={image_in_service()}", "docker", "compose", "run", "--rm",
        "--no-deps", "-T", "--env", "OPERATOR_ID=synthetic", "--volume", f"{folder}:/places:ro",
        "api", "places", "load", "synthetic-1", "--folder", "/places",
    )  # fmt: skip


def changed_places(token: str, since: int) -> list[Json]:
    """All pages, as a phone fetches them."""
    found: list[Json] = []
    query, more = f"list_id=synthetic-1&since={since}&limit=1000", ""
    while True:
        page = ask(
            f"reference/places?{query}{more}", "--header", f"Authorization: Bearer {token}"
        )  # fmt: skip
        found += [*page["areas"], *page["aliases"]]
        if not page["has_more"]:
            return found
        more = f"&after={page['next_after']}"


@pytest.mark.usefixtures("_places_taken_back")
def test_a_list_of_places_is_loaded_and_so_is_its_next_version(
    register: Engine, tmp_path: Path
) -> None:
    """As the official list will be. A phone fetches all of the first one and what changed then."""
    token = sign_in(register)["access_token"]
    run("tools/synthetic/places")
    assert "synthetic-1, version 1: 30022 places added" in load_places(
        ROOT / "data/reference/places"
    )
    first = changed_places(token, since=0)
    assert len(first) == len({row["id"] for row in first}) == 30_294 + 219
    assert changed_places(token, since=1) == []

    run("tools/synthetic/places", "--next", str(tmp_path / "next"))
    said = load_places(tmp_path / "next")
    assert "synthetic-1, version 2: 1 places added, 1 changed, 1 retired" in said
    assert sorted(row["status"] for row in changed_places(token, since=1)) == [
        "active", "active", "retired",
    ]  # fmt: skip


def test_status_tells_nothing_of_a_stored_row(register: Engine) -> None:
    seed = secrets.randbelow(2**31)
    append_submissions(register, seed=seed, count=5)
    said = operate("status")
    assert json.loads(said)["nightly_copy_result"] in {"verified", "failed"}
    for number in range(5):
        household = json.loads(as_line(make_household(seed, number)))
        stored = [value for value in household.values() if isinstance(value, str)]
        assert stored
        assert not [value for value in stored if value in said]


def test_the_schedule_is_on_because_a_store_is_named() -> None:
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"]) as admin:
        found = admin.execute(
            "SELECT enabled, daily_at::text FROM job_schedule WHERE name = 'backup.nightly_copy'"
        ).fetchone()
    assert found == (True, "01:30:00")


def test_a_seeded_register_is_copied_while_it_grows_and_restored(register: Engine) -> None:
    seed = secrets.randbelow(2**31)
    append_submissions(register, seed=seed, count=500)
    with acting_as(SYSTEM), transaction(register) as db:
        for number in range(200):
            audit.write(db, "retention.pruned", detail={"job": number})
    with ThreadPoolExecutor(1) as beside:
        growing = beside.submit(append_submissions, register, seed=seed, count=50, start=500)
        copied = json.loads(nightly_copy())
        growing.result()
    assert copied["result"] == "verified"
    assert copied["highest_ledger_no"] >= 500

    found = json.loads(restore_verify(copied["manifest"]))
    assert found["result"] == "verified"
    assert found["highest_ledger_no"] == copied["highest_ledger_no"]


def nightly_copy() -> str:
    """Its result alone, without the log."""
    return subprocess.run(
        ["docker", "exec", "-e", "OPERATOR_ID=synthetic", container("worker"), "entry", "ops",
         "backup", "nightly-copy"],
        check=True, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
    ).stdout  # fmt: skip


def restore_verify(manifest: str) -> str:
    """Into a new database on the stack's own server, which must be gone afterwards.

    An operator runs the script with sudo, because it gives the key to the container's account.
    """
    as_operator = [] if os.geteuid() == 0 else ["sudo", "--preserve-env"]
    settings = dict(line.split("=", 1) for line in (FOLDER / "db.env").read_text().splitlines())
    target = f"target_{secrets.token_hex(4)}"
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"], autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(target)))
        said = subprocess.run(
            ["ops/compose/stack", "run", *as_operator, "ops/backup/restore-verify", manifest,
             str(FOLDER / "backup.key"), f"postgresql://postgres@db/{target}"],
            env={**os.environ, "PGPASSWORD": settings["POSTGRES_PASSWORD"]},
            check=True, cwd=ROOT, stdout=subprocess.PIPE, text=True,
        ).stdout  # fmt: skip
        left = admin.execute("SELECT 1 FROM pg_database WHERE datname = %s", [target]).fetchone()
    assert left is None
    return said


@pytest.fixture
def _server_stopped() -> Iterator[None]:
    """As after a restore. What the test then did to the ledger is taken back before it starts."""
    in_stack("docker", "compose", "stop", "api", "worker")
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"], autocommit=True) as admin:
        before = admin.execute("SELECT epoch, last_no, last_entry_hash FROM ledger_head").fetchone()
        assert before is not None
        yield
        # Nobody may do this. Here the triggers are told to look away.
        admin.execute("SET session_replication_role = replica")
        admin.execute("DELETE FROM resend_instruction WHERE ledger_epoch > %s", before[:1])
        admin.execute("DELETE FROM ledger_entry WHERE ledger_no > %s", before[1:2])
        admin.execute(
            "UPDATE ledger_head SET (epoch, last_no, last_entry_hash) = (%s, %s, %s)", before
        )
    store = OffsiteStore(load_settings(settings_from_host()))
    for key in store.keys("resend/test/"):
        store._client.delete_object(Bucket=store._bucket, Key=key)
    in_stack("docker", "compose", "start", "api", "worker")
    run(*SMOKE, "--wait", "30")


def settings_from_host() -> dict[str, str]:
    environment = {**from_host(), "BACKUP_SCRATCH_DIR": "/scratch"}
    del environment["DATABASE_URL_ADMIN"]
    return environment


def by_script(*words: str, ends_with: int = 0) -> Json:
    """What a script of the host prints, without the log."""
    done = subprocess.run(
        ["ops/compose/stack", "run", *words], check=False, cwd=ROOT, capture_output=True, text=True
    )
    assert done.returncode == ends_with, done.stderr
    printed: Json = json.loads(done.stdout)
    return printed


def test_the_scripts_after_a_restore_wait_until_the_server_is_stopped() -> None:
    for script in ("ops/sync/record-restore", "ops/sync/raise-epoch"):
        said = in_stack(script, fails=True)
        assert "Nothing was done, because this runs: api worker. Stop it first." in said


def test_a_new_epoch_by_the_scripts_of_the_host(
    register: Engine, request: pytest.FixtureRequest
) -> None:
    """As after an alarm, or when the raise was refused: nothing is restored. A copy is made of the
    server as it is, while it is shut, and the epoch is raised from that one."""
    append_submissions(register, seed=secrets.randbelow(2**31), count=3)
    request.getfixturevalue("_server_stopped")
    beside = ("ops/compose/one-off", "--while-stopped", "ops", "backup", "nightly-copy")
    copied = by_script(*beside)
    epoch = copied["ledger_epoch"]

    refused = ("ops/sync/raise-epoch", "--reason", "restored_from_copy", "--restore")
    assert "There is no record of this restore." in in_stack(*refused, copied["run"], fails=True)
    recorded = by_script("ops/sync/record-restore", "--manifest", copied["manifest"])
    assert recorded["highest_ledger_no"] == copied["highest_ledger_no"]
    raised = by_script(*refused, recorded["run"])
    assert raised.pop("why_lower").startswith("The recorded copy was made of this very database")
    assert raised == {"ledger_epoch": epoch + 1, "floor": 0}
    # Nobody ever got a receipt for these three.
    found = by_script("ops/reconcile/run", ends_with=1)
    assert (found["result"], found["ledger_epoch"]) == ("difference", epoch + 1)
    assert found["totals"]["unmatched_receipts"] >= 3
    assert by_script("ops/reconcile/show") == found
