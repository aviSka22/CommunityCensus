"""Every wording of a form file, under a name that is the same in each version.

``tools/i18n`` loads this file by its path, so that a wording that a native reader has marked and
the wording that live asks for go by one name. It therefore uses nothing of the server.
"""

from collections.abc import Iterator, Mapping
from typing import Any, NamedTuple


class Label(NamedTuple):
    """One wording in both languages."""

    key: str
    en: str
    kn: str


def labels_of(form: Mapping[str, Any]) -> Iterator[Label]:
    """Of a file as JSON gives it: the notice, the questions, their options, the list."""
    consent = form["consent"]
    yield _label(f"notice.{consent['notice_version']}", consent["text"])
    for question in form["questions"]:
        code = question["code"]
        yield _label(f"question.{code}", question["label"])
        for option in question.get("options", ()):
            yield _label(f"option.{code}.{option['code']}", option)
    for name in form["lists"]["sub_community"]:
        yield _label(f"sub_community.{name['code']}", name)


def _label(key: str, words: Mapping[str, Any]) -> Label:
    return Label(key, words["en"], words["kn"])
