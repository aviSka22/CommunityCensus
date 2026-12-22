"""TLS for the API, on a key that the team holds (ADR-0022).

A renewed certificate over the same key is put in place of the old file while the API runs.
"""

import asyncio
import logging
import ssl
from pathlib import Path

_logger = logging.getLogger("app.tls")

_LOOK_EVERY_SECONDS = 10.0


class UnusableCertificateError(Exception):
    """The two files cannot be read, or do not belong together."""


class ServerCertificate:
    """The key and the newest usable certificate. Connections already open keep theirs."""

    def __init__(self, key_file: Path, cert_file: Path) -> None:
        self._key_file = key_file
        self._cert_file = cert_file
        self._loaded = self._version()
        self._check()
        self.context = self._new_context()
        self._load_into(self.context)

    def take_renewed(self) -> bool:
        """Use the file if it changed. One that cannot be used changes nothing.

        Call it on the event loop's own thread, where every handshake begins as well.
        """
        version = self._version()
        if version == self._loaded:
            return False
        self._loaded = version
        try:
            self._check()
            self._load_into(self.context)
        except UnusableCertificateError:
            _logger.exception("certificate_not_usable")
            return False
        _logger.info("certificate_taken_up")
        return True

    async def follow(self, every: float = _LOOK_EVERY_SECONDS) -> None:
        """Look for a renewed certificate until cancelled."""
        while True:
            await asyncio.sleep(every)
            self.take_renewed()

    def _version(self) -> tuple[int, int] | None:
        try:
            found = self._cert_file.stat()
        except OSError:
            return None
        return found.st_mtime_ns, found.st_ino

    def _check(self) -> None:
        """On a context of its own, so that a bad file never reaches the one in use."""
        self._load_into(self._new_context())

    def _load_into(self, context: ssl.SSLContext) -> None:
        try:
            context.load_cert_chain(self._cert_file, self._key_file)
        except OSError as error:  # ssl.SSLError is one too
            raise UnusableCertificateError(
                "The server cannot start. TLS_KEY_FILE and TLS_CERT_FILE cannot be read, "
                "or do not belong together."
            ) from error

    @staticmethod
    def _new_context() -> ssl.SSLContext:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        # Android 7.0, the oldest phone we serve, speaks 1.2.
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        return context
