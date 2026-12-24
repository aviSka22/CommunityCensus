"""Whether a form file may become the next version of the form (master plan Part 7).

A question's code, scope and type never change, and nothing that was ever asked is taken away. So
a record made on an old version always means what it meant on that day. A file is held against the
version loaded last, which itself holds everything of the versions before it.
"""

import hashlib
import json
import re
from collections.abc import Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass
from types import MappingProxyType
from typing import NoReturn

from pydantic import BaseModel, ValidationError

from app.modules.forms.models import (
    ADDED_TYPES,
    CHOICE_TYPES,
    Ages,
    Form,
    Option,
    Question,
    Words,
)

LONGEST_FILE = 200_000
MANY_ADDED = 8

RULES: Mapping[str, str] = MappingProxyType({
    # The file by itself.
    "too_large": "the file is 200 KB or larger",
    "not_utf8": "the file is not plain UTF-8 text",
    "not_json": "the file is not JSON",
    "key_twice": "this name is written twice in one place, and a reader would drop one of them",
    "wrong_format": "the format is not 1",
    "unknown_field": "format 1 has no such part",
    "bad_shape": "this part is missing or is not what format 1 says",
    "bad_code": "a code has lower-case letters, digits and underscores, and begins with a letter",
    "code_twice": "this code stands twice",
    "label_missing": "the text is missing in one of the two languages",
    "no_kannada_letter": "the Kannada text holds no Kannada letter",
    "options_missing": "a choice needs its options",
    "options_not_allowed": "only a choice has options of its own",
    "no_option_in_use": "every option is retired, so nothing can be chosen",
    "wrong_other_text": "the list has one entry with other_text, and it is the same one for ever",
    "step_not_allowed": "a member question has no step, and an added question is in step household",
    "steps_out_of_order": "the questions of an earlier step come first",
    "ask_age_not_allowed": "only a core member question has an age range",
    "bad_ages": "an age range has a least or a greatest age, and the least is not above the other",
    "type_not_allowed": "an added question cannot have this type",
    "wrong_consent_question": "this must be the yes_no question of step consent that it always was",
    # Conditions.
    "two_conditions": "a question has one condition at most",
    "condition_unknown_question": "the condition names no question of this form",
    "condition_wrong_scope": "a household question cannot depend on an answer of one member",
    "condition_on_later_question": "the condition names a question that is not asked before",
    "condition_not_a_choice": "the condition names a question without options",
    "condition_unknown_option": "the condition names no option of that question",
    # The file and the version before it.
    "wrong_version_no": "the number is not the next one",
    "wrong_based_on": "it must be based on the version loaded last",
    "question_removed": "a question of an earlier version is not there",
    "scope_changed": "the scope of a question never changes",
    "type_changed": "the type of a question never changes",
    "core_changed": "a question is core for ever or never",
    "core_question_added": "only version 1 brings core questions",
    "wrong_added_code": "an added question takes the next q with three digits that was never used",
    "option_removed": "an option of an earlier version is not there. Mark it retired",
    "retired_option_used_again": "a retired option stays retired. Take a new code",
    "placeholder_again": "an option that was real cannot become a placeholder",
    "notice_text_changed": "a notice never changes. A new wording takes the next notice_version",
    "wrong_notice_version": "a new notice takes the next number",
})  # fmt: skip
"""Every rule, and what the person who wrote the file is told."""

WARNINGS: Mapping[str, str] = MappingProxyType({
    "many_added_questions": f"more than {MANY_ADDED} added questions make a long visit",
    "label_changed": "the wording changed. Its meaning must be the same as before",
})  # fmt: skip

# On the screen the cards of the members stand between the household questions (PA-39).
_ORDER = {"consent": 0, "household": 1, "members": 3, "review": 4}
_OF_A_MEMBER = 2
_ADDED_CODE = re.compile(r"q[0-9]{3}")

type Notices = Mapping[int, Words]
"""Every notice that was ever loaded, by its number."""


@dataclass(frozen=True, slots=True)
class Finding:
    """A rule that is broken, or a warning, and where."""

    code: str
    place: str

    def __str__(self) -> str:
        return f"{self.code}: {self.place}: {({**RULES, **WARNINGS})[self.code]}"


