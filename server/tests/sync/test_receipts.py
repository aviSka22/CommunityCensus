"""What the server signs and in which words, and the command that makes a key pair."""

import base64
import json
import secrets
import stat
import subprocess
import uuid
from dataclasses import replace
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from pydantic import SecretStr

from app.core.receipt_key import key_id_of, public_half, receipt_key
from app.modules.sync.receipts import (
    HeldRecord,
    Receipt,
    ReceiptSigner,
    held_text,
    resend_text,
    secured_text,
    signed_text,
)
from tests.conftest import STARTING_ENVIRONMENT, system_environment

ROOT = Path(__file__).parents[3]
SETTING = SecretStr(STARTING_ENVIRONMENT["RECEIPT_SIGNING_KEY"])
RECORD = uuid.UUID("3F2A9C1E-7B54-4D0A-9E61-0C8D5B7A2F43")
HASH = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"
AT = datetime(2027, 3, 8, 11, 16, 9, tzinfo=timezone(timedelta(hours=5, minutes=30)))


def a_receipt(signer: ReceiptSigner) -> Receipt:
    return signer.receipt(
        record_id=RECORD, rev=2, payload_hash=HASH, ledger_no=1042, ledger_epoch=1, server_time=AT
    )


def text_of(receipt: Receipt) -> str:
    """As a phone puts it together, from what the receipt itself says."""
    return signed_text(
        record_id=receipt.record_id,
        rev=receipt.rev,
        payload_hash=receipt.payload_hash,
        ledger_no=receipt.ledger_no,
        ledger_epoch=receipt.ledger_epoch,
        server_time=receipt.server_time,
        key_id=receipt.key_id,
    )


def is_good(receipt: Receipt, public: bytes) -> bool:
    try:
        Ed25519PublicKey.from_public_bytes(public).verify(
            base64.b64decode(receipt.signature, validate=True), text_of(receipt).encode()
        )
    except InvalidSignature:
        return False
    return True


def test_the_signed_text_is_written_as_it_always_was() -> None:
    """Every receipt that a phone holds is checked against this text: it may never change."""
    text = signed_text(
        record_id=RECORD,
        rev=2,
        payload_hash=HASH,
        ledger_no=1042,
        ledger_epoch=1,
        server_time=AT,
        key_id="21fe31dfa154a261",
    )
    assert text == (
        "census-receipt-v1\n"
        "3f2a9c1e-7b54-4d0a-9e61-0c8d5b7a2f43\n"
        "2\n"
        "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08\n"
        "1042\n"
        "1\n"
        "2027-03-08T05:46:09.000000Z\n"
        "21fe31dfa154a261"
    )


def test_the_texts_of_a_checkin_are_written_as_they_always_were() -> None:
    """The phones of the whole census read these too."""
    key_id = "21fe31dfa154a261"
    other = uuid.UUID("0E6C2D15-93F1-4B7E-8C55-4A1D7E0B9F26")
    assert secured_text(
        secured_up_to=1042, ledger_epoch=2, source="offsite", published_at=AT, key_id=key_id
    ) == ("census-secured-v1\n1042\n2\noffsite\n2027-03-08T05:46:09.000000Z\n21fe31dfa154a261")
    assert resend_text(ledger_epoch=2, floor=700, issued_at=AT, key_id=key_id) == (
        "census-resend-v1\n2\n700\n2027-03-08T05:46:09.000000Z\n21fe31dfa154a261"
    )
    records = [HeldRecord(other, HASH), HeldRecord(RECORD, HASH)]
    assert held_text(server_time=AT, records=records, key_id=key_id) == (
        "census-held-v1\n"
        "2027-03-08T05:46:09.000000Z\n"
        f"0e6c2d15-93f1-4b7e-8c55-4a1d7e0b9f26 {HASH}\n"
        f"3f2a9c1e-7b54-4d0a-9e61-0c8d5b7a2f43 {HASH}\n"
        "21fe31dfa154a261"
    )
    assert held_text(server_time=AT, records=[], key_id=key_id) == (
        "census-held-v1\n2027-03-08T05:46:09.000000Z\n21fe31dfa154a261"
    )


def test_a_held_list_stands_in_the_order_of_its_ids() -> None:
    """Whoever puts it together, and in whichever order the database gave the rows."""
    signer = ReceiptSigner(SETTING)
    records = [HeldRecord(uuid.UUID(int=number << 120), HASH) for number in range(255)]
    listed = signer.held(server_time=AT, records=records)
    assert signer.held(server_time=AT, records=reversed(records)) == listed
    names = [str(one.record_id) for one in listed.records]
    assert names == sorted(names)
    assert len(names) == 255


