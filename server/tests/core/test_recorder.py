"""Requests are kept without their secrets, and an older app's requests are answered as before."""

import base64
import gzip
import json
import re
import secrets
import subprocess
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text
from tools.fixtures.replay import UnusableSetError, replay
from tools.synthetic.format1_records import Phone, format1_records

from app.core.actor import Actor, acting_as
from app.core.config import load_settings
from app.core.db import transaction
from app.core.files import FileStore
from app.core.stepup.proof import proof_of, proof_text
from app.main import create_app
from app.modules.people.add_member import add_member
from app.modules.signin.sms.standin import Standin
from app.modules.sync.routes import SignedReceipt
from tests.conftest import STARTING_ENVIRONMENT, system_environment
from tests.databases import CensusDatabase, load_form

ROOT = Path(__file__).parents[3]
MOBILE = "0912345678"
SECRETS = ("access_token", "refresh_token", "upload_credential")


class App:
    """What an app sends of itself, and what it keeps of the answers."""

    def __init__(self, client: TestClient, install_id: str | None = None) -> None:
        self._client = client
        self.install_id = install_id or str(uuid.uuid4())
        self.kept: dict[str, Any] = {}

    def post(self, path: str, body: dict[str, Any], **headers: str) -> dict[str, Any]:
        return self.send("POST", path, json.dumps(body).encode(), **headers)

    def send(self, method: str, path: str, body: bytes, **headers: str) -> dict[str, Any]:
        if headers.get("Content-Encoding") == "gzip":
            body = gzip.compress(body)
        answer = self._client.request(
            method,
            f"/v1/{path}",
            content=body,
            headers={
                "Content-Type": "application/json",
                "X-App-Version": "1.0.0",
                "X-Platform": "android",
                "X-Install-Id": self.install_id,
                "Idempotency-Key": str(uuid.uuid4()),
                **headers,
            },
        )
        given: dict[str, Any] = answer.json()
        self.kept |= given
        return given


@pytest.fixture
def folder(tmp_path: Path) -> Path:
    return tmp_path / "requests"


@pytest.fixture
def client(
    database: CensusDatabase, file_store: FileStore, folder: Path, tmp_path: Path
) -> Iterator[TestClient]:
    settings = load_settings(
        {
            **STARTING_ENVIRONMENT,
            "DATABASE_URL_APP": database.app,
            "OTP_PROVIDER": "standin",
            "OTP_STANDIN_OUTBOX_DIR": str(tmp_path),
            "REQUEST_RECORDER_DIR": str(folder),
        }
    )
    with TestClient(create_app(settings, file_store=file_store)) as test_client:
        yield test_client


def sign_in(app: App, mobile: str, client: TestClient, engine: Engine) -> str:
    """As a new member who has this number. Gives the code that was used."""
    assert isinstance(client.app, FastAPI)
    with acting_as(Actor("technical", label="synthetic.operator")):
        add_member(engine, mobile, "Synthetika Udaharane", "kn")
    settings = client.app.state.settings
    app.post("signin/otp/request", {"mobile": mobile})
    message = Standin(settings.otp_standin_outbox_dir, settings.identifier_hash_key).newest(mobile)
    code = re.search(r"\b[0-9]{6}\b", message or "")
    assert code is not None
    app.post(
        "signin/otp/verify",
        {
            "mobile": mobile,
            "code": code[0],
            "language": "kn",
            "has_upload_credential": False,
            "platform": "android",
            "os_version": "14",
            "model": "Synthetic One",
        },
    )
    return code[0]


@pytest.fixture
def signed_in(client: TestClient, engine: Engine) -> tuple[App, str]:
    """An app that signed in, and the code that it used."""
    app = App(client)
    return app, sign_in(app, MOBILE, client, engine)


