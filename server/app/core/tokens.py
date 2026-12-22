"""Random secrets that a phone holds and the server knows only by their hash."""

import hashlib
import secrets
from typing import Literal

# The log hides whatever begins like this (app/core/logging/redaction.py).
type Prefix = Literal["cca_", "ccr_", "ccu_"]
ACCESS: Prefix = "cca_"
REFRESH: Prefix = "ccr_"
UPLOAD: Prefix = "ccu_"

_BYTES = 32


def new_token(prefix: Prefix) -> str:
    return prefix + secrets.token_urlsafe(_BYTES)


def token_hash(token: str) -> str:
    """A plain hash is enough: nobody can guess 32 random bytes."""
    return hashlib.sha256(token.encode()).hexdigest()
