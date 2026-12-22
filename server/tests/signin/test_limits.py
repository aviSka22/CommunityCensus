"""How many codes may be asked for (security.md section 10), and from which address."""

import math
from collections.abc import Callable

import pytest

from tests.conftest import ErrorBodyCheck
from tests.signin.conftest import Phone, Server

MEMBER, STRANGER = "0912345678", "0900000000"
MINUTE, HOUR, DAY = 60, 3600, 86_400


def number(position: int) -> str:
    return f"08{position:08}"


def refused_with(answer: object, check: ErrorBodyCheck) -> tuple[str, int]:
    """The code of a 429 and its seconds, which the header repeats."""
    assert answer.status_code == 429, answer.text  # type: ignore[attr-defined]
    error = check(answer.json())  # type: ignore[attr-defined]
    seconds: int = error["retry_after_seconds"]
    assert answer.headers["Retry-After"] == str(seconds)  # type: ignore[attr-defined]
    return error["code"], seconds


def test_the_wait_is_30_seconds_and_then_60(server: Server, standard_error: ErrorBodyCheck) -> None:
    server.member(MEMBER)
    phone = server.phone()
    assert phone.ask(MEMBER).json()["resend_after_seconds"] == 30
    server.later(10)
    code, seconds = refused_with(phone.ask(MEMBER), standard_error)
    assert code == "otp_wait"
    assert 18 <= seconds <= 20
    server.later(20)
    assert phone.ask(MEMBER).json()["resend_after_seconds"] == 60
    server.later(50)
    assert refused_with(phone.ask(MEMBER), standard_error)[0] == "otp_wait"
    server.later(10)
    assert phone.ask(MEMBER).status_code == 202


def test_three_codes_in_15_minutes(server: Server, standard_error: ErrorBodyCheck) -> None:
    server.member(MEMBER)
    for _ in range(3):
        # From another phone and address each time: the limit is the number's.
        assert server.phone().ask(MEMBER).status_code == 202
        server.later(2 * MINUTE)
    code, seconds = refused_with(server.phone().ask(MEMBER), standard_error)
    assert code == "otp_number_limit"
    assert 9 * MINUTE - 5 <= seconds <= 9 * MINUTE
    server.later(seconds)
    assert server.phone().ask(MEMBER).status_code == 202


def test_six_codes_a_day(server: Server, standard_error: ErrorBodyCheck) -> None:
    server.member(MEMBER)
    for _ in range(6):
        assert server.phone().ask(MEMBER).status_code == 202
        server.later(HOUR)
    code, seconds = refused_with(server.phone().ask(MEMBER), standard_error)
    assert code == "otp_number_limit"
    assert 18 * HOUR - 5 <= seconds <= 18 * HOUR
    server.later(seconds)
    assert server.phone().ask(MEMBER).status_code == 202


def both_refused_alike(
    asks: Callable[[], Phone], expected: str, server: Server, check: ErrorBodyCheck
) -> None:
    """A member's number and a stranger's get the same answer, and no code goes out."""
    server.member(MEMBER)
    before = len(server.sms.sent)
    answers = [refused_with(asks().ask(mobile), check) for mobile in (MEMBER, STRANGER)]
    assert {code for code, _seconds in answers} == {expected}
    assert abs(answers[0][1] - answers[1][1]) <= 1
    assert len(server.sms.sent) == before
    assert server.audited("otp.refused") == [("otp.refused", "refused", expected)] * 2


def test_ten_codes_an_hour_for_one_phone(server: Server, standard_error: ErrorBodyCheck) -> None:
    phone = server.phone()
    for position in range(5):
        server.member(number(position))
    for _ in range(2):
        for position in range(5):
            # From another address each time: the limit is the phone's.
            assert phone.ask(number(position)).status_code == 202
            phone.address = f"198.51.100.{position}"
        server.later(2 * MINUTE)
    server.set("otp_numbers_per_phone_day", 100)
    both_refused_alike(lambda: phone, "otp_phone_limit", server, standard_error)
    server.later(HOUR)
    assert phone.ask(MEMBER).status_code == 202


