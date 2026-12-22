"""Tokens that change on every use, and what a session's state answers."""

from typing import Any

import pytest
from sqlalchemy import event

from app.modules.signin.sessions import FIELD_ROLES
from tests.conftest import ErrorBodyCheck
from tests.signin.conftest import Phone, Server

MEMBER = "0912345678"
DAY = 86_400


@pytest.fixture
def phone(server: Server) -> Phone:
    server.member(MEMBER)
    phone = server.phone()
    phone.sign_in(MEMBER)
    return phone


def renewed(phone: Phone, token: str) -> dict[str, Any]:
    answer = phone.refresh(token)
    assert answer.status_code == 200, answer.text
    given: dict[str, Any] = answer.json()
    assert set(given) == {"access_token", "access_expires_in", "refresh_token", "server_time"}
    return given


def test_every_use_gives_new_tokens(server: Server, phone: Phone) -> None:
    first = phone.kept
    second = renewed(phone, first["refresh_token"])
    assert second["access_token"] != first["access_token"]
    assert second["refresh_token"] != first["refresh_token"]
    assert phone.me(second["access_token"]).status_code == 200
    # One access token at a time.
    assert phone.me(first["access_token"]).json()["error"]["code"] == "sign_in_required"
    third = renewed(phone, second["refresh_token"])
    assert phone.me(third["access_token"]).status_code == 200


@pytest.mark.parametrize("lost", [2, 3])
def test_lost_replies_end_nothing(server: Server, phone: Phone, lost: int) -> None:
    used = phone.kept["refresh_token"]
    for _ in range(lost):
        renewed(phone, used)
    arrived = renewed(phone, used)
    assert phone.me(arrived["access_token"]).status_code == 200
    assert renewed(phone, arrived["refresh_token"])
    assert server.audited("session.token_reuse") == []


@pytest.mark.parametrize("arrived", [0, 1, 2, 3])
def test_any_token_given_in_exchange_works(server: Server, phone: Phone, arrived: int) -> None:
    used = phone.kept["refresh_token"]
    given = [renewed(phone, used)["refresh_token"] for _ in range(4)]
    newest = renewed(phone, given[arrived])["refresh_token"]
    assert renewed(phone, newest)
    assert server.audited("session.token_reuse") == []


@pytest.mark.parametrize("retired", ["the one before", "one given beside it"])
def test_a_retired_token_ends_the_session(
    server: Server, phone: Phone, standard_error: ErrorBodyCheck, retired: str
) -> None:
    used = phone.kept["refresh_token"]
    beside, first_used = (renewed(phone, used)["refresh_token"] for _ in range(2))
    current = renewed(phone, first_used)
    answer = phone.refresh(used if retired == "the one before" else beside)
    assert answer.status_code == 401
    assert standard_error(answer.json())["code"] == "session_expired"
    for refused in (phone.me(current["access_token"]), phone.refresh(current["refresh_token"])):
        assert refused.json()["error"]["code"] == "session_expired"
    assert server.audited("session.token_reuse") == [("session.token_reuse", "refused", None)]
    assert server.rows("SELECT end_reason FROM session") == [("token_reuse",)]
    # The phone signs in again and goes on.
    server.later(30)
    phone.sign_in(MEMBER, has_upload_credential=True)
    assert phone.me(phone.kept["access_token"]).status_code == 200


def test_more_lost_replies_than_are_kept(server: Server, phone: Phone) -> None:
    server.set("refresh_pending_max", 3)
    used = phone.kept["refresh_token"]
    given = [renewed(phone, used)["refresh_token"] for _ in range(5)]
    assert server.rows("SELECT cardinality(refresh_pending) FROM session") == [(3,)]
    # Nobody knows the two oldest any more. They get in nowhere, and end nothing.
    assert phone.refresh(given[0]).status_code == 401
    assert renewed(phone, given[4])


def test_twenty_retired_tokens_are_remembered(server: Server, phone: Phone) -> None:
    token = phone.kept["refresh_token"]
    for _ in range(30):
        token = renewed(phone, token)["refresh_token"]
    assert server.rows("SELECT cardinality(refresh_retired) FROM session") == [(20,)]
    assert renewed(phone, token)


@pytest.mark.parametrize("token", ["ccr_", "ccr_unknown", "", "x" * 100])
def test_an_unknown_token(server: Server, token: str) -> None:
    answer = server.phone().refresh(token)
    assert (answer.status_code, answer.json()["error"]["code"]) == (401, "session_expired")


STATES = {
    "member_switched_off": (403, "UPDATE member SET state = 'switched_off'"),
    "frozen": (403, "UPDATE member SET frozen = true"),
    "phone_replaced": (403, "UPDATE device SET binding_state = 'replaced'"),
    "phone_lost": (403, "UPDATE device SET binding_state = 'lost'"),
    "session_expired": (401, "UPDATE session SET ended_at = now(), end_reason = 'signed_out'"),
}


