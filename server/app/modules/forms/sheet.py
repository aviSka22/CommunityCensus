"""A version of the form as a table in both languages, for the committee and the native reader."""

from collections.abc import Iterator

from app.modules.forms.models import Form, Option, Question
from app.modules.forms.review import notice_hash
from app.modules.forms.validate import CheckedForm

_ASKED_WHEN = {"has": "is", "has_not": "is not"}


def sheet_of(checked: CheckedForm) -> str:
    """Markdown, which reads well as plain text too."""
    form, consent = checked.form, checked.form.consent
    lines = [
        f"# Form version {form.version_no}",
        "",
        f"Hash: {checked.hash}",
        "",
        f"## Consent notice {consent.notice_version}",
        "",
        f"Hash: {notice_hash(consent)}",
        "",
        "| English | Kannada |",
        "| --- | --- |",
        _row(consent.text.en, consent.text.kn),
        "",
        "## Questions",
        "",
        "| Code | English | Kannada | Asked |",
        "| --- | --- | --- | --- |",
        *_questions(form),
        "",
        "## Sub-communities",
        "",
        "| Code | English | Kannada | Mark |",
        "| --- | --- | --- | --- |",
        *(_row(name.code, name.en, name.kn, _marks(name)) for name in form.lists.sub_community),
    ]
    return "\n".join(lines) + "\n"


def _questions(form: Form) -> Iterator[str]:
    for question in form.questions:
        label = question.label
        yield _row(f"**{question.code}**", label.en, label.kn, _asked(question))
        for option in question.options or ():
            yield _row(option.code, option.en, option.kn, _marks(option))


def _asked(question: Question) -> str:
    step = "each member" if question.scope == "member" else f"step {question.step or 'household'}"
    said = [step, question.type, "must be answered" if question.mandatory else "may be left out"]
    if question.ask_age is not None:
        least, most = question.ask_age.min, question.ask_age.max
        said.append(f"age {least or 0} and over" if most is None else f"age {least or 0} to {most}")
    if question.condition is not None:
        when = question.condition
        said.append(f"only when {when.question} {_ASKED_WHEN[when.when]} {when.option}")
    if not question.core:
        said.append("added")
    return ", ".join(said)


def _marks(option: Option) -> str:
    marks = {"placeholder": option.placeholder, "retired": option.retired}
    return ", ".join(name for name, applies in marks.items() if applies)


def _row(*cells: str) -> str:
    escaped = (cell.replace("|", "\\|").replace("\n", "<br>") for cell in cells)
    return f"| {' | '.join(escaped)} |"