class RefusedFormError(Exception):
    """The file cannot be the next version. Its text names the parts, and no wording."""

    def __init__(self, findings: Sequence[Finding]) -> None:
        super().__init__("\n".join(map(str, findings)))
        self.findings = tuple(findings)


@dataclass(frozen=True, slots=True)
class CheckedForm:
    """A file that may be loaded."""

    text: str
    form: Form
    changes_core: bool
    warnings: tuple[Finding, ...]

    @property
    def hash(self) -> str:
        """By which a phone knows that it holds this text and no other."""
        return hash_of(self.text)


def hash_of(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def check_file(file: bytes, before: Form | None, notices: Notices) -> CheckedForm:
    """Hold a file against format 1, against the version loaded last and against the notices.

    Raises ``RefusedFormError`` with everything that is wrong.
    """
    text = read_text(file)
    form = read_form(text)
    findings = [*_faults(form), *_forbidden_changes(form, before), *_notice_faults(form, notices)]
    if findings:
        raise RefusedFormError(findings)
    return CheckedForm(text, form, _changes_core(form, before), tuple(_warnings(form, before)))


def read_text(file: bytes) -> str:
    """The text as it will be kept: every byte of it."""
    if len(file) >= LONGEST_FILE:
        _refuse("too_large")
    try:
        text = file.decode("utf-8")
    except UnicodeDecodeError:
        _refuse("not_utf8")
    if text.startswith("\ufeff"):
        # A mark that some editors put before the text. Readers of JSON fail on it.
        _refuse("not_utf8")
    return text


def read_form(text: str) -> Form:
    """The parts of a file, each right by itself."""
    return read_as(Form, text)


def read_as[Shape: BaseModel](shape: type[Shape], text: str) -> Shape:
    """A file of format 1 of any kind. Raises ``RefusedFormError`` with what is wrong."""
    try:
        content = json.loads(text, object_pairs_hook=_each_name_once, parse_constant=_no_constant)
    except (json.JSONDecodeError, RecursionError):
        _refuse("not_json")
    number = content.get("format") if isinstance(content, dict) else None
    if type(number) is not int or number != 1:
        _refuse("wrong_format", "format")
    try:
        return shape.model_validate_json(text)
    except ValidationError as error:
        raise RefusedFormError(list(_shape_faults(error, content))) from None


def _refuse(rule: str, place: str = "the file") -> NoReturn:
    raise RefusedFormError([Finding(rule, place)])


def _each_name_once(pairs: list[tuple[str, object]]) -> dict[str, object]:
    found: dict[str, object] = {}
    for name, value in pairs:
        if name in found:
            _refuse("two_conditions" if name == "condition" else "key_twice", name)
        found[name] = value
    return found


def _no_constant(name: str) -> NoReturn:
    """``NaN`` and ``Infinity`` are not JSON, though Python reads them."""
    raise json.JSONDecodeError(name, name, 0)


def _shape_faults(error: ValidationError, content: object) -> Iterator[Finding]:
    for fault in error.errors(include_url=False, include_context=False, include_input=False):
        kind, place = fault["type"], fault["loc"]
        if kind == "missing" and place[-1] in {"kn", "en"}:
            rule = "label_missing"
        elif kind == "extra_forbidden":
            rule = "unknown_field"
        else:
            rule = kind if kind in RULES else "bad_shape"
        yield Finding(rule, _said(place, content))


def _said(place: Sequence[int | str], content: object) -> str:
    """``questions.ration_card.options.bpl.kn``: codes say more than numbers."""
    words = []
    for step in place:
        word = str(step)
        if isinstance(content, dict):
            content = content.get(step)
        elif isinstance(content, list) and isinstance(step, int):
            content = content[step]
            if isinstance(content, dict) and isinstance(content.get("code"), str):
                word = content["code"]
        words.append(word)
    return ".".join(words)


def _faults(form: Form) -> Iterator[Finding]:
    """What is wrong whatever version was before."""
    yield from _twice("questions", (question.code for question in form.questions))
    yield from _list_faults("lists.sub_community", form.lists.sub_community)
    if sum(name.other_text for name in form.lists.sub_community) != 1:
        yield Finding("wrong_other_text", "lists.sub_community")
    for question in form.questions:
        yield from _question_faults(question)
    yield from _step_faults(form)
    yield from _condition_faults(form)
    by_code = {question.code: question for question in form.questions}
    consent = form.consent
    for part in ("count_question", "contact_question"):
        asked = by_code.get(getattr(consent, part))
        if asked is None or not asked.core or (asked.step, asked.type) != ("consent", "yes_no"):
            yield Finding("wrong_consent_question", f"consent.{part}")


def _question_faults(question: Question) -> Iterator[Finding]:
    code = question.code
    if question.type in CHOICE_TYPES:
        if question.options:
            yield from _list_faults(f"{code}.options", question.options)
        else:
            yield Finding("options_missing", code)
    elif question.options is not None:
        yield Finding("options_not_allowed", code)
    ages = question.ask_age
    if ages is not None:
        if not question.core or question.scope != "member":
            yield Finding("ask_age_not_allowed", code)
        elif _is_no_range(ages):
            yield Finding("bad_ages", code)
    if question.step is not None and question.scope == "member":
        yield Finding("step_not_allowed", code)


def _is_no_range(ages: Ages) -> bool:
    if ages.min is None or ages.max is None:
        return ages.min is None and ages.max is None
    return ages.min > ages.max


def _list_faults(place: str, options: Sequence[Option]) -> Iterator[Finding]:
    yield from _twice(place, (option.code for option in options))
    if all(option.retired for option in options):
        yield Finding("no_option_in_use", place)


def _twice(place: str, codes: Iterable[str]) -> Iterator[Finding]:
    seen: set[str] = set()
    for code in codes:
        if code in seen:
            yield Finding("code_twice", f"{place}.{code}")
        seen.add(code)


def _step_faults(form: Form) -> Iterator[Finding]:
    reached = 0
    for question in form.questions:
        if question.scope == "household":
            order = _ORDER[question.step or "household"]
            if order < reached:
                yield Finding("steps_out_of_order", question.code)
            reached = max(reached, order)


def _condition_faults(form: Form) -> Iterator[Finding]:
    places = {
        question.code: (
            _OF_A_MEMBER if question.scope == "member" else _ORDER[question.step or "household"],
            # Within a step, the mandatory ones are asked first (PA-39).
            not question.mandatory,
            number,
        )
        for number, question in enumerate(form.questions)
    }
    by_code = {question.code: question for question in form.questions}
    for question in form.questions:
        condition = question.condition
        if condition is None:
            continue
        named = by_code.get(condition.question)
        if named is None:
            rule = "condition_unknown_question"
        elif named.scope == "member" and question.scope == "household":
            rule = "condition_wrong_scope"
        elif places[named.code] >= places[question.code]:
            rule = "condition_on_later_question"
        elif (options := _options_of(named, form)) is None:
            rule = "condition_not_a_choice"
        elif condition.option not in options:
            rule = "condition_unknown_option"
        else:
            continue
        yield Finding(rule, question.code)


def _options_of(question: Question, form: Form) -> set[str] | None:
    """What can be chosen, or None: nothing can."""
    if question.type == "yes_no":
        return {"yes", "no"}
    if question.type == "sub_community":
        return {name.code for name in form.lists.sub_community}
    if question.type in CHOICE_TYPES:
        return {option.code for option in question.options or ()}
    return None


def _forbidden_changes(form: Form, before: Form | None) -> Iterator[Finding]:
    """The rules that keep the meaning of what was collected."""
    last = before.version_no if before else 0
    if form.version_no != last + 1:
        yield Finding("wrong_version_no", "version_no")
    elif form.based_on != (last or None):
        yield Finding("wrong_based_on", "based_on")

    now = {question.code: question for question in form.questions}
    earlier = {question.code: question for question in before.questions} if before else {}
    for code, was in earlier.items():
        yield from _changes_of(was, now.get(code))
    for question in form.questions:
        if question.code not in earlier:
            if question.core and before:
                yield Finding("core_question_added", question.code)
            elif not question.core:
                yield from _added_faults(question)
    yield from _code_faults(form, earlier)
    if before:
        place = "lists.sub_community"
        yield from _lost_options(place, before.lists.sub_community, form.lists.sub_community)
        if _other_of(form) != _other_of(before) and len(_other_of(form)) == 1:
            yield Finding("wrong_other_text", place)
        for part in ("count_question", "contact_question"):
            if getattr(form.consent, part) != getattr(before.consent, part):
                yield Finding("wrong_consent_question", f"consent.{part}")


def _other_of(form: Form) -> list[str]:
    return [name.code for name in form.lists.sub_community if name.other_text]


def _changes_of(was: Question, now: Question | None) -> Iterator[Finding]:
    if now is None:
        yield Finding("question_removed", was.code)
        return
    if now.scope != was.scope:
        yield Finding("scope_changed", was.code)
    if now.core != was.core:
        yield Finding("core_changed", was.code)
    if now.type != was.type:
        yield Finding("type_changed", was.code)
    elif was.options and now.options:
        yield from _lost_options(f"{was.code}.options", was.options, now.options)
    if not was.core and not now.core:
        yield from _added_faults(now)


def _lost_options(place: str, was: Sequence[Option], now: Sequence[Option]) -> Iterator[Finding]:
    kept = {option.code: option for option in now}
    for option in was:
        found = kept.get(option.code)
        if found is None:
            yield Finding("option_removed", f"{place}.{option.code}")
            continue
        if option.retired and not found.retired:
            yield Finding("retired_option_used_again", f"{place}.{option.code}")
        if found.placeholder and not option.placeholder:
            yield Finding("placeholder_again", f"{place}.{option.code}")


def _added_faults(question: Question) -> Iterator[Finding]:
    if question.type not in ADDED_TYPES:
        yield Finding("type_not_allowed", question.code)
    if question.step not in {None, "household"}:
        yield Finding("step_not_allowed", question.code)


def _code_faults(form: Form, earlier: Mapping[str, Question]) -> Iterator[Finding]:
    """New added questions take the next free numbers, in whatever order they stand."""
    used = [int(code[1:]) for code in earlier if _ADDED_CODE.fullmatch(code)]
    new = {question.code for question in form.added if question.code not in earlier}
    first = max(used, default=0) + 1
    free = {f"q{number:03}" for number in range(first, first + len(new))}
    for code in sorted(new - free):
        yield Finding("wrong_added_code", code)


def _notice_faults(form: Form, notices: Notices) -> Iterator[Finding]:
    consent = form.consent
    known = notices.get(consent.notice_version)
    if known is not None:
        if known != consent.text:
            yield Finding("notice_text_changed", "consent.text")
    elif consent.notice_version != max(notices, default=0) + 1:
        yield Finding("wrong_notice_version", "consent.notice_version")


def _changes_core(form: Form, before: Form | None) -> bool:
    """Whether anything differs that the plan itself asks, or that is read out to the family."""

    def core(of: Form) -> tuple[object, ...]:
        return [question for question in of.questions if question.core], of.lists, of.consent

    return before is None or core(form) != core(before)


def _warnings(form: Form, before: Form | None) -> Iterator[Finding]:
    if len(form.added) > MANY_ADDED:
        yield Finding("many_added_questions", "questions")
    if before is None:
        return
    earlier = dict(_real_labels(before))
    for place, label in _real_labels(form):
        if place in earlier and earlier[place] != label:
            yield Finding("label_changed", place)


def _real_labels(form: Form) -> Iterator[tuple[str, tuple[str, str]]]:
    """Every wording whose meaning is fixed: a placeholder may still come to mean something else."""
    for question in form.questions:
        yield question.code, (question.label.kn, question.label.en)
        for option in question.options or ():
            if not option.placeholder:
                yield f"{question.code}.options.{option.code}", (option.kn, option.en)
    for name in form.lists.sub_community:
        if not name.placeholder:
            yield f"lists.sub_community.{name.code}", (name.kn, name.en)
