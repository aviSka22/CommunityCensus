"""The answer to a check-in, put together from its parts."""

from typing import Any

from pydantic import BaseModel, create_model

from app.modules.sync.checkin.part import CheckIn, Part
from app.modules.sync.checkin.parts import PARTS


def _fields_of(parts: tuple[Part, ...]) -> dict[str, Any]:
    fields: dict[str, Any] = {}
    for part in parts:
        for name, field in part.fields.model_fields.items():
            if name in fields:
                raise ValueError(f"two parts of a check-in answer {name}")
            if not part.on_credential and field.get_default() is not None:
                raise ValueError(f"a phone that is not told {name} would read something in it")
            fields[name] = (field.annotation, field)
    return fields


CheckinAnswer = create_model(
    "CheckinAnswer",
    __doc__="What is new since the markers that the phone sent. A phone that shows only its upload "
    "credential gets the first fields, up to `resend`, and is told nothing of the others.",
    **_fields_of(PARTS),
)


def assemble(check_in: CheckIn) -> BaseModel:
    """A ``CheckinAnswer`` with what each part set. It is worked out afresh each time (PA-33)."""
    signed_in = check_in.uploader.auth_mode == "session"
    given: dict[str, Any] = {}
    for part in PARTS:
        if signed_in or part.on_credential:
            settled = part.settle(check_in)
            given |= {name: getattr(settled, name) for name in settled.model_fields_set}
    return CheckinAnswer(**given)
