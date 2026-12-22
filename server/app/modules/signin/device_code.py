"""The four characters that name a phone in every household reference, such as ``K7FM-0042``."""

import secrets

# No I, L, O or U, and no 0 or 1: they are misread when a reference is read out or written down.
ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"
LENGTH = 4


def new_device_code() -> str:
    """One of 810,000. The database refuses one that is taken; the caller then asks again."""
    return "".join(secrets.choice(ALPHABET) for _ in range(LENGTH))
