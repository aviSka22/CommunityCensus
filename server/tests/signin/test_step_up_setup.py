"""What a phone needs before it can confirm: its secret, and a challenge each time (S19)."""

import base64
import secrets
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import psycopg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.core.config import load_settings
from app.core.db import transaction
from app.core.routes import RouteRefusedError
from app.main import create_app
from app.modules.signin.step_up import probe_router
from tests.conftest import STARTING_ENVIRONMENT, ErrorBodyCheck
from tests.signin.confirming import (
    CHALLENGE,
    PROBE,
    REGISTER,
    ConfirmingPhone,
    confirming_phone,
    wait_for_a_lock,
)
from tests.signin.conftest import Server

MOBILE, ANOTHER = "0912345678", "0912345679"


@pytest.fixture
def signed_in(server: Server) -> ConfirmingPhone:
    """It has registered nothing yet."""
    server.member(MOBILE)
    phone = server.phone()
    phone.sign_in(MOBILE)
    return ConfirmingPhone(phone)


def kept(server: Server) -> list[bytes | None]:
    return [secret for (secret,) in server.rows("SELECT step_up_secret FROM device ORDER BY id")]


def test_a_secret_is_registered_and_replaced_just_after_a_sign_in(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    first = signed_in.register()
    assert first.status_code == 200
    assert set(first.json()) == {"registered_at"}
    assert datetime.fromisoformat(first.json()["registered_at"]).tzinfo is not None
    assert kept(server) == [signed_in.secret]

    server.later(9 * 60)
    signed_in.secret = secrets.token_bytes(32)
    second = signed_in.register()
    assert second.status_code == 200
    assert kept(server) == [signed_in.secret]
    times = [datetime.fromisoformat(one.json()["registered_at"]) for one in (first, second)]
    assert times[0] < times[1]
    device = signed_in.phone.kept["device_id"]
    assert [
        (action, outcome, reason, str(subject), str(by))
        for action, outcome, reason, subject, by in server.rows(
            "SELECT action, outcome, reason_code, subject_id, device_id FROM audit_event"
            " WHERE action LIKE 'stepup.%' AND subject_type = 'device' ORDER BY id"
        )
    ] == [("stepup.registered", "ok", None, device, device),
          ("stepup.replaced", "ok", None, device, device)]  # fmt: skip


@pytest.mark.parametrize("registered", [False, True], ids=["a first one", "the next one"])
def test_a_token_alone_registers_nothing(
    server: Server, signed_in: ConfirmingPhone, standard_error: ErrorBodyCheck, *, registered: bool
) -> None:
    if registered:
        assert signed_in.register().status_code == 200
    before = kept(server)
    server.later(601)
    # New tokens are not a new sign-in.
    renewed = signed_in.phone.refresh(signed_in.phone.kept["refresh_token"])
    signed_in.phone.kept |= renewed.json()
    signed_in.secret = secrets.token_bytes(32)
    refused = signed_in.register()
    assert (refused.status_code, standard_error(refused.json())["code"]) == (
        409,
        "step_up_reregister_refused",
    )
    assert kept(server) == before
    member = signed_in.phone.kept["member_id"]
    assert [
        (str(actor), reason, detail)
        for actor, reason, detail in server.rows(
            "SELECT actor_id, reason_code, detail FROM audit_event WHERE action = 'access.refused'"
        )
    ] == [(member, "step_up_reregister_refused", {"route": REGISTER, "method": "put"})]
    # Another code opens the way again.
    signed_in.phone.sign_in(MOBILE)
    assert signed_in.register().status_code == 200
    assert kept(server) == [signed_in.secret]


def test_the_times_are_those_of_the_settings(server: Server, signed_in: ConfirmingPhone) -> None:
    server.set("step_up_reregister_minutes", 5)
    server.set("step_up_challenge_seconds", 30)
    server.later(4 * 60)
    assert signed_in.register().status_code == 200
    proof = signed_in.proof("POST", PROBE, b"{}")
    server.later(31)
    late = signed_in.send("POST", PROBE, b"{}", headers=proof)
    assert late.json()["error"]["code"] == "step_up_expired"
    server.later(60)
    assert signed_in.register().json()["error"]["code"] == "step_up_reregister_refused"


def test_of_two_first_secrets_at_once_the_second_replaces_the_first(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    with psycopg.connect(server.database.admin) as admin, ThreadPoolExecutor(2) as threads:
        admin.execute("SELECT FROM device FOR NO KEY UPDATE")
        asked = [threads.submit(signed_in.register) for _ in range(2)]
        wait_for_a_lock(server, 2)
        admin.commit()
        assert [one.result().status_code for one in asked] == [200, 200]
    assert server.audited("stepup.registered", "stepup.replaced") == [
        ("stepup.registered", "ok", None),
        ("stepup.replaced", "ok", None),
    ]


def test_a_clock_that_was_set_back_makes_no_sign_in_new(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    server.later(-3600)
    assert signed_in.register().json()["error"]["code"] == "step_up_reregister_refused"
    assert kept(server) == [None]


def test_a_session_that_ended_before_its_body_came_registers_nothing(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    """Else a request that was slow would put the secret of the last sign-in in the place of the one
    that the next sign-in has brought, and the phone could confirm nothing any more.
    """
    old, newest = signed_in.secret, secrets.token_bytes(32)
    server.seen |= {base64.b64encode(old).decode(), old.hex(), newest.hex()}

    def slow() -> Iterator[bytes]:
        server.as_admin("UPDATE session SET ended_at = now(), end_reason = 'signed_in_again'")
        server.as_admin(
            "UPDATE device SET step_up_secret = %s, step_up_registered_at = now()", newest
        )
        yield b'{"secret":"' + base64.b64encode(old) + b'"}'

    refused = signed_in.send("PUT", REGISTER, slow())
    assert refused.json()["error"]["code"] == "step_up_reregister_refused"
    assert kept(server) == [newest]


WRONG_SECRETS: dict[str, tuple[object, str]] = {
    "31 bytes": (base64.b64encode(b"synthetic one, of 31 bytes only").decode(), "bad_secret"),
    "33 bytes": (base64.b64encode(b"synthetic one, of 33 bytes at all").decode(), "bad_secret"),
    "hexadecimal": ("0123456789abcdef" * 4, "bad_secret"),
    "base64 of an address": ("-_" + "A" * 41 + "=", "bad_secret"),
    "a space": ("A" * 20 + " " + "A" * 23 + "=", "bad_secret"),
    "no padding": ("A" * 43, "bad_secret"),
    "Kannada": ("ಅ" * 44, "bad_secret"),
    "empty": ("", "bad_secret"),
    "a number": (12, "invalid_request"),
    "null": (None, "invalid_request"),
}


@pytest.mark.parametrize(("sent", "code"), WRONG_SECRETS.values(), ids=WRONG_SECRETS)
def test_a_secret_of_another_form_is_refused_and_not_repeated(
    server: Server, signed_in: ConfirmingPhone, standard_error: ErrorBodyCheck,
    sent: object, code: str,
) -> None:  # fmt: skip
    client, token = server.client, signed_in.phone.kept["access_token"]
    headers = {"Authorization": f"Bearer {token}", "Idempotency-Key": "synthetic-key-1"}
    answer = client.put(REGISTER, json={"secret": sent}, headers=headers)
    assert (answer.status_code, standard_error(answer.json())["code"]) == (422, code)
    if isinstance(sent, str) and sent:
        assert sent not in answer.text
        server.seen.add(sent)
    assert kept(server) == [None]


def test_a_repeat_registers_nothing_again(server: Server, signed_in: ConfirmingPhone) -> None:
    first = signed_in.register("synthetic-key-1")
    server.later(900)
    again = signed_in.register("synthetic-key-1")
    assert (again.status_code, again.content) == (200, first.content)
    assert server.audited("stepup.registered", "stepup.replaced") == [
        ("stepup.registered", "ok", None)
    ]


def test_only_a_signed_in_member_comes_this_far(server: Server, signed_in: ConfirmingPhone) -> None:
    credential = signed_in.phone.kept["upload_credential"]
    body = {"secret": base64.b64encode(signed_in.secret).decode()}
    for headers in ({}, {"X-Upload-Credential": credential}, {"Authorization": credential}):
        given = {**headers, "Idempotency-Key": "synthetic-key-1"}
        for method, path in (("PUT", REGISTER), ("POST", CHALLENGE), ("POST", PROBE)):
            answer = server.client.request(method, path, json=body, headers=given)
            assert (answer.status_code, answer.json()["error"]["code"]) == (401, "sign_in_required")
    assert signed_in.send("POST", "/v1/signin/end").status_code == 204
    assert signed_in.register().status_code == 401
    assert signed_in.send("POST", CHALLENGE).status_code == 401
    assert kept(server) == [None]
    assert server.rows("SELECT id FROM step_up_challenge") == []


def test_a_challenge_needs_a_secret(server: Server, signed_in: ConfirmingPhone) -> None:
    answer = signed_in.send("POST", CHALLENGE)
    assert (answer.status_code, answer.json()["error"]["code"]) == (409, "step_up_not_registered")
    assert server.rows("SELECT id FROM step_up_challenge") == []


def test_a_challenge_is_new_each_time_and_the_same_for_a_repeat(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    signed_in.register()
    first = signed_in.challenge("synthetic-key-1")
    assert set(first) == {"challenge_id", "nonce", "expires_at"}
    assert signed_in.challenge("synthetic-key-1") == first
    second = signed_in.challenge()
    assert second["nonce"] != first["nonce"]
    assert second["challenge_id"] != first["challenge_id"]
    rows = server.rows("SELECT nonce, created_at, expires_at, used_at FROM step_up_challenge")
    assert {base64.b64decode(given["nonce"], validate=True) for given in (first, second)} == {
        nonce for nonce, *_ in rows
    }
    for nonce, created_at, expires_at, used_at in rows:
        assert (len(nonce), used_at) == (32, None)
        assert expires_at - created_at == timedelta(seconds=120)
    assert datetime.fromisoformat(first["expires_at"]) in {row[2] for row in rows}
    assert server.audited("stepup.registered", "stepup.failed", "access.refused") == [
        ("stepup.registered", "ok", None)
    ]


def test_a_phone_gets_twenty_challenges_in_an_hour(server: Server) -> None:
    server.with_roles("hobli_leader")  # Whose access token outlives the hour.
    for mobile in (MOBILE, ANOTHER):
        server.member(mobile)
    phone, another = (confirming_phone(server, mobile) for mobile in (MOBILE, ANOTHER))
    for _ in range(10):
        phone.challenge()
    server.later(600)
    for _ in range(10):  # One that was answered counts like the others.
        assert phone.confirm("POST", PROBE, b"{}").status_code == 200
    until_the_first_is_an_hour_old = (
        "SELECT ceil(extract(epoch FROM min(created_at) + interval '1 hour' - now()))"
        " FROM step_up_challenge"
    )
    [(most,)] = server.rows(until_the_first_is_an_hour_old)
    refused = phone.send("POST", CHALLENGE)
    [(least,)] = server.rows(until_the_first_is_an_hour_old)
    assert (refused.status_code, refused.json()["error"]["code"]) == (429, "too_many_challenges")
    assert least <= int(refused.headers["Retry-After"]) <= most <= 3000
    assert refused.json()["error"]["retry_after_seconds"] == int(refused.headers["Retry-After"])
    another.challenge()
    server.later(2900)
    assert phone.send("POST", CHALLENGE).status_code == 429
    server.later(101)
    phone.challenge()
    # No row ever goes, and each challenge counts those of its phone.
    indexes = server.rows(
        "SELECT indexdef FROM pg_indexes WHERE tablename = 'step_up_challenge'"
        " AND indexdef LIKE '%(device_id, created_at)'"
    )
    assert len(indexes) == 1


def test_a_sign_in_with_a_code_begins_the_limit_anew(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    """Whoever holds a stolen token can use the limit up. He loses it by the next sign-in, and the
    member must be able to act against him then, not an hour later.
    """
    server.set("step_up_challenges_per_hour", 2)
    signed_in.register()
    for _ in range(2):
        signed_in.challenge()
    assert signed_in.send("POST", CHALLENGE).status_code == 429
    # New tokens are not a new sign-in.
    renewed = signed_in.phone.refresh(signed_in.phone.kept["refresh_token"])
    signed_in.phone.kept |= renewed.json()
    assert signed_in.send("POST", CHALLENGE).status_code == 429
    server.later(31)  # Or no second code is sent.
    signed_in.phone.sign_in(MOBILE)
    for _ in range(2):
        signed_in.challenge()
    assert signed_in.send("POST", CHALLENGE).status_code == 429


def test_a_session_that_ended_before_its_body_came_gets_no_challenge(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    """Else whoever held many such requests back could use up the limit of the next sign-in."""
    signed_in.register()

    def slow() -> Iterator[bytes]:
        server.as_admin("UPDATE session SET ended_at = now(), end_reason = 'signed_out'")
        yield b" "

    refused = signed_in.send("POST", CHALLENGE, slow())
    assert (refused.status_code, refused.json()["error"]["code"]) == (409, "step_up_not_registered")
    assert server.rows("SELECT id FROM step_up_challenge") == []


def test_a_new_phone_has_a_limit_of_its_own(server: Server) -> None:
    server.set("step_up_challenges_per_hour", 1)
    server.member(MOBILE)
    phone = confirming_phone(server, MOBILE)
    phone.challenge()
    assert phone.send("POST", CHALLENGE).status_code == 429
    server.later(31)  # Or no second code is sent.
    confirming_phone(server, MOBILE).challenge()


def test_the_limit_is_exact_when_a_phone_asks_all_at_once(
    server: Server, signed_in: ConfirmingPhone
) -> None:
    signed_in.register()
    server.set("step_up_challenges_per_hour", 3)
    with ThreadPoolExecutor(8) as threads:
        asked = [threads.submit(signed_in.send, "POST", CHALLENGE) for _ in range(8)]
    assert sorted(one.result().status_code for one in asked) == [200] * 3 + [429] * 5
    assert server.rows("SELECT count(*) FROM step_up_challenge") == [(3,)]


def test_the_probe_is_not_on_live() -> None:
    live = load_settings({**STARTING_ENVIRONMENT, "ENVIRONMENT": "live"})
    app = create_app(live)
    assert TestClient(app).post(PROBE, json={}).status_code == 404
    assert {REGISTER, CHALLENGE, PROBE} & {*app.state.route_templates.values()} == {
        REGISTER,
        CHALLENGE,
    }
    with pytest.raises(RouteRefusedError, match="/v1/step-up/probe is for tests only"):
        create_app(live, extra=[probe_router])


def test_the_contract_names_the_two_headers(app: FastAPI) -> None:
    contract = app.openapi()["paths"]
    named = {one["name"]: one["required"] for one in contract[PROBE]["post"]["parameters"]}
    assert named["X-Step-Up-Challenge"] is True
    assert named["X-Step-Up-Proof"] is True
    assert "X-Step-Up-Proof" not in str(contract[CHALLENGE])


def test_the_stored_answer_goes_after_30_days_and_the_challenge_stays(
    server: Server, signed_in: ConfirmingPhone, engine: Engine
) -> None:
    signed_in.register()
    nonce = signed_in.challenge()["nonce"]
    holds_it = "SELECT count(*) FROM idempotency_key WHERE position(:nonce IN response::text) > 0"
    assert server.rows(holds_it, nonce=nonce) == [(1,)]
    server.as_admin("UPDATE idempotency_key SET created_at = created_at - interval '31 days'")
    server.later(31 * 86_400)
    with transaction(engine) as db:
        db.execute(text("SELECT * FROM prune_byproducts()"))
    assert server.rows(holds_it, nonce=nonce) == [(0,)]
    assert server.rows("SELECT count(*) FROM step_up_challenge") == [(1,)]