def households(app: App, count: int, seed: int) -> list[dict[str, Any]]:
    """As the member would send them who has signed in on this app."""
    phone = Phone(
        uuid.UUID(app.kept["member_id"]), uuid.UUID(app.kept["device_id"]), app.kept["device_code"]
    )
    return [record.as_item() for record in format1_records(count, seed, phone)]


def kept_in(folder: Path) -> list[dict[str, Any]]:
    return [json.loads(file.read_text("utf-8")) for file in sorted(folder.iterdir())]


def test_a_request_is_kept_without_a_secret(signed_in: tuple[App, str], folder: Path) -> None:
    app, code = signed_in
    repeat_key = str(uuid.uuid4())
    seen = {code, repeat_key} | {app.kept[name] for name in SECRETS}
    app.post(
        "signin/refresh",
        {"refresh_token": app.kept["refresh_token"]},
        **{
            "Authorization": f"Bearer {app.kept['access_token']}",
            "X-Upload-Credential": app.kept["upload_credential"],
            "X-Made-Up": "synthetic",
            "Idempotency-Key": repeat_key,
        },
    )
    seen |= {app.kept[name] for name in SECRETS}
    assert len(seen) == 7
    assert [file.name for file in sorted(folder.iterdir())] == [
        "0001.json", "0002.json", "0003.json"
    ]  # fmt: skip
    text = "".join(file.read_text("utf-8") for file in folder.iterdir())
    assert not [secret for secret in seen if secret in text]
    asked, verified, renewed = kept_in(folder)
    assert asked["body"] == {"mobile": MOBILE}
    assert asked["asked_with"] == []
    assert asked["answer"]["status"] == 202
    assert verified["body"]["code"] == "[secret]"
    assert verified["answer"]["body"]["device_id"] == app.kept["device_id"]
    assert renewed["path"] == "/v1/signin/refresh"
    assert renewed["asked_with"] == ["session", "credential"]
    assert sorted(renewed["headers"]) == [
        "idempotency-key", "x-app-version", "x-install-id", "x-platform"
    ]  # fmt: skip
    # Enough to tell which requests had the same one, and still of the form that a phone sends.
    assert renewed["headers"]["idempotency-key"][:8] == repeat_key[:8]
    assert uuid.UUID(renewed["headers"]["idempotency-key"]).version == 4


def test_a_confirmation_is_kept_without_its_secrets_and_made_again(
    signed_in: tuple[App, str], folder: Path
) -> None:
    app, _code = signed_in
    session = {"Authorization": f"Bearer {app.kept['access_token']}"}
    secret = secrets.token_bytes(32)
    held = {"secret": base64.b64encode(secret).decode()}
    app.send("PUT", "me/step-up-secret", json.dumps(held).encode(), **session)
    seen = {held["secret"]}
    for note in ("ಪರೀಕ್ಷೆ", "another"):
        given = app.send("POST", "step-up/challenge", b"", **session)
        body = json.dumps({"note": note}).encode()
        signed = proof_text(base64.b64decode(given["nonce"]), "POST", b"/v1/step-up/probe", body)
        proof = proof_of(secret, signed).decode()
        confirmed = {"X-Step-Up-Challenge": given["challenge_id"], "X-Step-Up-Proof": proof}
        run_out = {"Authorization": "Bearer cca_run_out"}
        refused = app.send("POST", "step-up/probe", body, **run_out, **confirmed)
        assert refused["error"]["code"] == "sign_in_required"
        assert app.send("POST", "step-up/probe", body, **session, **confirmed) == {"ok": True}
        seen |= {given["nonce"], proof}
    assert len(seen) == 5
    text = "".join(file.read_text("utf-8") for file in folder.iterdir())
    assert not [one for one in seen if one in text]
    registered, challenged, _refused, probed = kept_in(folder)[2:6]
    assert registered["body"] == {"secret": "[secret]"}
    assert challenged["answer"]["body"]["nonce"] == "[secret]"
    assert probed["asked_with"] == ["session", "proof"]
    result = replay(folder)
    assert (result.requests, result.failures) == (9, [])


