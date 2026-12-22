"""Key pairs whose private halves are published, and so no secret.

The receipts of ``data/reference/receipt/vectors.json`` are signed with them. Their public halves
make up ``test-public-keys.json`` there: live refuses to start with one of them.
"""

import base64
from pathlib import Path
from typing import NamedTuple

from pydantic import SecretStr


class PublishedKey(NamedTuple):
    source: str
    private_half: str

    def setting(self) -> SecretStr:
        """As it would stand in ``RECEIPT_SIGNING_KEY``."""
        return SecretStr(base64.b64encode(bytes.fromhex(self.private_half)).decode("ascii"))


# The keys of the first three test vectors, as the RFC prints them.
CURRENT, SPARE, UNKNOWN = (
    PublishedKey(
        "RFC 8032, section 7.1, TEST 1",
        "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
    ),
    PublishedKey(
        "RFC 8032, section 7.1, TEST 2",
        "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
    ),
    PublishedKey(
        "RFC 8032, section 7.1, TEST 3",
        "c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7",
    ),
)
# The one that every kept test build trusts (PA-49), as tools/keys/receipt-keypair wrote it.
_KEPT_BUILDS = "data/reference/test-only-keys/receipt.key"
KEPT_BUILDS = PublishedKey(
    _KEPT_BUILDS,
    base64.b64decode((Path(__file__).resolve().parents[2] / _KEPT_BUILDS).read_text("ascii")).hex(),
)
# Every one that this repository uses. A fixed key for tests is added here.
PUBLISHED_KEYS = (CURRENT, SPARE, UNKNOWN, KEPT_BUILDS)