@pytest.mark.parametrize("state", STATES)
def test_the_five_state_answers(
    server: Server, phone: Phone, standard_error: ErrorBodyCheck, state: str
) -> None:
    status, change = STATES[state]
    server.as_admin(change)
    tokens = phone.kept
    for answer in (phone.me(tokens["access_token"]), phone.refresh(tokens["refresh_token"])):
        assert answer.status_code == status
        assert standard_error(answer.json())["code"] == state


@pytest.mark.parametrize("state", list(STATES)[:4])
def test_a_state_is_told_before_the_end_of_the_session(
    server: Server, phone: Phone, state: str
) -> None:
    for name in (state, "session_expired"):
        server.as_admin(STATES[name][1])
    server.later(DAY)
    assert phone.me(phone.kept["access_token"]).json()["error"]["code"] == state


@pytest.mark.parametrize(
    "ends",
    [
        "UPDATE session SET refresh_last_used_at = now() - interval '30 days'",
        "UPDATE session SET absolute_expires_at = now()",
    ],
)
def test_a_session_that_ran_out(server: Server, phone: Phone, ends: str) -> None:
    server.as_admin(ends)
    tokens = phone.kept
    for answer in (phone.me(tokens["access_token"]), phone.refresh(tokens["refresh_token"])):
        assert answer.json()["error"]["code"] == "session_expired"


def test_an_idle_session_lives_almost_thirty_days(server: Server, phone: Phone) -> None:
    server.later(30 * DAY - 60)
    assert phone.me(phone.kept["access_token"]).json()["error"]["code"] == "sign_in_required"
    assert renewed(phone, phone.kept["refresh_token"])


@pytest.mark.parametrize(
    "header",
    ["", "Bearer", "Bearer ", "Basic {token}", "{token}", "Bearer {token}x", "Bearer {upload}"],
)
def test_a_member_route_wants_the_access_token(server: Server, phone: Phone, header: str) -> None:
    said = header.format(token=phone.kept["access_token"], upload=phone.kept["upload_credential"])
    answer = server.client.get("/v1/test/me", headers={"Authorization": said})
    assert (answer.status_code, answer.json()["error"]["code"]) == (401, "sign_in_required")


def test_neither_secret_stands_in_for_the_other(phone: Phone) -> None:
    kept = phone.kept
    assert phone.me(kept["refresh_token"]).status_code == 401
    assert phone.me(kept["upload_credential"]).status_code == 401
    assert phone.refresh(kept["access_token"]).status_code == 401
    assert phone.refresh(kept["upload_credential"]).status_code == 401


def test_a_member_route_costs_one_query(server: Server, phone: Phone) -> None:
    asked: list[str] = []
    event.listen(
        server.app.state.engine, "before_cursor_execute",
        lambda _connection, _cursor, statement, *_rest: asked.append(statement),
    )  # fmt: skip
    answer = phone.me(phone.kept["access_token"])
    assert answer.json()["member_id"] == str(server.rows("SELECT id FROM member")[0][0])
    assert len(asked) == 1


@pytest.mark.parametrize(
    ("roles", "minutes"),
    [
        (["sanchalaka"], 720),
        (["hobli_leader"], 720),
        (["taluk_leader"], 60),
        (["sanchalaka", "taluk_leader"], 60),
        ([], 60),
    ],
)
def test_the_life_of_an_access_token_goes_by_role(
    server: Server, roles: list[str], minutes: int
) -> None:
    server.member(MEMBER)
    server.with_roles(*roles)
    phone = server.phone()
    given = phone.sign_in(MEMBER)
    assert given["access_expires_in"] == minutes * 60
    server.later(minutes * 60 - 5)
    assert phone.me(given["access_token"]).status_code == 200
    server.later(5)
    assert phone.me(given["access_token"]).json()["error"]["code"] == "sign_in_required"
    assert renewed(phone, given["refresh_token"])["access_expires_in"] == minutes * 60


def test_a_new_role_counts_from_the_next_renewal(server: Server, phone: Phone) -> None:
    server.with_roles(*FIELD_ROLES)
    assert renewed(phone, phone.kept["refresh_token"])["access_expires_in"] == 720 * 60


def test_signing_out(server: Server, phone: Phone) -> None:
    bearer = {"Authorization": f"Bearer {phone.kept['access_token']}"}
    answer = phone.post("end", None, **bearer)
    assert (answer.status_code, answer.content) == (204, b"")
    again = phone.post("end", None, **bearer)
    assert (again.status_code, again.json()["error"]["code"]) == (401, "session_expired")
    assert phone.refresh(phone.kept["refresh_token"]).status_code == 401
    assert server.audited("session.ended") == [("session.ended", "ok", "signed_out")]
    ((actor, device),) = server.rows(
        "SELECT actor_id, device_id FROM audit_event WHERE action = 'session.ended'"
    )
    assert (str(actor), str(device)) == (phone.kept["member_id"], phone.kept["device_id"])
    # The upload credential is not touched.
    assert server.rows("SELECT upload_credential_hash IS NOT NULL FROM device") == [(True,)]
