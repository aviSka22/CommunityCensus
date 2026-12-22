"""The file store that the settings name."""

from pathlib import Path

from app.core.config import Settings
from app.core.files.interface import FileStore
from app.core.files.local import LocalFileStore
from app.core.files.s3 import S3FileStore, make_client


def make_file_store(settings: Settings) -> FileStore:
    """Opens no connection."""
    if settings.file_store_kind == "local":
        return LocalFileStore(Path(settings.file_store_bucket))
    client = make_client(
        # The settings are refused at the start when a store of this kind has no address.
        settings.file_store_endpoint or "",
        settings.file_store_region,
        settings.file_store_access_key,
        settings.file_store_secret_key,
    )
    return S3FileStore(client, settings.file_store_bucket)
