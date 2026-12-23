"""The committed proofs are what the server makes today, and each shows what it says."""

import base64
import hashlib
import hmac
import json

import pytest

from app.core.stepup.proof import proof_of, proof_text
from tools.keys.step_up_vectors import FILE, content

GIVEN: list[dict[str, str]] = json.loads(FILE.read_text("utf-8"))["vectors"]


def test_the_committed_file_is_made_again_unchanged() -> None:
    assert content() == FILE.read_text("utf-8")


@pytest.mark.parametrize("vector", GIVEN, ids=lambda vector: vector["name"])
def test_a_phone_that_follows_the_page_makes_this_proof(vector: dict[str, str]) -> None:
    """Written from the README beside the file, and not from the server's code."""
    body_hash = hashlib.sha256(vector["body"].encode("utf-8")).hexdigest()
    text = "\n".join([vector["nonce"], vector["method"], vector["path"], body_hash])
    assert vector["text"] == text
    held = base64.b64decode(vector["phone_holds"], validate=True)
    assert len(held) == 32
    made = hmac.new(held, text.encode("utf-8"), hashlib.sha256).digest()
    assert vector["proof"] == base64.b64encode(made).decode("ascii")


def test_whatever_differs_makes_another_proof() -> None:
    asked = [(one["phone_holds"], one["nonce"], one["method"], one["path"], one["body"])
             for one in GIVEN]  # fmt: skip
    assert len(set(asked)) == len({one["proof"] for one in GIVEN}) == len(GIVEN) == 13


@pytest.mark.parametrize("vector", GIVEN, ids=lambda vector: vector["name"])
def test_the_server_expects_the_proof_of_the_phone(vector: dict[str, str]) -> None:
    held, nonce = (base64.b64decode(vector[name]) for name in ("phone_holds", "nonce"))
    text = proof_text(nonce, vector["method"], vector["path"].encode(), vector["body"].encode())
    assert proof_of(held, text) == vector["proof"].encode()
