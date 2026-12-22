"""From which address a request comes."""

import pytest
from fastapi import FastAPI, Request

from app.core.config import ConfigurationError, load_settings
from app.core.request import network_address
from tests.conftest import STARTING_ENVIRONMENT


def seen_from(peer: str, *passed_on: str, trusted: str = "") -> str:
    app = FastAPI()
    app.state.settings = load_settings({**STARTING_ENVIRONMENT, "TRUSTED_BALANCERS": trusted})
    headers = [(b"x-forwarded-for", value.encode()) for value in passed_on]
    headers.append((b"x-real-ip", b"192.0.2.1"))
    return network_address(
        Request({"type": "http", "app": app, "client": (peer, 1), "headers": headers})
    )


BALANCERS = "10.0.0.0/24, 2001:db8:ffff::/48"


@pytest.mark.parametrize(
    ("peer", "passed_on", "expected"),
    [
        # Not from a balancer: what the header says is not read.
        ("203.0.113.7", ["198.51.100.1"], "203.0.113.7"),
        ("10.0.1.1", ["198.51.100.1"], "10.0.1.1"),
        # From one: the last address that is not a balancer's own. What stands before it was
        # written by the client.
        ("10.0.0.5", ["198.51.100.1"], "198.51.100.1"),
        ("10.0.0.5", ["192.0.2.9, 198.51.100.1"], "198.51.100.1"),
        ("10.0.0.5", ["192.0.2.9", "198.51.100.1, 10.0.0.6"], "198.51.100.1"),
        ("::ffff:10.0.0.5", ["198.51.100.1"], "198.51.100.1"),
        ("2001:db8:ffff::1", ["2001:db8:1:2:3::4"], "2001:db8:1:2::/64"),
        # A balancer that passed nothing on, or nonsense, speaks for itself.
        ("10.0.0.5", [], "10.0.0.5"),
        ("10.0.0.5", ["198.51.100.1, unknown"], "10.0.0.5"),
    ],
)
def test_the_address(peer: str, passed_on: list[str], expected: str) -> None:
    assert seen_from(peer, *passed_on, trusted=BALANCERS) == expected


def test_nobody_is_trusted_by_default() -> None:
    assert seen_from("10.0.0.5", "198.51.100.1") == "10.0.0.5"


def test_ipv6_counts_by_subscriber() -> None:
    assert seen_from("2001:db8:1:2::5") == seen_from("2001:db8:1:2:ffff::1")
    assert seen_from("2001:db8:1:2::5") != seen_from("2001:db8:1:3::5")
    assert seen_from("::ffff:203.0.113.7") == "203.0.113.7"


@pytest.mark.parametrize("wrong", ["everyone", "10.0.0.5/24", "10.0.0.0/24,"])
def test_a_wrong_list_of_balancers_stops_the_start(wrong: str) -> None:
    with pytest.raises(ConfigurationError, match="TRUSTED_BALANCERS"):
        load_settings({**STARTING_ENVIRONMENT, "TRUSTED_BALANCERS": wrong})
