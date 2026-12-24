"""The phones of the first phase had a form of their own, written into the app (S07). Their records
say form 1 and notice 1, so version 1 has to be that form for as long as a record is kept.

fixtures/first-phase-form.json is what that form showed, taken from its source when it left the app
(S12).
"""

import json
from pathlib import Path

from app.modules.forms.models import Words
from app.modules.forms.review import notice_hash
from app.modules.forms.validate import hash_of
from tests.forms.samples import FOLDER, VERSION_1, form_of

THEIRS = json.loads(
    (Path(__file__).with_name("fixtures") / "first-phase-form.json").read_text("utf-8")
)
ONE = form_of(VERSION_1)
QUESTIONS = {asked.code: asked for asked in ONE.questions}


def test_their_records_name_version_1_and_notice_1() -> None:
    assert (THEIRS["form_version"], THEIRS["notice_version"]) == (1, 1)
    assert (ONE.version_no, ONE.consent.notice_version) == (1, 1)


def test_notice_1_has_the_words_of_their_consent_screen() -> None:
    lines = [Words(**line) for line in THEIRS["notice"]]
    assert len(lines) == 6
    assert ONE.consent.text == Words(
        kn="\n".join(line.kn for line in lines), en="\n".join(line.en for line in lines)
    )


def test_every_question_of_theirs_is_the_same_question_in_version_1() -> None:
    """With the same words, and as mandatory. The options are those of the file of the codes."""
    asked = THEIRS["questions"]
    assert len(asked) == 11
    for one in asked:
        question = QUESTIONS[one["code"]]
        assert (question.label, question.mandatory) == (Words(**one["label"]), one["mandatory"])
        if question.type == "single_choice":
            options = [
                {"code": option.code, "kn": option.kn, "en": option.en}
                for option in question.options or ()
            ]
            assert options == one["options"], one["code"]
    # The rest is what they were not asked: the people of the family, and who answered.
    others = QUESTIONS.keys() - {one["code"] for one in asked}
    assert {code for code in others if QUESTIONS[code].scope == "household"} == {"respondent"}


def test_a_version_and_a_notice_never_change_once_phones_have_them() -> None:
    """A change is a new version, or a new notice. Until the first real record is kept, and only
    until then, these two lines may be renewed together with the file.
    """
    forms = {path.name: hash_of(path.read_text("utf-8")) for path in FOLDER.glob("form-v*.json")}
    assert forms == {
        "form-v0001.json": "50587b50b2c2d92f668aaf96bfe41bb40e447d7b95a86c07c3553ada519333fd",
    }
    assert notice_hash(ONE.consent) == (
        "fd8e4bbcc7d1cc9437ae6a870b0a96f74d28b9b092624bbf903fde75783b4878"
    )