def test_only_what_an_app_sends_is_kept(client: TestClient, folder: Path) -> None:
    client.get("/v1/health/live")
    assert kept_in(folder) == []
    client.get("/v1/health/live", headers={"X-App-Version": "1.0.0"})
    assert [request["path"] for request in kept_in(folder)] == ["/v1/health/live"]


def test_a_packed_request_is_kept_unpacked(client: TestClient, folder: Path) -> None:
    headers = {"X-App-Version": "1.0.0", "Content-Encoding": "gzip"}
    for sent in (gzip.compress(b'{"refresh_token": "ccr_synthetic"}'), b"no gzip at all"):
        assert client.post("/v1/signin/refresh", content=sent, headers=headers).status_code == 422
    (kept,) = kept_in(folder)
    assert kept["body"] == {"refresh_token": "[secret]"}
    assert kept["headers"]["content-encoding"] == "gzip"


def test_no_other_server_has_the_recorder(app: FastAPI) -> None:
    assert "RequestRecorder" not in str(app.user_middleware)
    assert "RequestMiddleware" in str(app.user_middleware)


def test_an_older_app_is_answered_as_before(signed_in: tuple[App, str], folder: Path) -> None:
    app, _code = signed_in
    app.post("signin/refresh", {"refresh_token": app.kept["refresh_token"]})
    another = {"X-Install-Id": str(uuid.uuid4())}
    app.post("signin/refresh", {"refresh_token": "ccr_nobody"}, **another)
    result = replay(folder)
    assert (result.requests, result.failures) == (4, [])


def test_records_are_answered_and_stored_as_before(
    signed_in: tuple[App, str], folder: Path, engine: Engine, database: CensusDatabase
) -> None:
    """Three households, on a session that had run out and then on a new one, the same three
    again, and one of a member who was switched off.
    """
    load_form(database)
    app, _code = signed_in
    *three, last = households(app, 4, seed=9)
    run_out = app.post("sync/batch", {"items": three}, Authorization="Bearer cca_run_out")
    assert run_out["error"]["code"] == "sign_in_required"
    app.post("signin/refresh", {"refresh_token": app.kept["refresh_token"]})
    session = {"Authorization": f"Bearer {app.kept['access_token']}"}
    credential = {"X-Upload-Credential": app.kept["upload_credential"]}
    said = [app.post("sync/batch", {"items": three}, **session) for _ in range(2)]
    with transaction(engine) as db:
        db.execute(text("UPDATE member SET state = 'switched_off'"))
    refused = app.post("sync/batch", {"items": [last]}, **session)
    said.append(app.post("sync/batch", {"items": [last]}, **credential))
    assert [item["answer"] for one in said for item in one["items"]] == [
        *["received"] * 3, *["already_held"] * 3, "held"
    ]  # fmt: skip
    assert refused["error"]["code"] == "member_switched_off"

    result = replay(folder)
    assert (result.requests, len(result.records), result.failures) == (8, 4, [])

    # The receipt of then is for other bytes than those that are sent now.
    sent = folder / "0005.json"
    kept = json.loads(sent.read_text("utf-8"))
    kept["answer"]["body"]["items"][1]["receipt"]["payload_hash"] = "0" * 64
    sent.write_text(json.dumps(kept), "utf-8")
    assert replay(folder).failures == [
        f"0005.json: {three[1]['record_id']} is stored with other bytes"
    ]


