"""Every setting of the server, declared once with its type and its three flags."""

from collections.abc import Collection, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, ClassVar, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, SecretStr

type Environment = Literal["development", "test", "live"]
type LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR"]
type FileStoreKind = Literal["local", "s3"]


def _is_postgres(address: SecretStr) -> SecretStr:
    """An address of another form would only fail later, and less clearly."""
    if not address.get_secret_value().startswith(("postgresql://", "postgres://")):
        raise ValueError("not an address of a PostgreSQL database")
    return address


_POSTGRES = AfterValidator(_is_postgres)


def _is_http(address: str | None) -> str | None:
    if address is not None and not address.startswith(("https://", "http://")):
        raise ValueError("not a web address")
    return address


_HTTP = AfterValidator(_is_http)
# A person's own account name; the audit trail keeps it.
_ACCOUNT_NAME = Field(pattern=r"^[a-z][a-z0-9._-]{1,62}$")
_REGION = "us-east-1"
# An optional secret is empty when it is not set, so that a secret is always a SecretStr.
_NOT_SET = SecretStr("")


@dataclass(frozen=True, slots=True)
class Declared:
    """The name of a setting in the environment, and its flags.

    required: the server does not start without it.
    secret: its value is held as a ``SecretStr`` and is never written anywhere.
    development_only: the server does not start on live when it is set.
    """

    name: str
    required: bool = False
    secret: bool = False
    development_only: bool = False


class Declaring(BaseModel):
    """The checked settings of one program. Its name goes into ``ops/env/`` too."""

    model_config = ConfigDict(frozen=True, extra="forbid", hide_input_in_errors=True)

    # Names that a program must not be given at all.
    never_given: ClassVar[Collection[str]] = ()

    @classmethod
    def disagreements(cls, _given: Mapping[str, str]) -> list[str]:
        """What is wrong between settings that are each right, by field name. No value in it."""
        return []


_FILE_STORE = ("file_store_endpoint", "file_store_access_key", "file_store_secret_key")
_OFFSITE = (
    "offsite_endpoint", "offsite_access_key", "offsite_secret_key", "backup_public_key",
    "backup_scratch_dir",
)  # fmt: skip


class Settings(Declaring):
    """What the API and the worker read. Add a setting here; nowhere else."""

    never_given: ClassVar[Collection[str]] = ("DATABASE_URL_RELEASE", "DATABASE_URL_ADMIN")

    environment: Annotated[Environment, Declared("ENVIRONMENT", required=True)]
    database_url_app: Annotated[
        SecretStr,
        Declared("DATABASE_URL_APP", required=True, secret=True),
        _POSTGRES,
    ]
    identifier_hash_key: Annotated[
        SecretStr,
        Declared("IDENTIFIER_HASH_KEY", required=True, secret=True),
        Field(min_length=32),
    ]
    db_pool_api: Annotated[int, Declared("DB_POOL_API"), Field(ge=1, le=100)] = 10
    db_pool_worker: Annotated[int, Declared("DB_POOL_WORKER"), Field(ge=1, le=100)] = 10
    api_host: Annotated[str, Declared("API_HOST")] = "127.0.0.1"
    api_port: Annotated[int, Declared("API_PORT"), Field(ge=1, le=65535)] = 8000
    tls_key_file: Annotated[Path | None, Declared("TLS_KEY_FILE")] = None
    tls_cert_file: Annotated[Path | None, Declared("TLS_CERT_FILE")] = None
    # With the kind "local" the bucket is a folder, and the other three are not used.
    file_store_kind: Annotated[FileStoreKind, Declared("FILE_STORE_KIND", required=True)]
    file_store_bucket: Annotated[str, Declared("FILE_STORE_BUCKET", required=True)]
    file_store_endpoint: Annotated[str | None, Declared("FILE_STORE_ENDPOINT"), _HTTP] = None
    # As the provider names it. Stores that have no regions take this one.
    file_store_region: Annotated[str, Declared("FILE_STORE_REGION")] = _REGION
    file_store_access_key: Annotated[SecretStr, Declared("FILE_STORE_ACCESS_KEY", secret=True)] = (
        _NOT_SET
    )
    file_store_secret_key: Annotated[SecretStr, Declared("FILE_STORE_SECRET_KEY", secret=True)] = (
        _NOT_SET
    )
    # Without a bucket there is no nightly copy. With one, the five others are needed too.
    offsite_bucket: Annotated[str | None, Declared("OFFSITE_BUCKET")] = None
    offsite_endpoint: Annotated[str | None, Declared("OFFSITE_ENDPOINT"), _HTTP] = None
    offsite_region: Annotated[str, Declared("OFFSITE_REGION")] = _REGION
    offsite_access_key: Annotated[SecretStr, Declared("OFFSITE_ACCESS_KEY", secret=True)] = _NOT_SET
    offsite_secret_key: Annotated[SecretStr, Declared("OFFSITE_SECRET_KEY", secret=True)] = _NOT_SET
    backup_public_key: Annotated[
        str | None, Declared("BACKUP_PUBLIC_KEY"), Field(pattern=r"^age1[0-9a-z]+$")
    ] = None
    backup_scratch_dir: Annotated[Path | None, Declared("BACKUP_SCRATCH_DIR")] = None
    # Written by ops/deploy/deploy, so that a copy says which program made it.
    image_digest: Annotated[str | None, Declared("IMAGE_DIGEST")] = None
    log_level: Annotated[LogLevel, Declared("LOG_LEVEL")] = "INFO"
    api_docs_enabled: Annotated[bool, Declared("API_DOCS_ENABLED", development_only=True)] = False

    @classmethod
    def disagreements(cls, given: Mapping[str, str]) -> list[str]:
        names = {field: flags.name for field, flags in declared_settings(cls).items()}
        found = []
        kind = given.get("file_store_kind")
        if kind == "local" and given.get("environment") != "development":
            found.append(f"{names['file_store_kind']} may be local in development only.")
        if kind == "s3":
            found += [f"{names[field]} is missing." for field in _FILE_STORE if field not in given]
        if "offsite_bucket" in given:
            found += [f"{names[field]} is missing." for field in _OFFSITE if field not in given]
        if ("tls_key_file" in given) != ("tls_cert_file" in given):
            found.append(f"{names['tls_key_file']} and {names['tls_cert_file']} go together.")
        if given.get("environment") == "live":
            found += [
                f"{names[field]} must begin with https:// on live."
                for field in ("file_store_endpoint", "offsite_endpoint")
                if field in given and not given[field].startswith("https://")
            ]
        return found


