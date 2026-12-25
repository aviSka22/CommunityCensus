"""Send the kept requests of an older app to the server of today: ``tools/fixtures/replay``.

The members and phones of a set are entered with the IDs that its requests name, and get new
sessions and upload credentials, because no secret is kept. Then the requests go in their order.
Each has to be answered as it was when it was kept, with everything in the answer that the app
found there then, and the server has to hold every record unchanged.
"""

import argparse
import base64
import gzip
import hashlib
import json
import re
import secrets
import sys
import tempfile
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.actor import Actor, acting_as
from app.core.areas.loader import load_base
from app.core.config import load_settings
from app.core.db import make_engine, transaction
from app.core.files import LocalFileStore
from app.core.logging.redaction import HIDDEN
from app.core.place_files import BASE, IN_THIS_REPOSITORY, in_folder, read_places
from app.core.stepup.proof import proof_of, proof_text
from app.core.tokens import UPLOAD, new_token, token_hash
from app.main import create_app
from app.modules.forms import location_rules
from app.modules.signin.sessions import start_session
from app.modules.signin.sms.standin import Standin
from tests.conftest import STARTING_ENVIRONMENT
from tests.databases import CensusDatabase, load_form, new_database, prepare
from tools.synthetic.members import add_member, mobile_of

SETS = Path(__file__).resolve().parents[2] / "server/tests/fixtures/requests"

type Request = dict[str, Any]

_VERIFY = "/v1/signin/otp/verify"
_CODE = re.compile(r"\b[0-9]{6}\b")
_OF_AN_ITEM = ("record_id", "answer", "reason", "original_answer", "hold_reason")
_HAS_RECEIPT = {"received", "held", "already_held"}
_CREDENTIAL = text("""
    UPDATE device SET upload_credential_hash = :hash, credential_issued_at = now() WHERE id = :id
""")
_STATE = text("UPDATE member SET state = :state WHERE id = :id")
_NAME = text("UPDATE member SET name = :name WHERE id = :id")
_SESSION_OVER = text("""
    UPDATE session SET ended_at = now(), end_reason = 'signed_out'
    WHERE device_id = :id AND ended_at IS NULL
""")
_STORED = text("SELECT payload, payload_hash FROM submission WHERE record_id = :id")
_COUNT = text("SELECT count(*) FROM submission")


class UnusableSetError(Exception):
    """The set cannot be sent again, and the message says why."""


@dataclass(slots=True)
class Phone:
    """An installation of the app for one of its members, and what the server gave them last."""

    install_id: str
    member_id: uuid.UUID
    device_id: uuid.UUID
    mobile: str
    name: str | None = None
    given: dict[str, str] = field(default_factory=dict)
    is_signed_in: bool = True


@dataclass(slots=True)
class Result:
    requests: int = 0
    records: set[str] = field(default_factory=set)
    failures: list[str] = field(default_factory=list)


def replay(folder: Path) -> Result:
    """Every request of one set, against a server with an empty database."""
    files = sorted(folder.glob("*.json"))
    if not files:
        raise UnusableSetError(f"{folder}: there is no request in it")
    asked = {file.name: json.loads(file.read_text("utf-8")) for file in files}
    with new_database() as database, tempfile.TemporaryDirectory() as kept:
        prepare(database)
        load_form(database)
        _load_state(database)
        settings = load_settings(
            {
                **STARTING_ENVIRONMENT,
                "DATABASE_URL_APP": database.app,
                "OTP_PROVIDER": "standin",
                "OTP_STANDIN_OUTBOX_DIR": kept,
            }
        )
        app = create_app(settings, file_store=LocalFileStore(Path(kept)))
        with TestClient(app, raise_server_exceptions=False) as client:
            return _Replay(app, client, _phones_of(asked)).all(asked)


def _load_state(database: CensusDatabase) -> None:
    """The districts and taluks, and the first location rule: a phone asks for the rules together
    with the forms, and every server has these from its first start."""
    engine = make_engine(database.app, pool_size=1)
    try:
        with acting_as(Actor("technical", label="synthetic.replay")), transaction(engine) as db:
            load_base(db, read_places(in_folder(IN_THIS_REPOSITORY), BASE), live=False)
            location_rules.load_base(db, now=datetime.now(UTC))
    finally:
        engine.dispose()