def test_two_members_of_one_phone_are_answered_as_before(
    signed_in: tuple[App, str],
    client: TestClient,
    folder: Path,
    engine: Engine,
    database: CensusDatabase,
) -> None:
    """The one who is signed in sends on the session, and what the other left goes on theirs. The
    server turned the first of these away, so only its place says whose it was."""
    load_form(database)
    first, _code = signed_in
    second = App(client, first.install_id)
    sign_in(second, "0912345679", client, engine)
    with transaction(engine) as db:
        db.execute(text("UPDATE member SET state = 'switched_off' WHERE mobile = '0912345679'"))
    packed = {"Content-Encoding": "gzip"}
    session = {"Authorization": f"Bearer {second.kept['access_token']}", **packed}
    refused = second.post("sync/batch", {"items": households(second, 1, seed=9)}, **session)
    assert refused["error"]["code"] == "member_switched_off"
    credential = {"X-Upload-Credential": first.kept["upload_credential"], **packed}
    held = first.post("sync/batch", {"items": households(first, 1, seed=10)}, **credential)
    assert [item["reason"] for item in held["items"]] == ["no_live_sign_in"]

    kept = kept_in(folder)
    assert [request["asked_with"] for request in kept[-2:]] == [["session"], ["credential"]]
    result = replay(folder)
    assert (result.requests, len(result.records), result.failures) == (6, 1, [])


def test_a_session_that_was_over_is_over_in_the_replay(
    signed_in: tuple[App, str], folder: Path, engine: Engine, database: CensusDatabase
) -> None:
    """No renewal helps there, so the phone sends the same at once on the credential."""
    load_form(database)
    app, _code = signed_in
    session = {"Authorization": f"Bearer {app.kept['access_token']}"}
    credential = {"X-Upload-Credential": app.kept["upload_credential"]}
    before, after = ({"items": [one]} for one in households(app, 2, seed=11))
    app.post("sync/batch", before, **session)
    with transaction(engine) as db:
        db.execute(text("UPDATE session SET ended_at = now(), end_reason = 'signed_out'"))
    refused = app.post("sync/batch", after, **session)
    assert refused["error"]["code"] == "session_expired"
    held = app.post("sync/batch", after, **credential)
    assert [item["reason"] for item in held["items"]] == ["no_live_sign_in"]

    result = replay(folder)
    assert (result.requests, len(result.records), result.failures) == (5, 2, [])


# A receipt that has lost all but its revision, which only a fault could make.
ALMOST_NOTHING: dict[str, Any] = {"rev": 1}


@pytest.mark.parametrize(
    ("signed", "lost"),
    [
        (None, "items.0.receipt any more"),
        (SignedReceipt.model_construct(**ALMOST_NOTHING), "items.0.receipt.record_id, "),
    ],
)
def test_an_answer_without_what_it_had_fails_the_replay(
    signed_in: tuple[App, str],
    folder: Path,
    database: CensusDatabase,
    monkeypatch: pytest.MonkeyPatch,
    signed: SignedReceipt | None,
    lost: str,
) -> None:
    """It says "received" as before, and an old app would go on sending the household for ever."""
    load_form(database)
    app, _code = signed_in
    session = {"Authorization": f"Bearer {app.kept['access_token']}"}
    app.post("sync/batch", {"items": households(app, 1, seed=12)}, **session)
    assert replay(folder).failures == []
    monkeypatch.setattr("app.modules.sync.routes._signed", lambda _receipt: signed)
    (failure,) = replay(folder).failures
    assert failure.startswith(f"0003.json: the answer has no {lost}")


def change(file: Path, status: int) -> None:
    kept = json.loads(file.read_text("utf-8"))
    kept["answer"]["status"] = status
    file.write_text(json.dumps(kept), "utf-8")


def test_a_changed_answer_fails_the_replay(signed_in: tuple[App, str], folder: Path) -> None:
    change(folder / "0001.json", 200)
    done = subprocess.run(
        [ROOT / "tools/fixtures/replay", folder],
        env=system_environment(),
        capture_output=True,
        text=True,
        check=False,
    )
    assert done.returncode == 1, done.stderr
    assert "FAIL: requests: 2 requests, 0 records, 1 failures" in done.stdout
    assert "0001.json: answered (202, []), was (200, [])" in done.stdout


def test_a_set_without_requests_is_refused(tmp_path: Path) -> None:
    with pytest.raises(UnusableSetError, match="there is no request in it"):
        replay(tmp_path)
