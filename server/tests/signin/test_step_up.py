"""A risky request needs a fresh proof that fits it, and every way to do without is closed (S19).

What the guarded routes here do is one row of ``job``, which the tests count.
"""

import base64
import gzip
import hmac
import threading
import uuid
from collections.abc import Callable, Iterator
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import httpx2
import psycopg
import pytest
from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.core.routes import Db, declare, gated_router
from app.core.stepup import StepUp
from tests.db.test_refusals import refusal
from tests.signin.confirming import PROBE, ConfirmingPhone, confirming_phone, wait_for_a_lock
from tests.signin.conftest import Server, router

NOTHING = "A fixture of the tests."
MOBILE, ANOTHER = "0912345678", "0912345679"
PATH = "/v1/test/stop/one"
BODY = b'{"kind":"synthetic","count":3}'
KEY = "synthetic-key-1"

guarded = gated_router("/test", "test")
running, go_on = threading.Event(), threading.Event()


class Done(BaseModel):
    place: str


class Counted(BaseModel):
    count: int


def _do(db: Session, place: str) -> Done:
    db.execute(text("INSERT INTO job (kind) VALUES (:place)"), {"place": place})
    if place == "slow":
        running.set()
        assert go_on.wait(10)
    if place == "refused":
        raise ApiError("not_found")
    if place == "refused-and-kept":
        raise ApiError("not_found", keeps_work=True)
    if place == "broken":
        raise RuntimeError
    return Done(place=place)


@guarded.post("/stop/{place}")
@declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
def stop(place: str, db: Db, _answered: StepUp) -> Done:
    return _do(db, place)


