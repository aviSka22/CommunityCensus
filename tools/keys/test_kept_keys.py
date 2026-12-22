"""The published keys that every kept test build trusts still fit together (PA-49)."""

import base64
import json
import subprocess
from pathlib import Path

from app.core.receipt_key import key_id_of, public_half, receipt_key
from tools.keys.published import KEPT_BUILDS

ROOT = Path(__file__).resolve().parents[2]
KEYS = ROOT / "data/reference/test-only-keys"


def test_the_build_is_given_the_other_half_of_the_receipt_key() -> None:
    public = public_half(receipt_key(KEPT_BUILDS.setting()))
    assert json.loads((KEYS / "receipt-public.json").read_text("utf-8")) == {
        "key_id": key_id_of(public),
        "public_key": base64.b64encode(public).decode("ascii"),
    }


def test_a_later_server_has_what_a_kept_build_trusts(tmp_path: Path) -> None:
    subprocess.run(
        [ROOT / "tools/phone/job-server", "authority", tmp_path, "kept"],
        check=True,
        capture_output=True,
    )
    for name in ("authority.pem", "receipt.key", "receipt-public.json"):
        assert (tmp_path / name).read_bytes() == (KEYS / name).read_bytes()
    checked = subprocess.run(
        [
            "openssl", "verify", "-CAfile", KEYS / "authority.pem",
            "-purpose", "sslserver", "-verify_hostname", "localhost", tmp_path / "certificate.pem",
        ],
        check=False,
        capture_output=True,
        text=True,
    )  # fmt: skip
    assert checked.returncode == 0, checked.stdout + checked.stderr