def _phones_of(asked: dict[str, Request]) -> dict[str, Phone]:
    """Whose phone sent each request. The caller says it, or the answer to a sign-in."""
    phones: dict[uuid.UUID, Phone] = {}
    said: dict[str, Phone] = {}
    for name, request in asked.items():
        signs_in = request["path"] == _VERIFY and request["answer"]["status"] == 200  # noqa: PLR2004
        who = request["answer"]["body"] if signs_in else request["caller"]
        if who is None:
            continue
        member_id, device_id = uuid.UUID(who["member_id"]), uuid.UUID(who["device_id"])
        install_id = request["headers"]["x-install-id"]
        known = said[name] = phones.setdefault(
            device_id, Phone(install_id, member_id, device_id, mobile_of(member_id))
        )
        if (known.install_id, known.member_id) != (install_id, member_id):
            raise UnusableSetError(f"{device_id} stands for two phones or two members")
        if signs_in:
            known.mobile = request["body"]["mobile"]
            known.name = who["name"]
    return said | _of_nobody(asked, said)


def _of_nobody(asked: dict[str, Request], said: dict[str, Phone]) -> dict[str, Phone]:
    """What the server turned away, or was asked before a sign-in, is of whoever is signed in there
    by then. Several members of one installation take turns: the last one before it, or the first.
    """
    here: dict[str, Phone] = {}
    for phone in said.values():
        here.setdefault(phone.install_id, phone)
    found = {}
    for name, request in asked.items():
        install_id = request["headers"]["x-install-id"]
        if name in said:
            # On the credential go the households of whoever was there before, too.
            if request["asked_with"] != ["credential"]:
                here[install_id] = said[name]
        elif install_id in here:
            found[name] = here[install_id]
    return found


class _Replay:
    def __init__(self, app: FastAPI, client: TestClient, phones: dict[str, Phone]) -> None:
        self._app = app
        self._client = client
        self._phones = phones  # by the name of the request
        self._outbox = Standin(
            app.state.settings.otp_standin_outbox_dir, app.state.settings.identifier_hash_key
        )
        for phone in {phone.device_id: phone for phone in phones.values()}.values():
            self._enter(phone)

    def all(self, asked: dict[str, Request]) -> Result:
        result = Result()
        for name, request in asked.items():
            result.requests += 1
            status, said = self._ask(name, request)
            kept = request["answer"]["body"]
            now, before = _kind(status, said), _kind(request["answer"]["status"], kept)
            if now != before:
                result.failures.append(f"{name}: answered {now}, was {before}")
            elif lost := list(_lost(kept, said)):
                result.failures.append(f"{name}: the answer has no {', '.join(lost)} any more")
            for item in _items(kept):
                if item["answer"] in _HAS_RECEIPT:
                    result.records.add(item["record_id"])
                    result.failures += self._not_as_stored(name, item)
        with transaction(self._app.state.engine) as db:
            stored = db.execute(_COUNT).scalar_one()
        if stored != len(result.records):
            result.failures.append(f"the server holds {stored} records, not {len(result.records)}")
        return result

    def _enter(self, phone: Phone) -> None:
        with transaction(self._app.state.engine) as db:
            add_member(
                db,
                phone.member_id,
                phone=phone.device_id,
                mobile=phone.mobile,
                install_id=uuid.UUID(phone.install_id),
            )
            db.execute(_NAME, {"id": phone.member_id, "name": phone.name})
            self._sign_in(db, phone)
            credential = new_token(UPLOAD)
            db.execute(_CREDENTIAL, {"id": phone.device_id, "hash": token_hash(credential)})
        phone.given |= {
            "upload_credential": credential,
            "secret": base64.b64encode(secrets.token_bytes(32)).decode(),
            "challenge_id": "",
            "nonce": "",
        }

    def _sign_in(self, db: Session, phone: Phone) -> None:
        sessions = self._app.state.sessions
        tokens = start_session(db, sessions, phone.member_id, phone.device_id).tokens
        phone.given |= {"access_token": tokens.access_token, "refresh_token": tokens.refresh_token}
        phone.is_signed_in = True

    def _ask(self, name: str, request: Request) -> tuple[int, Any]:
        """The request with secrets of today in the places of those that were taken out."""
        phone = self._phones.get(name)
        headers, body = dict(request["headers"]), request["body"]
        if phone is not None:
            self._bring_about(phone, request)
            # What had run out then is no secret of today, which would not be refused.
            had_run_out = _refusal(request["answer"]["body"]) == "sign_in_required"
            given = dict.fromkeys(phone.given, HIDDEN) if had_run_out else phone.given
            if "session" in request["asked_with"]:
                headers["authorization"] = f"Bearer {given['access_token']}"
            if "credential" in request["asked_with"]:
                headers["x-upload-credential"] = given["upload_credential"]
            if isinstance(body, dict):
                fresh = {**given, "code": self._newest_code(phone.mobile)}
                body = {
                    part: fresh[part] if value == HIDDEN else value for part, value in body.items()
                }
        elif request["asked_with"]:
            raise UnusableSetError(f"{name}: no request says whose phone this is")
        sent = b"" if body is None else json.dumps(body, ensure_ascii=False).encode()
        if sent:
            headers["content-type"] = "application/json"
        if phone is not None and "proof" in request["asked_with"]:
            headers |= _confirmed(phone.given, request["method"], request["path"], sent)
        # A proof is over the body as it was before it was packed.
        if headers.get("content-encoding") == "gzip":
            sent = gzip.compress(sent)
        answer = self._client.request(
            request["method"], request["path"], headers=headers, content=sent
        )
        said = answer.json() if answer.content else None
        if phone is not None and isinstance(said, dict):
            phone.given |= {part: said[part] for part in phone.given if said.get(part)}
        return answer.status_code, said

    def _bring_about(self, phone: Phone, request: Request) -> None:
        """What nobody asks of the server by a request, and yet changed its answer."""
        answer = request["answer"]["body"]
        state = "switched_off" if _was_switched_off(answer) else "active"
        with transaction(self._app.state.engine) as db:
            db.execute(_STATE, {"id": phone.member_id, "state": state})
            if _refusal(answer) == "session_expired":
                db.execute(_SESSION_OVER, {"id": phone.device_id})
                phone.is_signed_in = False
            elif "session" in request["asked_with"] and not phone.is_signed_in:
                # They had signed in again by then.
                self._sign_in(db, phone)

    def _newest_code(self, mobile: str) -> str:
        code = _CODE.search(self._outbox.newest(mobile) or "")
        return code[0] if code else ""

    def _not_as_stored(self, name: str, item: dict[str, Any]) -> list[str]:
        """The bytes have to be those of the receipt that the phone got then."""
        with transaction(self._app.state.engine) as db:
            row = db.execute(_STORED, {"id": item["record_id"]}).one_or_none()
        if row is None:
            return [f"{name}: {item['record_id']} is not stored"]
        hashes = {hashlib.sha256(row.payload).hexdigest(), row.payload_hash}
        if hashes != {item["receipt"]["payload_hash"]}:
            return [f"{name}: {item['record_id']} is stored with other bytes"]
        return []


