"""Read the settings and refuse to start on a bad one, naming it and never its value."""

from collections.abc import Mapping

from pydantic import ValidationError

from app.core.config.settings import Declaring, Settings, declared_settings


class ConfigurationError(Exception):
    """The server cannot start. The message names each bad setting and holds no value."""

    def __init__(self, problems: list[str]) -> None:
        self.problems = problems
        super().__init__("The server cannot start. " + " ".join(problems))


def load_settings(environ: Mapping[str, str]) -> Settings:
    """The settings of the API and the worker."""
    return load(Settings, environ)


def load[S: Declaring](model: type[S], environ: Mapping[str, str]) -> S:
    """Check every declared setting. A setting that is present but empty counts as not set."""
    declared = declared_settings(model)
    given = {
        field: environ[flags.name] for field, flags in declared.items() if environ.get(flags.name)
    }
    problems = [
        f"{flags.name} is missing."
        for field, flags in declared.items()
        if flags.required and field not in given
    ]
    problems += [
        f"{name} may not be given here." for name in model.never_given if environ.get(name)
    ]
    problems += model.disagreements(given)
    if given.get("environment") == "live":
        problems += [
            f"{declared[field].name} is for development only and may not be set on live."
            for field in given
            if declared[field].development_only
        ]

    settings: S | None = None
    try:
        settings = model.model_validate(given)
    except ValidationError as error:
        # Only the field is read from the error: its text can hold the value.
        wrong = {str(detail["loc"][0]) for detail in error.errors(include_input=False)}
        problems += [
            f"{flags.name} has a value of the wrong type or outside its limits."
            for field, flags in declared.items()
            if field in wrong and field in given
        ]
    if problems or settings is None:
        raise ConfigurationError(problems)
    return settings
