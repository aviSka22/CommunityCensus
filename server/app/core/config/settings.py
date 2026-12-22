"""Every setting of the server, declared once with its type and its three flags."""

from dataclasses import dataclass
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, SecretStr

type Environment = Literal["development", "test", "live"]
type LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR"]


def _is_postgres(address: SecretStr) -> SecretStr:
    """An address of another form would only fail later, and less clearly."""
    if not address.get_secret_value().startswith(("postgresql://", "postgres://")):
        raise ValueError("not an address of a PostgreSQL database")
    return address


_POSTGRES = AfterValidator(_is_postgres)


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


class _Declaring(BaseModel):
    """The checked settings of one program. Its name goes into ``ops/env/`` too."""

    model_config = ConfigDict(frozen=True, extra="forbid", hide_input_in_errors=True)


class Settings(_Declaring):
    """What the API and the worker read. Add a setting here; nowhere else."""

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
    log_level: Annotated[LogLevel, Declared("LOG_LEVEL")] = "INFO"
    api_docs_enabled: Annotated[bool, Declared("API_DOCS_ENABLED", development_only=True)] = False


class MigrationSettings(_Declaring):
    """What a migration reads. The API and the worker are never given this address."""

    database_url_release: Annotated[
        SecretStr,
        Declared("DATABASE_URL_RELEASE", required=True, secret=True),
        _POSTGRES,
    ]


class BootstrapSettings(_Declaring):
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


class OperatorSettings(_Declaring):
    """What a tool of the technical team reads. The audit trail names the operator."""

    database_url_app: Annotated[
        SecretStr,
        Declared("DATABASE_URL_APP", required=True, secret=True),
        _POSTGRES,
    ]
    operator_id: Annotated[
        str,
        Declared("OPERATOR_ID", required=True),
        Field(pattern=r"^[a-z][a-z0-9._-]{1,62}$"),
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
