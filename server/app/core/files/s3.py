"""Files in any store that speaks S3."""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from typing import TYPE_CHECKING

import boto3
from boto3.exceptions import Boto3Error
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from pydantic import SecretStr

from app.core.files.interface import FileNotStoredError, FileStoreError

if TYPE_CHECKING:
    from types_boto3_s3 import S3Client

_NOT_FOUND = {"404", "NoSuchKey", "NotFound"}


def make_client(
    endpoint: str, region: str, access_key: SecretStr, secret_key: SecretStr
) -> "S3Client":
    """Opens no connection. Safe to share between threads."""
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        region_name=region,
        aws_access_key_id=access_key.get_secret_value(),
        aws_secret_access_key=secret_key.get_secret_value(),
        config=Config(
            signature_version="s3v4",
            connect_timeout=3,
            read_timeout=30,
            retries={"mode": "standard", "total_max_attempts": 2},
            # The two forms that every such store knows, not only the one of Amazon.
            s3={"addressing_style": "path"},
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
        ),
    )


@contextmanager
def store_errors() -> Iterator[None]:
    """Turn the library's errors into ours. Its texts can hold addresses, so only codes go on."""
    try:
        yield
    except ClientError as error:
        code = error.response.get("Error", {}).get("Code", "unknown")
        if code in _NOT_FOUND:
            raise FileNotStoredError(code) from None
        raise FileStoreError(code) from None
    except (BotoCoreError, Boto3Error) as error:
        raise FileStoreError(type(error).__name__) from None


class S3FileStore:
    def __init__(self, client: "S3Client", bucket: str) -> None:
        self._client = client
        self._bucket = bucket

    def put(self, key: uuid.UUID, content: bytes, content_type: str) -> None:
        with store_errors():
            self._client.put_object(
                Bucket=self._bucket, Key=str(key), Body=content, ContentType=content_type
            )

    def get(self, key: uuid.UUID) -> bytes:
        with store_errors():
            return self._client.get_object(Bucket=self._bucket, Key=str(key))["Body"].read()

    def exists(self, key: uuid.UUID) -> bool:
        try:
            with store_errors():
                self._client.head_object(Bucket=self._bucket, Key=str(key))
        except FileNotStoredError:
            return False
        return True

    def link(self, key: uuid.UUID, seconds: int) -> str:
        with store_errors():
            return self._client.generate_presigned_url(
                "get_object", Params={"Bucket": self._bucket, "Key": str(key)}, ExpiresIn=seconds
            )

    def answers(self) -> bool:
        with store_errors():
            self._client.head_bucket(Bucket=self._bucket)
        return True
