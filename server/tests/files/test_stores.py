"""Both file stores keep the same promises. What S3 adds is asked of the stack's store."""

import http.client
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import pytest
from pydantic import SecretStr

from app.core.config import load_settings
from app.core.files import (
    FileNotStoredError,
    FileStore,
    FileStoreError,
    LocalFileStore,
    NoLinksError,
    S3FileStore,
    make_client,
    make_file_store,
)
from tests.conftest import STARTING_ENVIRONMENT
from tests.stack_settings import from_host

CONTENT = bytes(range(256)) * 40


def s3_store(bucket: str = "files") -> S3FileStore:
    given = from_host()
    client = make_client(
        given["FILE_STORE_ENDPOINT"],
        "us-east-1",
        SecretStr(given["FILE_STORE_ACCESS_KEY"]),
        SecretStr(given["FILE_STORE_SECRET_KEY"]),
    )
    return S3FileStore(client, bucket)


@pytest.fixture(params=["local", "s3"])
def store(request: pytest.FixtureRequest, tmp_path: Path) -> FileStore:
    return LocalFileStore(tmp_path) if request.param == "local" else s3_store()


def fetch(address: str) -> int | bytes:
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(address) as answer:
            body: bytes = answer.read()
            return body
    except urllib.error.HTTPError as error:
        error.close()
        return error.code


def test_what_is_put_is_got(store: FileStore) -> None:
    key = uuid.uuid4()
    assert not store.exists(key)
    store.put(key, CONTENT, "application/octet-stream")
    assert store.exists(key)
    assert store.get(key) == CONTENT
    assert store.answers()


def test_what_was_never_put_is_not_stored(store: FileStore) -> None:
    with pytest.raises(FileNotStoredError):
        store.get(uuid.uuid4())


def test_the_settings_choose_the_store() -> None:
    settings = load_settings({**STARTING_ENVIRONMENT, **stack_file_store()})
    key = uuid.uuid4()
    make_file_store(settings).put(key, CONTENT, "image/png")
    assert s3_store().get(key) == CONTENT


def stack_file_store() -> dict[str, str]:
    return {name: value for name, value in from_host().items() if name.startswith("FILE_STORE_")}


def test_a_link_works_and_then_stops_working() -> None:
    store, key = s3_store(), uuid.uuid4()
    store.put(key, CONTENT, "application/octet-stream")
    link = store.link(key, seconds=2)
    assert fetch(link) == CONTENT
    time.sleep(3.1)
    assert fetch(link) == http.client.FORBIDDEN


def test_nobody_reads_without_a_link() -> None:
    store, key = s3_store(), uuid.uuid4()
    store.put(key, CONTENT, "application/octet-stream")
    bare = store.link(key, seconds=60).split("?")[0]
    assert fetch(bare) == http.client.FORBIDDEN
    assert fetch(bare.rsplit("/", 1)[0]) == http.client.FORBIDDEN


def test_a_folder_gives_no_links(tmp_path: Path) -> None:
    with pytest.raises(NoLinksError):
        LocalFileStore(tmp_path).link(uuid.uuid4(), seconds=60)


def test_the_login_of_the_files_cannot_reach_the_copies() -> None:
    copies = s3_store("offsite")
    with pytest.raises(FileStoreError, match="AccessDenied"):
        copies.put(uuid.uuid4(), CONTENT, "application/octet-stream")
    with pytest.raises(FileStoreError):
        copies.answers()


def test_the_bucket_of_the_copies_has_object_lock() -> None:
    given = from_host()
    client = make_client(
        given["OFFSITE_ENDPOINT"],
        "us-east-1",
        SecretStr(given["OFFSITE_ACCESS_KEY"]),
        SecretStr(given["OFFSITE_SECRET_KEY"]),
    )
    found = client.get_object_lock_configuration(Bucket=given["OFFSITE_BUCKET"])
    assert found["ObjectLockConfiguration"]["ObjectLockEnabled"] == "Enabled"


def test_a_store_out_of_reach_fails_without_its_address() -> None:
    client = make_client("http://127.0.0.1:1", "us-east-1", SecretStr("a"), SecretStr("b"))
    with pytest.raises(FileStoreError) as failed:
        S3FileStore(client, "files").get(uuid.uuid4())
    assert "127.0.0.1" not in str(failed.value)
