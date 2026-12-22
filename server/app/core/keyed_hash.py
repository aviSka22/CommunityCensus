"""What must be recognised later but never read back: a mobile number, an address, a request."""

import hashlib
import hmac

from pydantic import SecretStr


def keyed_hash(key: SecretStr, value: str | bytes) -> str:
    """HMAC-SHA256 with the secret ``IDENTIFIER_HASH_KEY``. A plain hash could be guessed."""
    given = value.encode() if isinstance(value, str) else value
    return hmac.new(key.get_secret_value().encode(), given, hashlib.sha256).hexdigest()
