"""A phone that confirms, made from ``data/reference/step-up/README.md`` and not from our code."""

import base64
import hashlib
import hmac
import secrets
import time
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

import httpx2
import psycopg
import pytest

from tests.signin.conftest import Phone, Server

REGISTER = "/v1/me/step-up-secret"
CHALLENGE = "/v1/step-up/challenge"
PROBE = "/v1/step-up/probe"


@dataclass
class ConfirmingPhone:
    """A phone whose member is signed in and has just unlocked it."""

    phone: Phone
    secret: bytes = field(default_factory=lambda: secrets.token_bytes(32))

    @property
    def server(self) -> Server:
        return self.phone.server

    def send(
        self,
        method: str,
        path: str,
        body: bytes | Iterator[bytes] = b"",
        *,
        key: str | None = None,
        headers: dict[str, str] | None = None,
    ) -> httpx2.Response:
        """These very bytes. What an iterator does first has happened when the server has looked at
        the caller and not yet at the body.
        """
        answer = self.server.from_address(self.phone.address).request(
            method,
            path,
            content=body,
            headers={
                "Authorization": f"Bearer {self.phone.kept['access_token']}",
                "Content-Type": "application/json",
                "Idempotency-Key": key or str(uuid.uuid4()),
                **(headers or {}),
            },
        )
        self.server.remember(answer)
        return answer

    def register(self, key: str | None = None) -> httpx2.Response:
        sent = base64.b64encode(self.secret).decode()
        self.server.seen |= {sent, self.secret.hex()}
        return self.send("PUT", REGISTER, f'{{"secret":"{sent}"}}'.encode(), key=key)

    def challenge(self, key: str | None = None) -> dict[str, Any]:
        answer = self.send("POST", CHALLENGE, key=key)
        assert answer.status_code == 200, answer.text
        given: dict[str, Any] = answer.json()
        self.server.seen.add(base64.b64decode(given["nonce"]).hex())
        return given

    def proof(
        self,
        method: str,
        path: str,
        body: bytes = b"",
        *,
        challenge: dict[str, Any] | None = None,
        secret: bytes | None = None,
    ) -> dict[str, str]:
        """The two headers for this request, by the answer to a challenge of its own."""
        given = challenge or self.challenge()
        text = "\n".join([given["nonce"], method, path, hashlib.sha256(body).hexdigest()])
        made = hmac.new(secret or self.secret, text.encode(), hashlib.sha256).digest()
        proof = base64.b64encode(made).decode()
        self.server.seen |= {proof, made.hex()}
        return {"X-Step-Up-Challenge": given["challenge_id"], "X-Step-Up-Proof": proof}

    def confirm(
        self, method: str, path: str, body: bytes = b"", *, key: str | None = None
    ) -> httpx2.Response:
        """The whole way: a challenge, the proof, the request."""
        return self.send(method, path, body, key=key, headers=self.proof(method, path, body))


def wait_for_a_lock(server: Server, waiting: int) -> None:
    """Until so many requests stand behind a row that another one holds."""
    with psycopg.connect(server.database.admin, autocommit=True) as admin:
        for _ in range(500):
            row = admin.execute(
                "SELECT count(*) FROM pg_stat_activity"
                " WHERE datname = current_database() AND wait_event_type = 'Lock'"
            ).fetchone()
            if row == (waiting,):
                return
            time.sleep(0.02)
    pytest.fail("nobody came to wait")


def confirming_phone(server: Server, mobile: str, phone: Phone | None = None) -> ConfirmingPhone:
    """A member of this number signs in, and the phone registers its secret."""
    signed_in = phone or server.phone()
    signed_in.sign_in(mobile)
    ready = ConfirmingPhone(signed_in)
    answer = ready.register()
    assert answer.status_code == 200, answer.text
    return ready
