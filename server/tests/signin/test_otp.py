"""Asking for a code and using it."""

import hashlib
import time
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from statistics import mean

import pytest

from tests.conftest import ErrorBodyCheck
from tests.signin.conftest import Server

MEMBER = "0912345678"


def test_a_member_signs_in(server: Server) -> None:
    member_id = server.member(MEMBER, "en")
    phone = server.phone()
    asked = phone.ask(MEMBER)
    assert (asked.status_code, asked.json()) == (
        202,
        {"resend_after_seconds": 30, "expires_in_seconds": 300},
    )
    ((mobile, message),) = server.sms.sent
    assert (mobile, message.language) == (MEMBER, "en")
    answer = phone.verify(MEMBER, language="kn")
    assert answer.status_code == 200
    given = answer.json()
    assert set(given) == {
        "member_id", "name", "device_id", "device_code", "access_token", "access_expires_in",
        "refresh_token", "upload_credential", "first_on_this_phone", "server_time",
    }  # fmt: skip
    assert given["member_id"] == str(member_id)
    assert given["name"] == "Synthetika Udaharane"
    assert given["first_on_this_phone"] is True
    assert given["access_expires_in"] == 3600
    assert phone.me(given["access_token"]).json()["device_id"] == given["device_id"]
    assert server.rows("SELECT language FROM member") == [("kn",)]
    assert server.rows("SELECT platform, os_version, model, app_version FROM device") == [
        ("android", "14", "Synthetic One", "1.4.2")
    ]
    assert server.audited() == [
        ("otp.sent", "ok", None),
        ("device.bound", "ok", None),
        ("device.credential_issued", "ok", None),
        ("session.started", "ok", None),
    ]


def test_nobody_else_gets_a_code_and_all_get_one_answer(server: Server) -> None:
    server.member("0911111111")
    server.member("0922222222")
    server.as_admin("UPDATE member SET state = 'switched_off' WHERE mobile = '0911111111'")
    server.as_admin("UPDATE member SET frozen = true WHERE mobile = '0922222222'")
    bodies = []
    for mobile in ("0900000000", "0911111111", "0922222222"):
        for answer in (server.phone().ask(mobile), server.phone().verify(mobile, "123456")):
            assert answer.status_code == 403
            assert "Retry-After" not in answer.headers
            body = answer.json()
            assert body["error"].pop("request_id")
            bodies.append(body)
    assert all(body == bodies[0] for body in bodies)
    assert bodies[0]["error"]["code"] == "not_invited"
    assert server.sms.sent == []
    assert server.rows("SELECT * FROM otp_code") == []
    assert (
        server.audited()
        == [
            ("otp.refused", "refused", "not_invited"),
            ("otp.failed", "refused", "not_invited"),
        ]
        * 3
    )


def test_the_time_of_an_answer_tells_nothing(server: Server) -> None:
    runs, floor = 50, 0.15
    server.set("otp_answer_floor_ms", int(floor * 1000))
    server.set("otp_numbers_per_address_hour", 1000)
    server.set("otp_sends_per_address_hour", 1000)
    server.member("0911111111")
    server.member("0922222222")
    server.as_admin("UPDATE member SET state = 'switched_off' WHERE mobile = '0911111111'")
    server.as_admin("UPDATE member SET frozen = true WHERE mobile = '0922222222'")
    for number in range(runs):
        server.member(f"08{number:08}")
    kinds: dict[str, Callable[[int], str]] = {
        "member": lambda run: f"08{run:08}",
        "stranger": lambda run: f"07{run:08}",
        "switched off": lambda _run: "0911111111",
        "locked": lambda _run: "0922222222",
    }

    def times(number: Callable[[int], str]) -> list[float]:
        taken = []
        for run in range(runs):
            started = time.perf_counter()
            server.phone().ask(number(run))
            taken.append(time.perf_counter() - started)
        return taken

    with ThreadPoolExecutor(len(kinds)) as pool:
        measured = dict(zip(kinds, pool.map(times, kinds.values()), strict=True))
    assert min(min(taken) for taken in measured.values()) >= floor
    means = [mean(taken) for taken in measured.values()]
    assert max(means) - min(means) < 0.05
    assert len(server.sms.sent) == runs


