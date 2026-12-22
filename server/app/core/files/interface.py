"""What every file store does."""

import uuid
from typing import Protocol


class FileStoreError(Exception):
    """The store does not answer, or refuses. It holds a code of the store and no address."""


class FileNotStoredError(FileStoreError):
    """No file has this key."""


class NoLinksError(FileStoreError):
    """This store cannot give links."""


class FileStore(Protocol):
    """A key is a random ID that the server made (``uuid4``), so that it says nothing of the file.

    A file is never changed: a new version gets a new key.
    """

    def put(self, key: uuid.UUID, content: bytes, content_type: str) -> None: ...

    def get(self, key: uuid.UUID) -> bytes: ...

    def exists(self, key: uuid.UUID) -> bool: ...

    def link(self, key: uuid.UUID, seconds: int) -> str:
        """An address that anyone who has it can read the file from, for so many seconds.

        The caller has checked the right to see the file, and takes the time from the setting
        ``files.link_seconds``.
        """
        ...

    def answers(self) -> bool:
        """Whether the store can be reached with this key. For the readiness check."""
        ...