@guarded.put("/stop/{place}")
@declare("member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True)
def stop_otherwise(place: str, db: Db, _answered: StepUp) -> Done:
    return _do(db, place)


@guarded.post("/count")
@declare(
    "member", write=True, repeat="key", no_audit_reason=NOTHING, step_up=True, largest_body=1000
)
def count(counted: Counted, db: Db, _answered: StepUp) -> Done:
    return _do(db, f"counted-{counted.count}")


@pytest.fixture
def routers() -> list[APIRouter]:
    return [router, guarded]


@pytest.fixture
def phone(server: Server) -> Iterator[ConfirmingPhone]:
    server.member(MOBILE)
    running.clear()
    go_on.clear()
    yield confirming_phone(server, MOBILE)
    go_on.set()


def said(answer: httpx2.Response) -> tuple[int, str | None]:
    """The status, and the code of an error."""
    return answer.status_code, answer.json().get("error", {}).get("code")


def done(server: Server) -> list[str]:
    return [kind for (kind,) in server.rows("SELECT kind FROM job ORDER BY id")]


def results(server: Server) -> list[str | None]:
    """What became of each challenge, in the order in which they were given."""
    rows = server.rows("SELECT result FROM step_up_challenge ORDER BY created_at")
    return [result for (result,) in rows]


def failures(server: Server) -> list[str]:
    return [reason for _, _, reason in server.audited("stepup.failed")]


def named(server: Server) -> list[str | None]:
    """The challenge that the trail names for each failure."""
    rows = server.rows(
        "SELECT subject_type, subject_id FROM audit_event"
        " WHERE action = 'stepup.failed' ORDER BY id"
    )
    assert {kind for kind, subject in rows if subject} <= {"step_up_challenge"}
    return [None if subject is None else str(subject) for _, subject in rows]


def test_a_good_proof_works_once(server: Server, phone: ConfirmingPhone) -> None:
    proof = phone.proof("POST", PATH, BODY)
    assert phone.send("POST", PATH, BODY, headers=proof).json() == {"place": "one"}
    assert results(server) == ["accepted"]
    assert failures(server) == []
    for seconds in (0, 200):
        server.later(seconds)  # Of a used one nobody asks how old it is.
        again = phone.send("POST", PATH, BODY, headers=proof)
        assert said(again) == (403, "step_up_replayed")
    assert done(server) == ["one"]
    assert results(server) == ["accepted"]
    assert failures(server) == ["step_up_replayed"] * 2
    assert named(server) == [proof["X-Step-Up-Challenge"]] * 2


# The proof is made for POST, PATH and BODY.
OTHER_REQUESTS = {
    "another value": ("POST", PATH, b'{"kind":"synthetic","count":4}'),
    "a value twice": ("POST", PATH, b'{"kind":"synthetic","count":3,"count":4}'),
    "one space more": ("POST", PATH, b'{"kind": "synthetic","count":3}'),
    "another order": ("POST", PATH, b'{"count":3,"kind":"synthetic"}'),
    "a line feed": ("POST", PATH, BODY + b"\n"),
    "no body": ("POST", PATH, b""),
    "another ID": ("POST", "/v1/test/stop/another", BODY),
    "another route": ("POST", "/v1/test/count", BODY),
    "another method": ("PUT", PATH, BODY),
}


@pytest.mark.parametrize(("method", "path", "body"), OTHER_REQUESTS.values(), ids=OTHER_REQUESTS)
def test_a_proof_fits_one_request_only(
    server: Server, phone: ConfirmingPhone, method: str, path: str, body: bytes
) -> None:
    proof = phone.proof("POST", PATH, BODY)
    refused = phone.send(method, path, body, key=KEY, headers=proof)
    assert said(refused) == (403, "step_up_invalid")
    assert done(server) == []
    assert results(server) == ["invalid"]
    member, device = (phone.phone.kept[name] for name in ("member_id", "device_id"))
    route = "/v1/test/count" if path.endswith("count") else "/v1/test/stop/{place}"
    assert [
        (str(actor), str(on), str(subject), *rest)
        for actor, on, subject, *rest in server.rows(
            "SELECT actor_id, device_id, subject_id, subject_type, outcome, reason_code, detail"
            " FROM audit_event WHERE action = 'stepup.failed'"
        )
    ] == [(member, device, proof["X-Step-Up-Challenge"], "step_up_challenge", "refused",
           "step_up_invalid", {"route": route, "method": method.lower()})]  # fmt: skip
    # The attempt used the challenge up: the request that the proof was made for comes too late.
    assert said(phone.send("POST", PATH, BODY, headers=proof)) == (403, "step_up_replayed")
    # The refusal is not stored as the answer to this key, so the next try is a fresh one.
    if path != "/v1/test/count":
        assert phone.confirm(method, path, body, key=KEY).status_code == 200
        assert len(done(server)) == 1


def test_a_proof_covers_a_long_body_to_its_end(server: Server, phone: ConfirmingPhone) -> None:
    body = b'{"kind":"' + b"a" * 5000 + b'"}'
    other = body.replace(b'a"}', b'b"}')
    proof = phone.proof("POST", PATH, body)
    assert said(phone.send("POST", PATH, other, headers=proof)) == (403, "step_up_invalid")
    assert phone.confirm("POST", PATH, body).status_code == 200


def test_a_proof_answers_one_challenge_only(server: Server, phone: ConfirmingPhone) -> None:
    first = phone.proof("POST", PATH, BODY)
    other = phone.challenge()["challenge_id"]
    mixed = {**first, "X-Step-Up-Challenge": other}
    assert said(phone.send("POST", PATH, BODY, headers=mixed)) == (403, "step_up_invalid")
    assert results(server) == [None, "invalid"]
    assert phone.send("POST", PATH, BODY, headers=first).status_code == 200


def test_the_path_is_proved_as_it_is_sent(server: Server, phone: ConfirmingPhone) -> None:
    sent, read = "/v1/test/stop/%E0%B2%85%20one", "/v1/test/stop/ಅ one"
    proof = phone.proof("POST", read, BODY)
    assert said(phone.send("POST", sent, BODY, headers=proof)) == (403, "step_up_invalid")
    assert phone.confirm("POST", sent, BODY).json() == {"place": "ಅ one"}
    # Up to the question mark. No route that asks for a proof reads what stands behind it.
    asked = f"{PATH}?place=two"
    refused = phone.send("POST", asked, BODY, headers=phone.proof("POST", asked, BODY))
    assert said(refused) == (403, "step_up_invalid")
    proof = phone.proof("POST", PATH, BODY)
    assert phone.send("POST", asked, BODY, headers=proof).json() == {"place": "one"}
    assert done(server) == ["ಅ one", "one"]


# A slow machine adds its own seconds to the first. That the two minutes are exact is seen in the
# rows, in test_step_up_setup.py.
@pytest.mark.parametrize(
    ("seconds", "code"),
    [(100, None), (121, "step_up_expired"), (-3600, "step_up_expired")],
    ids=["in time", "too late", "the clock was set back"],
)
def test_a_challenge_lives_two_minutes(
    server: Server, phone: ConfirmingPhone, seconds: int, code: str | None
) -> None:
    proof = phone.proof("POST", PATH, BODY)
    server.later(seconds)
    if seconds < 0:
        # The access token is as old as the rest, and still good.
        server.as_admin("UPDATE session SET created_at = now()")
    answer = phone.send("POST", PATH, BODY, headers=proof)
    assert said(answer) == ((200, None) if code is None else (403, code))
    assert done(server) == (["one"] if code is None else [])
    assert results(server) == ["accepted" if code is None else "expired"]
    [(age,)] = server.rows("SELECT extract(epoch FROM used_at - created_at) FROM step_up_challenge")
    assert seconds <= age < seconds + 60
    if code is not None:
        # It does not come to life again when the clock is.
        server.later(60 - seconds)
        assert said(phone.send("POST", PATH, BODY, headers=proof)) == (403, "step_up_replayed")
        assert failures(server) == [code, "step_up_replayed"]


@pytest.mark.parametrize(
    "sent",
    [
        lambda _: {},
        lambda proof: {"X-Step-Up-Challenge": proof["X-Step-Up-Challenge"]},
        lambda proof: {"X-Step-Up-Proof": proof["X-Step-Up-Proof"]},
        lambda proof: {**proof, "X-Step-Up-Challenge": ""},
        lambda proof: {**proof, "X-Step-Up-Proof": ""},
    ],
    ids=["neither", "no proof", "no challenge", "an empty challenge", "an empty proof"],
)
def test_a_request_without_both_headers_is_told_to_confirm(
    server: Server, phone: ConfirmingPhone, sent: Callable[[dict[str, str]], dict[str, str]]
) -> None:
    proof = phone.proof("POST", PATH, BODY)
    refused = phone.send("POST", PATH, BODY, headers=sent(proof))
    assert said(refused) == (403, "step_up_required")
    assert (done(server), failures(server)) == ([], ["step_up_required"])
    # Nothing was proved, so nothing is used up.
    assert phone.send("POST", PATH, BODY, headers=proof).status_code == 200


@pytest.mark.parametrize(
    ("body", "key", "expected"),
    [
        (b'{"count":3}', "short", (400, "repeat_key_required")),
        (b'{"count":', KEY, (422, "invalid_request")),
        (b'{"count":3}'.ljust(1001), KEY, (413, "too_large")),
    ],
    ids=["no good repeat key", "no JSON", "too large"],
)
def test_what_is_refused_before_the_proof_is_looked_at_uses_nothing_up(
    server: Server, phone: ConfirmingPhone, body: bytes, key: str, expected: tuple[int, str]
) -> None:
    proof = phone.proof("POST", "/v1/test/count", body)
    assert said(phone.send("POST", "/v1/test/count", body, key=key, headers=proof)) == expected
    assert (done(server), results(server), failures(server)) == ([], [None], [])


def _with_another_end(proof: str) -> str:
    return proof[:-4] + ("AAA=" if proof[-4:] != "AAA=" else "AAE=")


WRONG_VALUES: dict[str, Callable[[dict[str, str]], dict[str, Any]]] = {
    "no ID": lambda _: {"X-Step-Up-Challenge": "synthetic"},
    "an ID that nobody was given": lambda _: {"X-Step-Up-Challenge": str(uuid.uuid4())},
    "a short proof": lambda _: {"X-Step-Up-Proof": "AAAA"},
    "without its padding": lambda sent: {"X-Step-Up-Proof": sent["X-Step-Up-Proof"][:-1]},
    "with more padding": lambda sent: {"X-Step-Up-Proof": sent["X-Step-Up-Proof"] + "="},
    "another end": lambda sent: {"X-Step-Up-Proof": _with_another_end(sent["X-Step-Up-Proof"])},
    "capitals and small letters": lambda sent: {
        "X-Step-Up-Proof": sent["X-Step-Up-Proof"].swapcase()
    },
    "beyond ASCII": lambda _: {"X-Step-Up-Proof": b"\xe0\xb2\x85" * 14 + b"=="},
    "the words of the challenge": lambda sent: {"X-Step-Up-Proof": sent["X-Step-Up-Challenge"]},
}


@pytest.mark.parametrize("wrong", WRONG_VALUES.values(), ids=WRONG_VALUES)
def test_a_value_of_another_form_is_refused(
    server: Server,
    phone: ConfirmingPhone,
    wrong: Callable[[dict[str, str]], dict[str, Any]],
) -> None:
    proof = phone.proof("POST", PATH, BODY)
    refused = phone.send("POST", PATH, BODY, headers={**proof, **wrong(proof)})
    assert said(refused) == (403, "step_up_invalid")
    assert (done(server), failures(server)) == ([], ["step_up_invalid"])


def test_the_time_of_a_refusal_does_not_tell_how_much_of_a_proof_was_right(
    server: Server, phone: ConfirmingPhone, monkeypatch: pytest.MonkeyPatch
) -> None:
    compared: list[tuple[bytes, bytes]] = []

    def compare_digest(given: bytes, expected: bytes) -> bool:
        compared.append((given, expected))
        return given == expected

    proof = phone.proof("POST", PATH, BODY)
    monkeypatch.setattr(hmac, "compare_digest", compare_digest)
    assert phone.send("POST", PATH, BODY, headers=proof).status_code == 200
    # The whole of both, by the one function that takes as long for every pair.
    whole = proof["X-Step-Up-Proof"].encode()
    assert compared == [(whole, whole)]


def test_a_challenge_is_for_one_member_on_one_phone(server: Server, phone: ConfirmingPhone) -> None:
    server.member(ANOTHER)
    another = confirming_phone(server, ANOTHER)
    challenge = phone.challenge()
    # With his own secret, and with the one of the phone that was asked.
    for secret in (another.secret, phone.secret):
        proof = another.proof("POST", PATH, BODY, challenge=challenge, secret=secret)
        assert said(another.send("POST", PATH, BODY, headers=proof)) == (403, "step_up_invalid")
    # He cannot use up what is not his, and the trail names no challenge of somebody else.
    assert results(server) == [None]
    assert named(server) == [None, None]

    # Not even on the phone that was asked: this challenge was given to another member on it.
    given = phone.challenge()
    server.as_admin(
        "SET session_replication_role = replica; UPDATE step_up_challenge"
        f" SET member_id = '{another.phone.kept['member_id']}' WHERE id = '{given['challenge_id']}'"
    )
    proof = phone.proof("POST", PATH, BODY, challenge=given)
    assert said(phone.send("POST", PATH, BODY, headers=proof)) == (403, "step_up_invalid")

    # The same member on a new phone.
    first = phone.proof("POST", PATH, BODY, challenge=challenge)
    server.later(31)  # Or no second code is sent. The challenge is still good.
    next_phone = confirming_phone(server, MOBILE)
    for secret in (next_phone.secret, phone.secret):
        proof = next_phone.proof("POST", PATH, BODY, challenge=challenge, secret=secret)
        assert said(next_phone.send("POST", PATH, BODY, headers=proof)) == (403, "step_up_invalid")
    # And the old phone may do nothing any more.
    assert said(phone.send("POST", PATH, BODY, headers=first)) == (403, "phone_replaced")
    assert (done(server), results(server)) == ([], [None, None])
    assert failures(server) == ["step_up_invalid"] * 5


def _sign_out(phone: ConfirmingPhone) -> None:
    assert phone.send("POST", "/v1/signin/end").status_code == 204


@pytest.mark.parametrize(
    ("happened", "expected"),
    [
        (_sign_out, (401, "session_expired")),
        (
            lambda phone: phone.server.as_admin("UPDATE device SET binding_state = 'lost'"),
            (403, "phone_lost"),
        ),
        (
            lambda phone: phone.server.as_admin("UPDATE member SET state = 'switched_off'"),
            (403, "member_switched_off"),
        ),
    ],
    ids=["signed out", "phone lost", "switched off"],
)
def test_a_proof_is_worth_nothing_once_the_phone_is_out(
    server: Server,
    phone: ConfirmingPhone,
    happened: Callable[[ConfirmingPhone], object],
    expected: tuple[int, str],
) -> None:
    proof = phone.proof("POST", PATH, BODY)
    happened(phone)
    assert said(phone.send("POST", PATH, BODY, headers=proof)) == expected
    assert (done(server), results(server)) == ([], [None])


def test_a_proof_is_worth_nothing_once_the_session_is_over_before_its_body_came(
    server: Server, phone: ConfirmingPhone
) -> None:
    """The caller is looked at before the body, which may be a minute on the way. Whoever is
    switched off, or reported his phone lost, has a session that is over.
    """
    proof = phone.proof("POST", PATH, BODY)

    def kept_back() -> Iterator[bytes]:
        server.as_admin("UPDATE session SET ended_at = now(), end_reason = 'signed_out'")
        yield BODY

    refused = phone.send("POST", PATH, kept_back(), headers=proof)
    assert said(refused) == (403, "step_up_invalid")
    assert (done(server), results(server)) == ([], [None])
    assert failures(server) == ["step_up_invalid"]


def test_a_secret_that_was_replaced_proves_nothing(server: Server, phone: ConfirmingPhone) -> None:
    challenge, old = phone.challenge(), phone.secret
    phone.secret = bytes(reversed(old))
    assert phone.register().status_code == 200
    proof = phone.proof("POST", PATH, BODY, challenge=challenge, secret=old)
    assert said(phone.send("POST", PATH, BODY, headers=proof)) == (403, "step_up_invalid")
    assert phone.confirm("POST", PATH, BODY).status_code == 200


def test_of_two_uses_at_the_same_time_one_works(server: Server, phone: ConfirmingPhone) -> None:
    path = "/v1/test/stop/slow"
    proof = phone.proof("POST", path, BODY)
    with ThreadPoolExecutor(2) as threads:
        first = threads.submit(phone.send, "POST", path, BODY, headers=proof)
        assert running.wait(10)
        second = threads.submit(phone.send, "POST", path, BODY, headers=proof)
        wait_for_a_lock(server, 1)
        go_on.set()
        assert said(first.result()) == (200, None)
        assert said(second.result()) == (403, "step_up_replayed")
    assert (done(server), results(server)) == (["slow"], ["accepted"])
    assert failures(server) == ["step_up_replayed"]
    assert named(server) == [proof["X-Step-Up-Challenge"]]


def test_of_eight_uses_all_at_once_one_works(server: Server, phone: ConfirmingPhone) -> None:
    for turn in range(1, 6):
        proof = phone.proof("POST", PATH, BODY)
        with ThreadPoolExecutor(8) as threads:
            asked = [
                threads.submit(phone.send, "POST", PATH, BODY, headers=proof) for _ in range(8)
            ]
        codes = sorted(str(said(one.result())[1]) for one in asked)
        assert codes == ["None"] + ["step_up_replayed"] * 7
        assert done(server) == ["one"] * turn
        assert len(failures(server)) == 7 * turn


def test_the_same_request_twice_at_once_has_one_effect_and_one_answer(
    server: Server, phone: ConfirmingPhone
) -> None:
    path = "/v1/test/stop/slow"
    proof = phone.proof("POST", path, BODY)
    with ThreadPoolExecutor(2) as threads:
        asked = [threads.submit(phone.send, "POST", path, BODY, key=KEY, headers=proof)]
        assert running.wait(10)
        asked.append(threads.submit(phone.send, "POST", path, BODY, key=KEY, headers=proof))
        wait_for_a_lock(server, 1)
        go_on.set()
        answers = [one.result() for one in asked]
    assert [said(answer) for answer in answers] == [(200, None)] * 2
    assert answers[0].content == answers[1].content
    assert (done(server), failures(server)) == (["slow"], [])


def test_a_repeat_of_what_was_done_gets_the_first_answer_without_a_proof(
    server: Server, phone: ConfirmingPhone
) -> None:
    first = phone.confirm("POST", PATH, BODY, key=KEY)
    before = server.rows("SELECT count(*) FROM audit_event"), results(server)
    server.later(3000)
    for headers in ({}, {"X-Step-Up-Challenge": "x", "X-Step-Up-Proof": "y"}):
        again = phone.send("POST", PATH, BODY, key=KEY, headers=headers)
        assert (again.status_code, again.content) == (200, first.content)
    assert (server.rows("SELECT count(*) FROM audit_event"), results(server)) == before
    assert done(server) == ["one"]
    # The key says nothing about another request, and that one never comes as far as the proof.
    other = phone.confirm("POST", PATH, BODY + b" ", key=KEY)
    assert said(other) == (409, "repeat_key_reused")
    assert results(server) == ["accepted", None]


@pytest.mark.parametrize(
    ("path", "body", "expected"),
    [
        ("/v1/test/stop/refused", BODY, (404, "not_found")),
        ("/v1/test/stop/broken", BODY, (500, "internal_error")),
        ("/v1/test/count", BODY.replace(b"3", b'"three"'), (422, "invalid_request")),
    ],
    ids=["refused", "broken", "a wrong body"],
)
def test_a_proof_is_used_up_even_when_the_action_comes_to_nothing(
    server: Server, phone: ConfirmingPhone, path: str, body: bytes, expected: tuple[int, str]
) -> None:
    proof = phone.proof("POST", path, body)
    assert said(phone.send("POST", path, body, key=KEY, headers=proof)) == expected
    assert (done(server), results(server), failures(server)) == ([], ["accepted"], [])
    again = phone.send("POST", path, body, key=KEY, headers=proof)
    assert said(again) == (403, "step_up_replayed")
    assert said(phone.confirm("POST", path, body, key=KEY)) == expected


def test_a_refusal_that_keeps_its_work_is_a_finished_answer(
    server: Server, phone: ConfirmingPhone
) -> None:
    path = "/v1/test/stop/refused-and-kept"
    assert said(phone.confirm("POST", path, BODY, key=KEY)) == (404, "not_found")
    assert said(phone.send("POST", path, BODY, key=KEY)) == (404, "not_found")
    assert (done(server), results(server)) == (["refused-and-kept"], ["accepted"])


def test_a_compressed_body_is_proved_as_it_was_before(
    server: Server, phone: ConfirmingPhone
) -> None:
    path, packed = "/v1/test/count", gzip.compress(b'{"count":3}')
    way = {"Content-Encoding": "gzip"}
    proof = phone.proof("POST", path, b'{"count":3}')
    assert phone.send("POST", path, packed, headers=proof | way).json() == {"place": "counted-3"}
    proof = phone.proof("POST", path, packed)
    refused = phone.send("POST", path, packed, headers=proof | way)
    assert said(refused) == (403, "step_up_invalid")
    assert done(server) == ["counted-3"]


def test_thirty_refusals_at_once_are_all_answered_and_written(
    server: Server, phone: ConfirmingPhone
) -> None:
    """Three times as many as the server has connections."""
    with ThreadPoolExecutor(30) as threads:
        asked = [threads.submit(phone.send, "POST", PATH, BODY) for _ in range(30)]
    assert {said(one.result()) for one in asked} == {(403, "step_up_required")}
    assert failures(server) == ["step_up_required"] * 30


def test_the_probe_asks_for_a_proof_and_does_nothing(
    server: Server, phone: ConfirmingPhone
) -> None:
    for body in (BODY, b"[]", b'"synthetic"', b"null"):
        assert phone.confirm("POST", PROBE, body).json() == {"ok": True}
    assert said(phone.send("POST", PROBE, BODY)) == (403, "step_up_required")
    answered = server.rows(
        "SELECT count(*) FROM audit_event a JOIN step_up_challenge c ON c.id = a.subject_id"
        " WHERE a.action = 'stepup.probe' AND c.result = 'accepted'"
    )
    assert answered == [(4,)]


def test_a_secret_a_nonce_and_a_proof_stand_nowhere_else(
    server: Server, phone: ConfirmingPhone
) -> None:
    """The fixture looks through the log and the audit trail; this, through every table."""
    secret, challenge = phone.secret, phone.challenge()
    proof = phone.proof("POST", PATH, BODY, challenge=challenge)
    answers = [
        phone.send("POST", PATH, BODY, headers=proof),
        phone.send("POST", PATH, BODY, headers=proof),
        phone.send("POST", PATH, BODY + b" ", headers=phone.proof("POST", PATH, BODY)),
        phone.confirm("POST", "/v1/test/stop/broken", BODY),
        phone.confirm("POST", "/v1/test/count", b'{"count":"three"}'),
    ]
    assert [answer.status_code for answer in answers] == [200, 403, 403, 500, 422]
    seen = [value for value in server.seen if len(value) >= 40]
    assert [value for value in seen for answer in answers if value in answer.text] == []

    tables = [
        name
        for (name,) in server.rows(
            "SELECT relname FROM pg_class WHERE relkind = 'r'"
            " AND relnamespace = 'public'::regnamespace"
        )
    ]

    def places(value: bytes | str) -> set[str]:
        """The tables that hold it: bytes stand in the text of a row in hexadecimal."""
        looked_for = value if isinstance(value, str) else value.hex()
        return {
            table
            for table in tables
            if server.rows(
                f'SELECT FROM "{table}" AS r WHERE position(:value IN r::text) > 0 LIMIT 1',
                value=looked_for,
            )
        }

    assert places(secret) == {"device"}
    assert places(base64.b64encode(secret).decode()) == set()
    made = proof["X-Step-Up-Proof"]
    assert places(base64.b64decode(made)) == places(made) == set()
    assert places(base64.b64decode(challenge["nonce"])) == {"step_up_challenge"}
    # The stored first answer of the route that gave it, which is pruned after 30 days.
    assert places(challenge["nonce"]) == {"idempotency_key"}


def test_the_database_takes_no_challenge_that_cannot_be_right(
    server: Server, phone: ConfirmingPhone
) -> None:
    kept = phone.phone.kept
    right = {
        "member_id": f"'{kept['member_id']}'",
        "device_id": f"'{kept['device_id']}'",
        "nonce": "sha256('synthetic')",
        "expires_at": "now() + interval '1 second'",
    }
    unknown, check = "23503", "23514"
    attempts: dict[str, tuple[dict[str, str], str | None]] = {
        "a good one": ({}, None),
        "of a member who does not exist": ({"member_id": "gen_random_uuid()"}, unknown),
        "of a phone that does not exist": ({"device_id": "gen_random_uuid()"}, unknown),
        "31 bytes": ({"nonce": "substr(sha256('synthetic'), 2)"}, check),
        "over before it began": ({"expires_at": "now()"}, check),
    }
    with psycopg.connect(server.database.app, autocommit=True) as app_login:
        told = {
            name: refusal(
                app_login,
                f"INSERT INTO step_up_challenge (id, {', '.join(right)})"
                f" VALUES (gen_random_uuid(), {', '.join((right | wrong).values())})",
            )
            for name, (wrong, _) in attempts.items()
        }
    assert told == {name: code for name, (_, code) in attempts.items()}


def test_the_database_keeps_a_used_challenge_as_it_is(
    server: Server, phone: ConfirmingPhone
) -> None:
    phone.confirm("POST", PATH, BODY)
    phone.send("POST", PATH, BODY + b" ", headers=phone.proof("POST", PATH, BODY))
    phone.challenge()
    used, wrong = "WHERE result = 'accepted'", "WHERE result = 'invalid'"
    unused = "WHERE used_at IS NULL"
    no_right, never_back, append_only, check = "42501", "CC004", "CC001", "23514"
    attempts = {
        f"UPDATE step_up_challenge SET used_at = NULL, result = NULL {used}": never_back,
        f"UPDATE step_up_challenge SET result = 'invalid' {used}": never_back,
        f"UPDATE step_up_challenge SET used_at = now() {used}": never_back,
        f"UPDATE step_up_challenge SET used_at = NULL, result = NULL {wrong}": never_back,
        f"UPDATE step_up_challenge SET result = 'accepted' {wrong}": never_back,
        f"UPDATE step_up_challenge SET result = 'accepted' {unused}": check,
        f"UPDATE step_up_challenge SET result = 'made_up', used_at = now() {unused}": check,
    }
    fixed = [
        f"UPDATE step_up_challenge SET {change} {unused}"
        for change in (
            "expires_at = expires_at + interval '1 hour'",
            "created_at = now()",
            "nonce = sha256(nonce)",
            "member_id = gen_random_uuid()",
            "device_id = gen_random_uuid()",
            "id = gen_random_uuid()",
        )
    ]
    removals = ["DELETE FROM step_up_challenge", "TRUNCATE step_up_challenge"]
    with psycopg.connect(server.database.app, autocommit=True) as app_login:
        assert {one: refusal(app_login, one) for one in attempts} == attempts
        assert {refusal(app_login, one) for one in fixed + removals} == {no_right}
        for one in ("step_up_secret = '\\x00'", "step_up_registered_at = NULL"):
            assert refusal(app_login, f"UPDATE device SET {one}") == check
    # No right keeps the owner of the table back, so the triggers do.
    with psycopg.connect(server.database.release, autocommit=True) as owner:
        assert {one: refusal(owner, one) for one in attempts} == attempts
        assert {refusal(owner, one) for one in fixed + removals} == {append_only}
    assert results(server) == ["accepted", "invalid", None]