def test_five_tries(server: Server, standard_error: ErrorBodyCheck) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.ask(MEMBER)
    right = server.sms.code(MEMBER)
    wrong = f"{(int(right) + 1) % 10**6:06}"
    left = []
    for _ in range(5):
        answer = phone.verify(MEMBER, wrong)
        assert answer.status_code == 422
        error = standard_error(answer.json())
        assert error["code"] == "code_wrong"
        left.append(error["params"]["tries_left"])
    assert left == [4, 3, 2, 1, 0]
    for code in (wrong, right):
        answer = phone.verify(MEMBER, code)
        assert standard_error(answer.json())["code"] == "code_exhausted"
    assert server.rows("SELECT state, tries_used FROM otp_code") == [("exhausted", 5)]
    assert server.rows("SELECT * FROM session") == []
    assert server.audited("otp.failed") == [
        *[("otp.failed", "refused", "code_wrong")] * 5,
        *[("otp.failed", "refused", "code_exhausted")] * 2,
    ]


def test_a_right_code_after_wrong_ones(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.ask(MEMBER)
    wrong = f"{(int(server.sms.code(MEMBER)) + 1) % 10**6:06}"
    for _ in range(4):
        phone.verify(MEMBER, wrong)
    assert phone.verify(MEMBER).status_code == 200


@pytest.mark.parametrize(("seconds", "status"), [(295, 200), (300, 422)])
def test_a_code_lives_five_minutes(server: Server, seconds: int, status: int) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.ask(MEMBER)
    server.later(seconds)
    answer = phone.verify(MEMBER)
    assert answer.status_code == status
    if status == 422:
        assert answer.json()["error"]["code"] == "code_expired"


def test_a_code_works_once(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.sign_in(MEMBER)
    for other in (phone, server.phone()):
        answer = other.verify(MEMBER)
        assert (answer.status_code, answer.json()["error"]["code"]) == (422, "code_used")
    assert phone.me(phone.kept["access_token"]).status_code == 200


def test_a_new_code_cancels_the_old_one(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.ask(MEMBER)
    old = server.sms.code(MEMBER)
    server.later(30)
    while phone.ask(MEMBER).status_code == 202 and server.sms.code(MEMBER) == old:
        server.later(60)  # One time in a million the new code is the old one.
    assert phone.verify(MEMBER, old).json()["error"]["code"] == "code_wrong"
    assert phone.verify(MEMBER).status_code == 200


def test_without_a_code_there_is_nothing_to_use(server: Server) -> None:
    server.member(MEMBER)
    assert server.phone().verify(MEMBER, "123456").json()["error"]["code"] == "code_expired"


def test_a_repeated_request_sends_one_sms(server: Server) -> None:
    server.member(MEMBER)
    phone, key = server.phone(), str(uuid.uuid4())
    answers = [phone.ask(MEMBER, key) for _ in range(3)]
    assert {(answer.status_code, answer.text) for answer in answers} == {(202, answers[0].text)}
    assert len(server.sms.sent) == 1


def test_what_is_kept_to_know_a_repeat_does_not_give_the_number_away(server: Server) -> None:
    """The number is all there is in the request: whoever reads a plain hash tries them all."""
    server.member(MEMBER)
    asked = server.phone().ask(MEMBER).request
    rows = server.rows("SELECT request_hash FROM idempotency_key")
    guesses = (
        asked.content,
        b"?\n" + asked.content,
        f"{asked.url.path}?\n".encode() + asked.content,
    )
    assert len(rows) == 1
    assert rows[0][0] not in [hashlib.sha256(guess).hexdigest() for guess in guesses]


def test_two_requests_at_once_send_one_sms(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda _: phone.ask(MEMBER), range(8)))
    assert sorted(answer.status_code for answer in answers) == [202] + [429] * 7
    assert len(server.sms.sent) == 1


def test_a_repeated_verify_gets_new_secrets_for_the_same_sign_in(server: Server) -> None:
    server.member(MEMBER)
    phone, key = server.phone(), str(uuid.uuid4())
    phone.ask(MEMBER)
    first, second = (phone.verify(MEMBER, key=key).json() for _ in range(2))
    for same in ("member_id", "device_id", "device_code", "first_on_this_phone"):
        assert first[same] == second[same]
    assert second["first_on_this_phone"] is True
    for new in ("access_token", "refresh_token", "upload_credential"):
        assert first[new] != second[new]
    assert phone.me(first["access_token"]).status_code == 401
    assert phone.refresh(first["refresh_token"]).json()["error"]["code"] == "session_expired"
    assert phone.me(second["access_token"]).status_code == 200
    assert phone.refresh(second["refresh_token"]).status_code == 200
    # The same key from another phone, or long after, is not a repeat.
    assert server.phone().verify(MEMBER, key=key).json()["error"]["code"] == "code_used"
    server.later(300)
    assert phone.verify(MEMBER, key=key).json()["error"]["code"] == "code_used"


def test_verifies_at_the_same_moment_leave_one_session(server: Server) -> None:
    server.member(MEMBER)
    phone, key = server.phone(), str(uuid.uuid4())
    phone.ask(MEMBER)
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(lambda _: phone.verify(MEMBER, key=key), range(6)))
    assert [answer.status_code for answer in answers] == [200] * 6
    assert server.rows("SELECT count(*) FROM session WHERE ended_at IS NULL") == [(1,)]
    assert server.rows("SELECT count(*) FROM device") == [(1,)]
    works = [phone.me(answer.json()["access_token"]).status_code for answer in answers]
    assert sorted(works) == [200] + [401] * 5


@pytest.mark.parametrize("reason", ["provider_out_of_reach", "provider_refused"])
def test_a_provider_that_fails(server: Server, standard_error: ErrorBodyCheck, reason: str) -> None:
    server.member(MEMBER)
    server.sms.fails = reason
    phone = server.phone()
    answer = phone.ask(MEMBER)
    assert answer.status_code == 503
    error = standard_error(answer.json())
    assert (error["code"], error["retry_after_seconds"]) == ("try_later", 30)
    assert server.rows("SELECT state FROM otp_code") == [("cancelled",)]
    assert server.audited() == [("otp.sent", "failed", reason)]
    server.sms.fails = None
    server.later(30)
    phone.sign_in(MEMBER)


@pytest.mark.parametrize(
    "wrong",
    [
        {"mobile": "912345678"},
        {"mobile": "+910912345678"},
        {"mobile": "೦೯೧೨೩೪೫೬೭೮"},
        {"mobile": 912345678},
        {"mobile": MEMBER, "name": "x"},
        {},
    ],
)
def test_a_request_of_the_wrong_form(
    server: Server, standard_error: ErrorBodyCheck, wrong: dict[str, object]
) -> None:
    answer = server.phone().post("otp/request", wrong)
    assert answer.status_code == 422
    assert standard_error(answer.json())["code"] == "invalid_request"
    assert server.rows("SELECT * FROM otp_code") == []


@pytest.mark.parametrize("header", ["X-Install-Id", "Idempotency-Key"])
def test_the_headers_of_a_phone_are_needed(server: Server, header: str) -> None:
    server.member(MEMBER)
    phone = server.phone(headers={header: "?"})
    assert phone.ask(MEMBER).status_code in {400, 422}
    assert phone.verify(MEMBER, "123456").status_code == 422
    assert server.sms.sent == []


def test_no_secret_is_stored_in_the_clear(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    given = phone.sign_in(MEMBER)
    renewed = phone.refresh(given["refresh_token"]).json()
    secrets = [
        server.sms.code(MEMBER), given["access_token"], given["refresh_token"],
        given["upload_credential"], renewed["access_token"], renewed["refresh_token"],
    ]  # fmt: skip
    stored = ""
    for table in ("otp_code", "session", "device", "idempotency_key", "audit_event"):
        for row in server.rows(f"SELECT to_jsonb(t) - 'created_at' - 'at' FROM {table} t"):
            stored += str(row)
    assert [secret for secret in secrets if f"'{secret}" in stored] == []
