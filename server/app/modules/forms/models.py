"""A form file of format 1, as ``data/reference/forms/format-1.schema.json`` describes it.

A fault inside one part is found here, under the name of the rule that it breaks. What needs the
whole form, or the version before it, is in ``validate.py``.
"""

import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field
from pydantic_core import PydanticCustomError

type Scope = Literal["household", "member"]
type Step = Literal["consent", "household", "members", "review"]
type QuestionType = Literal[
    "single_choice", "multi_choice", "number", "short_text", "date", "yes_no",
    "name", "mobile", "birth_or_age", "member_ref", "sub_community",
]  # fmt: skip

# Their options stand in the file.
CHOICE_TYPES = frozenset({"single_choice", "multi_choice"})
# The other five are for the questions of the plan only.
ADDED_TYPES = CHOICE_TYPES | {"number", "short_text", "date", "yes_no"}

_CODE = re.compile(r"[a-z][a-z0-9_]*")
_KANNADA_LETTER = re.compile("[\u0c85-\u0cb9\u0cdd\u0cde\u0ce0\u0ce1]")


def _code(given: str) -> str:
    if not _CODE.fullmatch(given):
        raise PydanticCustomError("bad_code", "not a code")
    return given


def _words(given: str) -> str:
    # A phone also takes U+FEFF for an empty place, and Python does not.
    if not given.replace("\ufeff", "").strip():
        raise PydanticCustomError("label_missing", "empty")
    return given


def _kannada(given: str) -> str:
    if not _KANNADA_LETTER.search(given):
        raise PydanticCustomError("no_kannada_letter", "not Kannada")
    return given


def _true(given: object) -> object:
    """A mark that does not apply is left out of the file. It is never ``false``."""
    if given is not True:
        raise PydanticCustomError("bad_shape", "a mark is true or is left out")
    return given


def _there(given: object) -> object:
    """So is a part that does not apply. It is never ``null``."""
    if given is None:
        raise PydanticCustomError("bad_shape", "a part is left out, not null")
    return given


def _one_condition(given: object) -> object:
    if isinstance(given, list) and len(given) > 1:
        raise PydanticCustomError("two_conditions", "one condition at most")
    return _there(given)


type Code = Annotated[str, AfterValidator(_code)]
type English = Annotated[str, AfterValidator(_words)]
type Kannada = Annotated[str, AfterValidator(_words), AfterValidator(_kannada)]
type Mark = Annotated[bool, BeforeValidator(_true)]
type Number = Annotated[int, Field(ge=1)]
type Age = Annotated[int, Field(ge=0)]
_IF_THERE = BeforeValidator(_there)


class _Part(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True, hide_input_in_errors=True)


class Words(_Part):
    """One text in both languages."""

    kn: Kannada
    en: English


class Option(Words):
    """One answer that can be chosen."""

    code: Code
    retired: Mark = False
    placeholder: Mark = False


class Name(Option):
    """One sub-community."""

    other_text: Mark = False


class Condition(_Part):
    """Ask only when an earlier question has, or has not, this option."""

    question: Code
    when: Literal["has", "has_not"]
    option: Code


class Ages(_Part):
    """In completed years, both ends included."""

    min: Annotated[Age | None, _IF_THERE] = None
    max: Annotated[Age | None, _IF_THERE] = None


class Question(_Part):
    code: Code
    scope: Scope
    step: Annotated[Step | None, _IF_THERE] = None
    type: QuestionType
    core: bool
    mandatory: bool
    ask_age: Annotated[Ages | None, _IF_THERE] = None
    condition: Annotated[Condition | None, BeforeValidator(_one_condition)] = None
    label: Words
    options: Annotated[list[Option] | None, _IF_THERE] = None


class Consent(_Part):
    notice_version: Number
    text: Words
    count_question: Code
    contact_question: Code


class Lists(_Part):
    sub_community: Annotated[list[Name], Field(min_length=1)]


class Form(_Part):
    """One version of the form."""

    format: Literal[1]
    version_no: Number
    based_on: Number | None
    consent: Consent
    lists: Lists
    questions: Annotated[list[Question], Field(min_length=1)]

    @property
    def added(self) -> list[Question]:
        """The questions that the plan itself does not name."""
        return [question for question in self.questions if not question.core]
