"""Stands in for an SMS provider in development and test. Live refuses to start with it.

It writes the message into a file. The file's name is the keyed hash of the number, so that the
folder names nobody. ``tools/ops/otp-peek`` reads it.
"""

import uuid
from pathlib import Path

from pydantic import SecretStr

from app.core.keyed_hash import keyed_hash
from app.modules.signin.sms.interface import OtpMessage, SmsNotSentError


class Standin:
    name = "standin"

    def __init__(self, outbox: Path, hash_key: SecretStr) -> None:
        self._outbox = outbox
        self._hash_key = hash_key

    def send(self, mobile: str, message: OtpMessage) -> str:
        message_id = str(uuid.uuid4())
        path = self._path(mobile)
        unfinished = path.with_name(message_id)
        try:
            unfinished.write_text(message.text, "utf-8")
            unfinished.replace(path)
        except OSError:
            raise SmsNotSentError("provider_out_of_reach") from None
        return message_id

    def newest(self, mobile: str) -> str | None:
        """The newest message to this number."""
        try:
            return self._path(mobile).read_text("utf-8")
        except FileNotFoundError:
            return None

    def _path(self, mobile: str) -> Path:
        return self._outbox / f"{keyed_hash(self._hash_key, mobile)}.txt"