def test_five_numbers_a_day_for_one_phone(server: Server, standard_error: ErrorBodyCheck) -> None:
    phone = server.phone()
    for position in range(5):
        server.member(number(position))
        phone.sign_in(number(position))
    server.later(2 * HOUR)
    both_refused_alike(lambda: phone, "otp_phone_limit", server, standard_error)
    # A number that was used on this phone is not a sixth one.
    assert phone.ask(number(0)).status_code == 202
    server.later(DAY)
    assert phone.ask(MEMBER).status_code == 202


def test_sixty_codes_an_hour_from_one_address(
    server: Server, standard_error: ErrorBodyCheck
) -> None:
    for position in range(20):
        server.member(number(position))
    for _ in range(3):
        for position in range(20):
            assert server.phone().ask(number(position)).status_code == 202
        server.later(2 * MINUTE)
    both_refused_alike(server.phone, "otp_address_limit", server, standard_error)
    assert server.phone(address="198.51.100.9").ask(MEMBER).status_code == 202


def test_thirty_numbers_an_hour_from_one_address(
    server: Server, standard_error: ErrorBodyCheck
) -> None:
    for position in range(30):
        server.member(number(position))
        assert server.phone().ask(number(position)).status_code == 202
    server.later(2 * MINUTE)
    both_refused_alike(server.phone, "otp_address_limit", server, standard_error)
    assert server.phone().ask(number(0)).status_code == 202


def test_a_training_hall_is_not_locked_out(server: Server) -> None:
    for position in range(40):
        server.member(number(position))
        server.phone().sign_in(number(position))
    server.member(MEMBER)
    assert server.phone().ask(MEMBER).status_code == 202


def test_the_numbers_come_from_the_settings(server: Server, standard_error: ErrorBodyCheck) -> None:
    server.set("otp_sends_per_number_15min", 1)
    server.member(MEMBER)
    assert server.phone().ask(MEMBER).status_code == 202
    server.later(2 * MINUTE)
    code, seconds = refused_with(server.phone().ask(MEMBER), standard_error)
    assert code == "otp_number_limit"
    assert math.isclose(seconds, 13 * MINUTE, abs_tol=5)


@pytest.mark.parametrize(
    ("setting", "sent_first"),
    [("otp_sends_per_address_hour", 4), ("otp_numbers_per_address_hour", 4)],
)
def test_a_forged_header_changes_nothing(
    server: Server, standard_error: ErrorBodyCheck, setting: str, sent_first: int
) -> None:
    server.set(setting, sent_first)

    def forging(position: int) -> Phone:
        forged = f"192.0.2.{position}"
        return server.phone(
            headers={
                "X-Forwarded-For": forged,
                "Forwarded": f"for={forged}",
                "X-Real-IP": forged,
            }
        )

    for position in range(sent_first):
        server.member(number(position))
        assert forging(position).ask(number(position)).status_code == 202
    server.member(MEMBER)
    answer = refused_with(forging(99).ask(MEMBER), standard_error)
    assert answer[0] == "otp_address_limit"


def test_two_addresses_of_one_subscriber_count_as_one(
    server: Server, standard_error: ErrorBodyCheck
) -> None:
    server.set("otp_sends_per_address_hour", 2)
    for position, address in enumerate(("2001:db8:1:2::5", "2001:db8:1:2:ffff::9")):
        server.member(number(position))
        assert server.phone(address=address).ask(number(position)).status_code == 202
    server.member(MEMBER)
    same = server.phone(address="2001:db8:1:2:1:2:3:4").ask(MEMBER)
    assert refused_with(same, standard_error)[0] == "otp_address_limit"
    assert server.phone(address="2001:db8:1:3::5").ask(MEMBER).status_code == 202
