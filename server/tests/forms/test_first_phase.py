"""The phones of the first phase have a form of their own, written into the app (S07). Their records
say form 1 and notice 1, so version 1 has to be that form for as long as a record is kept.
"""

import json
import re
from pathlib import Path

from app.modules.forms.models import Words
from app.modules.forms.review import notice_hash
from app.modules.forms.validate import hash_of
from tests.forms.samples import FOLDER, VERSION_1, form_of

APP = Path(__file__).resolve().parents[3] / "apps/mobile/src"
FIXED_FORM = (APP / "services/collection/fixed-form.ts").read_text("utf-8")
ONE = form_of(VERSION_1)
QUESTIONS = {asked.code: asked for asked in ONE.questions}


def words(key: str) -> Words:
    """As the app shows them."""
    if key.startswith("glossary."):
        glossary = json.loads((APP / "i18n/glossary.json").read_text("utf-8"))
        return Words(**{one: glossary[key.removeprefix("glossary.")][one] for one in ("kn", "en")})
    return Words(
        **{
            one: json.loads((APP / f"i18n/{one}.json").read_text("utf-8"))[key]
            for one in ("kn", "en")
        }
    )


def test_their_records_name_version_1_and_notice_1() -> None:
    assert "export const FORM_VERSION = 1;" in FIXED_FORM
    assert "export const NOTICE_VERSION = 1;" in FIXED_FORM
    assert (ONE.version_no, ONE.consent.notice_version) == (1, 1)


def test_notice_1_has_the_words_of_their_consent_screen() -> None:
    screen = (APP / "screens/collection/Consent.tsx").read_text("utf-8")
    keys = re.findall(r"^  '(consent\.notice_\w+)',$", screen, re.MULTILINE)
    assert len(keys) == 6
    lines = [words(key) for key in keys]
    assert ONE.consent.text == Words(
        kn="\n".join(line.kn for line in lines), en="\n".join(line.en for line in lines)
    )


def test_every_question_of_theirs_is_the_same_question_in_version_1() -> None:
    """With the same words, and as mandatory. The options are those of the file of the codes."""
    asked = re.findall(r"question\('(\w+)', (true|false), '([\w.]+)'\)", FIXED_FORM)
    assert len(asked) == 11
    for code, mandatory, key in asked:
        question = QUESTIONS[code]
        assert (question.label, question.mandatory) == (words(key), mandatory == "true"), code
        for option in question.options or ():
            if question.type == "single_choice":
                refusal = option.code == "not_said"
                shown = words("glossary.not_said" if refusal else f"household.{code}.{option.code}")
                assert (option.kn, option.en) == (shown.kn, shown.en), (code, option.code)
    # The rest is what they were not asked: the people of the family, and who answered.
    others = QUESTIONS.keys() - {code for code, _, _ in asked}
    assert {code for code in others if QUESTIONS[code].scope == "household"} == {"respondent"}


def test_a_version_and_a_notice_never_change_once_phones_have_them() -> None:
    """A change is a new version, or a new notice. Until the first real record is kept, and only
    until then, these two lines may be renewed together with the file.
    """
    forms = {path.name: hash_of(path.read_text("utf-8")) for path in FOLDER.glob("form-v*.json")}
    assert forms == {
        "form-v0001.json": "294e874082f87ebbc2b32299a73d64fecc30901c24aab337e87ba5b9e54c9a4e",
    }
    assert notice_hash(ONE.consent) == (
        "fd8e4bbcc7d1cc9437ae6a870b0a96f74d28b9b092624bbf903fde75783b4878"
    )