def _confirmed(given: dict[str, str], method: str, path: str, body: bytes) -> dict[str, str]:
    """The answer to the newest challenge of this phone, for this one request."""
    signed = proof_text(base64.b64decode(given["nonce"]), method, path.encode(), body)
    proof = proof_of(base64.b64decode(given["secret"]), signed)
    return {"x-step-up-challenge": given["challenge_id"], "x-step-up-proof": proof.decode()}


def _items(body: object) -> list[dict[str, Any]]:
    return body.get("items", []) if isinstance(body, dict) else []


def _kind(status: int, body: Any) -> object:  # noqa: ANN401
    """What an answer says, without what is new in every answer."""
    if status >= 400:  # noqa: PLR2004
        return status, body["error"]["code"]
    return status, [{part: item.get(part) for part in _OF_AN_ITEM} for item in _items(body)]


def _lost(before: Any, now: Any, at: str = "") -> Iterator[str]:  # noqa: ANN401
    """What had a value in the answer then and has none now, wherever it stands. The phones of that
    build go on reading it: without its receipt a household never counts as sent there."""
    if isinstance(before, dict):
        for name, value in before.items():
            inner = now.get(name) if isinstance(now, dict) else None
            if value is not None and inner is None:
                yield f"{at}{name}"
            else:
                yield from _lost(value, inner, f"{at}{name}.")
    elif isinstance(before, list):
        for number, value in enumerate(before):
            inner = now[number] if isinstance(now, list) and number < len(now) else None
            yield from _lost(value, inner, f"{at}{number}.")


def _refusal(body: Any) -> str | None:  # noqa: ANN401
    return str(body["error"]["code"]) if isinstance(body, dict) and "error" in body else None


def _was_switched_off(body: Any) -> bool:  # noqa: ANN401
    return _refusal(body) == "member_switched_off" or any(
        item["answer"] == "held" and item["reason"] == "member_inactive" for item in _items(body)
    )


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/fixtures/replay")
    options.add_argument("sets", nargs="*", type=Path, help="folders; without one, every kept set")
    sets: list[Path] = options.parse_args().sets or sorted(
        path for path in SETS.iterdir() if path.is_dir()
    )
    if not sets:
        print(f"FAIL: there is no set in {SETS}")
        return 1
    failed = False
    for folder in sets:
        try:
            result = replay(folder)
        except UnusableSetError as error:
            print(f"FAIL: {error}")
            failed = True
            continue
        said = f"{folder.name}: {result.requests} requests, {len(result.records)} records"
        print(f"{'FAIL' if result.failures else 'ok'}: {said}, {len(result.failures)} failures")
        for failure in result.failures:
            print(f"  {failure}")
        failed = failed or bool(result.failures)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
