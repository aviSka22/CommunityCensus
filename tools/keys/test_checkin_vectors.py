"""The signed parts of a check-in: each vector shows what it says, by the README's words alone."""

import base64
import json
from typing import Any

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from tools.keys.vector_parts import FOLDER

GIVEN: dict[str, Any] = json.loads((FOLDER / "checkin-vectors.json").read_text("utf-8"))
KEYS = {key["key_id"]: base64.b64decode(key["public_key"]) for key in GIVEN["trusted_keys"]}
FIRST_LINE = {
    "secured": "census-secured-v1",
    "resend": "census-resend-v1",
    "held": "census-held-v1",
}
SIGNED = {
    "secured": ("secured_up_to", "ledger_epoch", "source", "published_at", "key_id"),
    "resend": ("ledger_epoch", "floor", "issued_at", "key_id"),
    "held": ("server_time", "records", "key_id"),
}
ALL = [(kind, vector) for kind in FIRST_LINE for vector in GIVEN[kind]["vectors"]]


def text_of(kind: str, answer: dict[str, Any]) -> str:
    lines = [FIRST_LINE[kind]]
    for field in SIGNED[kind]:
        if field == "records":
            lines += [f"{one['record_id']} {one['payload_hash']}" for one in answer["records"]]
        else:
            lines.append(str(answer[field]))
    return "\n".join(lines)


def first_wrong_field(kind: str, answer: dict[str, Any]) -> str | None:
    """What a phone checks, in its order."""
    if answer["key_id"] not in KEYS:
        return "key_id"
    signature = base64.b64decode(answer["signature"], validate=True)
    key = Ed25519PublicKey.from_public_bytes(KEYS[answer["key_id"]])
    try:
        key.verify(signature, text_of(kind, answer).encode())
    except InvalidSignature:
        return "signature"
    return OF_ITS_KIND[kind](answer, GIVEN[kind]["phone_holds"])


def marker_does_not_fit(answer: dict[str, Any], phone: dict[str, Any]) -> str | None:
    if answer["ledger_epoch"] != phone["ledger_epoch"]:
        return "ledger_epoch"
    if answer["secured_up_to"] < phone["secured_up_to"]:
        return "secured_up_to"
    takes = {"offsite", "standin"} if phone["accepts_standin"] else {"offsite"}
    return None if answer["source"] in takes else "source"


def instruction_does_not_fit(answer: dict[str, Any], phone: dict[str, Any]) -> str | None:
    return None if answer["ledger_epoch"] == phone["ledger_epoch"] + 1 else "ledger_epoch"


def list_does_not_fit(answer: dict[str, Any], phone: dict[str, Any]) -> str | None:
    return None if answer["server_time"] == phone["server_time"] else "server_time"


OF_ITS_KIND = {
    "secured": marker_does_not_fit,
    "resend": instruction_does_not_fit,
    "held": list_does_not_fit,
}


@pytest.mark.parametrize(
    ("kind", "vector"), ALL, ids=[f"{kind}-{vector['name']}" for kind, vector in ALL]
)
def test_a_phone_stops_where_the_vector_says(kind: str, vector: dict[str, Any]) -> None:
    answer = vector["answer"]
    assert set(answer) == {*SIGNED[kind], "signature"}
    assert vector["signed_text"] == text_of(kind, answer)
    assert first_wrong_field(kind, answer) == vector["fails"]


@pytest.mark.parametrize(
    ("kind", "checked"),
    [
        ("secured", {"key_id", "signature", "ledger_epoch", "secured_up_to", "source"}),
        ("resend", {"key_id", "signature", "ledger_epoch"}),
        ("held", {"key_id", "signature", "server_time"}),
    ],
)
def test_every_check_has_a_vector_that_only_it_refuses(kind: str, checked: set[str]) -> None:
    vectors = GIVEN[kind]["vectors"]
    assert {vector["fails"] for vector in vectors} == {None, *checked}
    assert len({vector["name"] for vector in vectors}) == len(vectors)


def test_a_due_record_is_confirmed_only_by_a_true_list_with_its_very_bytes() -> None:
    due = {(one["record_id"], one["payload_hash"]) for one in GIVEN["held"]["phone_holds"]["due"]}
    confirmed = {}
    for vector in GIVEN["held"]["vectors"]:
        listed = {(one["record_id"], one["payload_hash"]) for one in vector["answer"]["records"]}
        believed = sorted(record for record, _ in listed & due) if vector["fails"] is None else []
        assert vector["confirms"] == believed, vector["name"]
        confirmed[vector["name"]] = len(believed)
    assert confirmed["all-are-held"] == 3
    assert confirmed["one-is-missing"] == confirmed["held-in-another-revision"] == 2
    assert confirmed["none-is-held"] == confirmed["one-added"] == 0


def test_the_keys_are_those_of_the_receipts() -> None:
    receipts = json.loads((FOLDER / "vectors.json").read_text("utf-8"))
    assert GIVEN["trusted_keys"] == receipts["trusted_keys"]
