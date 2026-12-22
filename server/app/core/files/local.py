"""Files in a folder, for tests and development. Refused on test and live."""

import uuid
from pathlib import Path

from app.core.files.interface import FileNotStoredError, NoLinksError


class LocalFileStore:
    def __init__(self, folder: Path) -> None:
        self._folder = folder

    def put(self, key: uuid.UUID, content: bytes, content_type: str) -> None:  # noqa: ARG002
        beside = self._folder / f"{key}.{uuid.uuid4().hex}"
        beside.write_bytes(content)
        beside.rename(self._folder / str(key))

    def get(self, key: uuid.UUID) -> bytes:
        try:
            return (self._folder / str(key)).read_bytes()
        except FileNotFoundError:
            raise FileNotStoredError("not_found") from None

    def exists(self, key: uuid.UUID) -> bool:
        return (self._folder / str(key)).is_file()

    def link(self, key: uuid.UUID, seconds: int) -> str:  # noqa: ARG002
        raise NoLinksError("no_links")

    def answers(self) -> bool:
        return self._folder.is_dir()
