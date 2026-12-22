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

import psycopg
import pytest
from psycopg import sql
from sqlalchemy import Engine
from tools.synthetic.generator import as_line, make_household
from tools.synthetic.submissions import append_submissions

from app.core import audit
from app.core.actor import SYSTEM, Actor, acting_as
from app.core.db import transaction
from app.modules.people.add_member import add_member
from tests.stack.conftest import ROOT, in_stack, run
from tests.stack_settings import FOLDER, container, from_host, image_in_service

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


def test_the_first_deployment_brought_version_1_of_the_form_and_no_later_one_adds_to_it() -> None:
    """Every record names a version, so a server without one would hold them all."""
    in_stack("ops/deploy/deploy", image_in_service())
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"]) as admin:
        loaded = admin.execute("SELECT version_no, status FROM form_version").fetchall()
        told = admin.execute(
            "SELECT count(*) FROM audit_event WHERE action LIKE 'form.%'"
        ).fetchone()
    assert loaded == [(1, "published")]
    assert told == (1,)
    said = run("docker", "exec", "-e", "OPERATOR_ID=synthetic", container("worker"), "entry",
               "forms", "validate", "form-v0001.json")  # fmt: skip
    assert said.startswith("This is loaded. Version 1 is published")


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


def ask(path: str, body: dict[str, object], install_id: str) -> dict[str, object]:
    """From outside, over TLS, as a phone does."""
    said = run(
        "curl", "--noproxy", "*", "--silent", "--show-error",
        "--cacert", str(FOLDER / "authority.pem"), "--resolve", f"{NAME}:55444:127.0.0.1",
        f"https://{NAME}:55444/v1/signin/{path}",
        "--header", "Content-Type: application/json", "--header", f"X-Install-Id: {install_id}",
        "--header", f"Idempotency-Key: {uuid.uuid4()}", "--data", json.dumps(body),
    )  # fmt: skip
    answer: dict[str, object] = json.loads(said)
    assert "error" not in answer, answer
    return answer


def test_a_member_signs_in_with_a_code_of_the_stand_in(register: Engine) -> None:
    mobile, install_id = f"0{secrets.randbelow(10**9):09}", str(uuid.uuid4())
    with acting_as(Actor("technical", label="synthetic.operator")):
        member_id = add_member(register, mobile, "Synthetika Udaharane", "kn")
    assert ask("otp/request", {"mobile": mobile}, install_id)["resend_after_seconds"] == 30
    reader = ("python", "-m", "app.modules.signin.sms.peek", "--mobile", mobile)
    code = run("docker", "exec", container("api"), *reader).strip()
    signed_in = ask(
        "otp/verify",
        {
            "mobile": mobile, "code": code, "language": "kn", "has_upload_credential": False,
            "platform": "android", "os_version": "14", "model": "Synthetic One",
        },
        install_id,
    )  # fmt: skip
    assert signed_in["member_id"] == str(member_id)
    assert len(str(signed_in["device_code"])) == 4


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