class MigrationSettings(Declaring):
    """What a migration reads. The API and the worker are never given this address."""

    database_url_release: Annotated[
        SecretStr,
        Declared("DATABASE_URL_RELEASE", required=True, secret=True),
        _POSTGRES,
    ]


class BootstrapSettings(Declaring):
    """What the one admin step reads. The admin address is given for that run, never kept."""

    database_url_admin: Annotated[
        SecretStr,
        Declared("DATABASE_URL_ADMIN", required=True, secret=True),
        _POSTGRES,
    ]
    database_url_release: Annotated[
        SecretStr,
        Declared("DATABASE_URL_RELEASE", required=True, secret=True),
        _POSTGRES,
    ]
    database_url_app: Annotated[
        SecretStr,
        Declared("DATABASE_URL_APP", required=True, secret=True),
        _POSTGRES,
    ]


class OperatorSettings(Declaring):
    """What a tool of the technical team reads. The audit trail names the operator."""

    database_url_app: Annotated[
        SecretStr,
        Declared("DATABASE_URL_APP", required=True, secret=True),
        _POSTGRES,
    ]
    operator_id: Annotated[
        str,
        Declared("OPERATOR_ID", required=True),
        _ACCOUNT_NAME,
    ]


class CommandSettings(Settings):
    """What a command of ``app.core.ops`` reads: what the worker has, and who runs it."""

    operator_id: Annotated[
        str,
        Declared("OPERATOR_ID", required=True),
        _ACCOUNT_NAME,
    ]


def declared_settings(model: type[BaseModel] = Settings) -> dict[str, Declared]:
    """Field name to declaration, for every field. A field that breaks a rule is a code error."""
    declared: dict[str, Declared] = {}
    for field_name, field in model.model_fields.items():
        flags = [item for item in field.metadata if isinstance(item, Declared)]
        if len(flags) != 1:
            raise TypeError(f"setting field {field_name} needs exactly one declaration")
        if flags[0].required != field.is_required():
            raise TypeError(f"setting {flags[0].name}: the required flag and the default disagree")
        if flags[0].secret != (field.annotation is SecretStr):
            raise TypeError(f"setting {flags[0].name}: a secret, and only a secret, is a SecretStr")
        declared[field_name] = flags[0]
    return declared