def test_the_server_knows_its_own_receipt_from_what_a_phone_says() -> None:
    signer = ReceiptSigner(SETTING)
    receipt = a_receipt(signer)
    assert signer.gave(receipt)
    # The same moment in another zone is the same receipt.
    assert signer.gave(replace(receipt, server_time=AT.astimezone(UTC)))
    another = ReceiptSigner(SecretStr(base64.b64encode(secrets.token_bytes(32)).decode()))
    for other in (
        replace(receipt, record_id=uuid.uuid4()),
        replace(receipt, rev=3),
        replace(receipt, payload_hash=HASH[::-1]),
        replace(receipt, ledger_no=1043),
        replace(receipt, ledger_epoch=2),
        replace(receipt, server_time=AT + timedelta(microseconds=1)),
        replace(receipt, signature=""),
        replace(receipt, signature="no base64 at all!"),
        replace(receipt, signature="ಸಹಿ"),
        # A true receipt of another key, under its own name and under this one.
        a_receipt(another),
        replace(a_receipt(another), key_id=signer.key_id),
        # A signature of this key, but for another kind of text.
        replace(receipt, signature=signer.held(server_time=AT, records=[]).signature),
    ):
        assert not signer.gave(other)


def test_a_receipt_is_good_for_what_it_says_and_for_nothing_else() -> None:
    signer = ReceiptSigner(SETTING)
    public = public_half(receipt_key(SETTING))
    receipt = a_receipt(signer)
    assert receipt.key_id == signer.key_id == key_id_of(public)
    assert is_good(receipt, public)
    for other in (
        replace(receipt, record_id=uuid.uuid4()),
        replace(receipt, rev=3),
        replace(receipt, payload_hash=HASH[::-1]),
        replace(receipt, ledger_no=1043),
        replace(receipt, ledger_epoch=2),
        replace(receipt, server_time=AT + timedelta(microseconds=1)),
        replace(receipt, key_id="0" * 16),
    ):
        assert not is_good(other, public)


def test_the_same_receipt_is_signed_the_same_way_again() -> None:
    """In another program with the same key, and with the moment written in another zone."""
    first = a_receipt(ReceiptSigner(SETTING))
    again = ReceiptSigner(SETTING).receipt(
        record_id=RECORD,
        rev=2,
        payload_hash=HASH,
        ledger_no=1042,
        ledger_epoch=1,
        server_time=AT.astimezone(UTC),
    )
    assert again == first


def test_a_receipt_of_the_spare_is_good_by_its_key_id() -> None:
    """A phone holds both public halves and takes the one that the receipt names."""
    spare = SecretStr(base64.b64encode(secrets.token_bytes(32)).decode())
    held = {key_id_of(half): half for half in map(public_half, map(receipt_key, (SETTING, spare)))}
    assert len(held) == 2
    for key in (SETTING, spare):
        receipt = a_receipt(ReceiptSigner(key))
        assert is_good(receipt, held.pop(receipt.key_id))
    assert held == {}


def test_a_moment_without_a_zone_is_not_signed() -> None:
    with pytest.raises(ValueError, match="time zone"):
        ReceiptSigner(SETTING).receipt(
            record_id=RECORD,
            rev=1,
            payload_hash=HASH,
            ledger_no=1,
            ledger_epoch=1,
            server_time=AT.replace(tzinfo=None),
        )


def test_the_signer_does_not_show_its_key() -> None:
    signer = ReceiptSigner(SETTING)
    assert SETTING.get_secret_value() not in f"{signer!r} {vars(signer)}"


@pytest.mark.parametrize(
    "wrong",
    [
        "", "AAAA", "no base64 at all!", "ಕೀಲಿ", "A" * 86 + "==",
        # A good one with a stray character in it: refused, not read as if it were not there.
        "A" * 20 + "!" + "A" * 23 + "=",
    ],
)  # fmt: skip
def test_a_key_of_the_wrong_form_is_refused_without_a_word_of_it(wrong: str) -> None:
    with pytest.raises(ValueError, match=r"^not (base64|32 bytes)$") as refused:
        ReceiptSigner(SecretStr(wrong))
    assert refused.value.__cause__ is None


def make_pair(file: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [ROOT / "tools/keys/receipt-keypair", file.name],
        cwd=file.parent,
        env=system_environment(),
        capture_output=True,
        text=True,
        check=False,
    )


def test_a_new_pair_is_ready_to_be_used(tmp_path: Path) -> None:
    """The private half in a file for its owner alone, the public half on the screen."""
    file = tmp_path / "receipt.key"
    made = make_pair(file)
    assert made.returncode == 0, made.stderr
    private = file.read_text().removesuffix("\n")
    assert stat.S_IMODE(file.stat().st_mode) == 0o600
    assert private not in made.stdout + made.stderr
    shown = json.loads(made.stdout)
    signer = ReceiptSigner(SecretStr(private))
    assert set(shown) == {"key_id", "public_key"}
    assert shown["key_id"] == signer.key_id
    assert is_good(a_receipt(signer), base64.b64decode(shown["public_key"]))


def test_a_key_that_exists_is_never_written_over(tmp_path: Path) -> None:
    file = tmp_path / "receipt.key"
    file.write_text("held\n")
    refused = make_pair(file)
    assert refused.returncode == 2
    assert refused.stdout == ""
    assert "No key was made" in refused.stderr
    assert file.read_text() == "held\n"
