"""The committed receipts are what the server signs today, and each shows what it says."""

import base64
import hashlib
import json
from typing import Any

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from tools.keys.receipt_vectors import files
from tools.keys.vector_parts import FOLDER

GIVEN: dict[str, Any] = json.loads((FOLDER / "vectors.json").read_text("utf-8"))
SIGNED = ("record_id", "rev", "payload_hash", "ledger_no", "ledger_epoch", "server_time", "key_id")


def test_the_committed_files_are_made_again_unchanged() -> None:
    made = files()
    assert set(made) == {path.name for path in FOLDER.glob("*.json")}
    for name, content in made.items():
        assert content == (FOLDER / name).read_text("utf-8"), name


def first_wrong_field(receipt: dict[str, Any]) -> str | None:
    """What a phone checks, in its order, written from the README and not from the server's code."""
    held = GIVEN["phone_holds"]
    if receipt["record_id"] != held["record_id"]:
        return "record_id"
    revisions = [one for one in held["revisions"] if one["payload_hash"] == receipt["payload_hash"]]
    if not revisions:
        return "payload_hash"
    if receipt["rev"] != revisions[0]["rev"]:
        return "rev"
    keys = {key["key_id"]: base64.b64decode(key["public_key"]) for key in GIVEN["trusted_keys"]}
    if receipt["key_id"] not in keys:
        return "key_id"
    text = "\n".join(["census-receipt-v1", *(str(receipt[field]) for field in SIGNED)])
    signature = base64.b64decode(receipt["signature"], validate=True)
    try:
        Ed25519PublicKey.from_public_bytes(keys[receipt["key_id"]]).verify(signature, text.encode())
    except InvalidSignature:
        return "signature"
    return None


@pytest.mark.parametrize("vector", GIVEN["vectors"], ids=lambda vector: vector["name"])
def test_a_phone_stops_where_the_vector_says(vector: dict[str, Any]) -> None:
    receipt = vector["receipt"]
    lines = ["census-receipt-v1", *(str(receipt[field]) for field in SIGNED)]
    assert vector["signed_text"] == "\n".join(lines)
    assert set(receipt) == {*SIGNED, "signature"}
    assert first_wrong_field(receipt) == vector["fails"]


def test_every_check_has_a_receipt_that_only_it_refuses() -> None:
    assert {vector["fails"] for vector in GIVEN["vectors"]} == {
        None, "record_id", "payload_hash", "rev", "key_id", "signature"
    }  # fmt: skip


def test_a_key_is_named_by_its_public_half() -> None:
    listed = json.loads((FOLDER / "test-public-keys.json").read_text("utf-8"))
    for key in [*GIVEN["trusted_keys"], *listed]:
        public = base64.b64decode(key["public_key"], validate=True)
        assert key["key_id"] == hashlib.sha256(public).hexdigest()[:16]
    # Whoever takes the vectors for real keys is stopped at the start of a live server.
    assert {key["key_id"] for key in GIVEN["trusted_keys"]} < {key["key_id"] for key in listed}
