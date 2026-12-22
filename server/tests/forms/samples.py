"""Form files for the tests: the real version 1, a second version, and changes of both."""

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.modules.forms.models import Form
from app.modules.forms.validate import read_form

FOLDER = Path(__file__).resolve().parents[3] / "data/reference/forms"
VERSION_1 = (FOLDER / "form-v0001.json").read_bytes()
# Three added questions, a retired option, and one sub-community with a name of its own.
VERSION_2 = (Path(__file__).with_name("fixtures") / "form-v0002.json").read_bytes()

type Content = dict[str, Any]
type Change = Callable[[Content], object]


def form_of(file: bytes) -> Form:
    return read_form(file.decode("utf-8"))


def changed(file: bytes, *changes: Change) -> bytes:
    """The same file with something else in it."""
    content: Content = json.loads(file)
    for change in changes:
        change(content)
    return json.dumps(content, ensure_ascii=False, indent=2).encode("utf-8")


def next_after(file: bytes, *changes: Change) -> bytes:
    """The version after this one, which says the same, but for the changes."""
    number = form_of(file).version_no
    return changed(file, lambda form: form.update(version_no=number + 1, based_on=number), *changes)


def question(form: Content, code: str) -> Content:
    found: Content = next(asked for asked in form["questions"] if asked["code"] == code)
    return found


def option(form: Content, asked: str, code: str) -> Content:
    options = form["lists"][asked] if asked in form["lists"] else question(form, asked)["options"]
    found: Content = next(one for one in options if one["code"] == code)
    return found


def added(number: int, **parts: object) -> Content:
    """One more question of the data team, with no options and no condition."""
    return {
        "code": f"q{number:03}",
        "scope": "member",
        "type": "short_text",
        "core": False,
        "mandatory": False,
        "label": {"kn": "ಇನ್ನೊಂದು ಪ್ರಶ್ನೆ", "en": "One more question"},
        **parts,
    }


def real_and_final(form: Content) -> None:
    """As on the day when the committee has frozen the form: nothing is made up any more."""
    lists = [form["lists"]["sub_community"]]
    lists += [asked["options"] for asked in form["questions"] if "options" in asked]
    for options in lists:
        for one in options:
            one.pop("placeholder", None)
