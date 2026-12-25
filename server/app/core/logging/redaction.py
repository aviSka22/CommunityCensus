"""Drop every log field whose key says that it could hold content, and hide every token.

A key is cut into words, so ``head_name``, ``mobileNumber`` and ``answers.q3`` are all caught.
The list is strict on purpose: write ``error`` or ``reason`` where a code of ours is meant.
"""

import re
from collections.abc import Mapping

DENIED_WORDS = frozenset(
    {
        "answer", "answers", "authorization", "authorisation", "body", "code", "codes",
        "cookie", "credential", "credentials", "mobile", "mobiles", "msisdn", "name", "names",
        "nonce", "nonces", "note", "notes", "otp", "password", "payload", "payloads", "phone",
        "phones", "proof", "proofs", "query", "secret", "secrets", "text", "token", "tokens",
    }
)  # fmt: skip

_WORDS = re.compile(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+")
_LONGEST_TEXT = 200
# The access token, the refresh token and the upload credential begin like this (S05).
_TOKEN = re.compile(r"cc[aru]_[A-Za-z0-9_-]*")
HIDDEN = "[secret]"


def is_denied(key: str) -> bool:
    """Whether a field with this key may not be logged."""
    return any(word.lower() in DENIED_WORDS for word in _WORDS.findall(key))


def redact_fields(fields: Mapping[object, object]) -> dict[str, object]:
    """A copy without any denied key, at any depth."""
    return {str(key): _redact(item) for key, item in fields.items() if not is_denied(str(key))}


def _redact(value: object) -> object:
    if isinstance(value, Mapping):
        return redact_fields(value)
    if isinstance(value, list | tuple | set | frozenset):
        return [_redact(item) for item in value]
    if value is None or isinstance(value, bool | int | float):
        return value
    return hide_tokens(str(value))[:_LONGEST_TEXT]


def hide_tokens(text: str) -> str:
    return _TOKEN.sub(HIDDEN, text)
