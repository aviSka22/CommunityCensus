"""Every setting of the server, declared once with its type and its three flags."""

from dataclasses import dataclass
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, SecretStr

type Environment = Literal["development", "test", "live"]
type LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR"]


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


class Settings(BaseModel):
    """The checked settings. Add one here, and its name to ``ops/env/``; nowhere else."""

    model_config = ConfigDict(frozen=True, extra="forbid", hide_input_in_errors=True)

    environment: Annotated[Environment, Declared("ENVIRONMENT", required=True)]
    database_url_app: Annotated[
        SecretStr, Declared("DATABASE_URL_APP", required=True, secret=True), Field(min_length=1)
    ]
    api_host: Annotated[str, Declared("API_HOST")] = "127.0.0.1"
    api_port: Annotated[int, Declared("API_PORT"), Field(ge=1, le=65535)] = 8000
    log_level: Annotated[LogLevel, Declared("LOG_LEVEL")] = "INFO"
    api_docs_enabled: Annotated[bool, Declared("API_DOCS_ENABLED", development_only=True)] = False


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
