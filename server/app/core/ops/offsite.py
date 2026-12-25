"""The off-site store: another account than the file store, with keys of its own."""

import hashlib
from pathlib import Path

from app.core.config import Settings
from app.core.files import make_client, store_errors

_PART = 1024 * 1024


class OffsiteStore:
    def __init__(self, settings: Settings) -> None:
        # The settings are refused at the start when a bucket stands without the rest.
        self._bucket = settings.offsite_bucket or ""
        self._client = make_client(
            settings.offsite_endpoint or "",
            settings.offsite_region,
            settings.offsite_access_key,
            settings.offsite_secret_key,
        )

    def upload(self, key: str, file: Path) -> None:
        """In parts when it is large. Only a complete file ever appears under the key."""
        with store_errors():
            self._client.upload_file(str(file), self._bucket, key)

    def sha256_of(self, key: str) -> str:
        """Read what is really stored, all of it."""
        with store_errors():
            body = self._client.get_object(Bucket=self._bucket, Key=key)["Body"]
            running = hashlib.sha256()
            for part in body.iter_chunks(_PART):
                running.update(part)
        return running.hexdigest()

    def download(self, key: str, file: Path) -> None:
        with store_errors(), file.open("wb") as out:
            for part in self._client.get_object(Bucket=self._bucket, Key=key)["Body"].iter_chunks(
                _PART
            ):
                out.write(part)

    def keys(self, prefix: str) -> list[str]:
        """Every key that begins like this, however many there are."""
        with store_errors():
            pages = self._client.get_paginator("list_objects_v2").paginate(
                Bucket=self._bucket, Prefix=prefix
            )
            return [item["Key"] for page in pages for item in page.get("Contents", [])]

    def put(self, key: str, content: bytes) -> None:
        with store_errors():
            self._client.put_object(
                Bucket=self._bucket, Key=key, Body=content, ContentType="application/json"
            )

    def get(self, key: str) -> bytes:
        with store_errors():
            return self._client.get_object(Bucket=self._bucket, Key=key)["Body"].read()
