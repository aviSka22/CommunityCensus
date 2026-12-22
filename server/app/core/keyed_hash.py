"""A mobile number or network address that must be recognised later but never read back."""

import hashlib
import hmac

from pydantic import SecretStr


def keyed_hash(key: SecretStr, value: str) -> str:
    """HMAC-SHA256 with the secret ``IDENTIFIER_HASH_KEY``. A plain hash could be guessed."""
    return hmac.new(key.get_secret_value().encode(), value.encode(), hashlib.sha256).hexdigest()
