"""Loading, publishing and withdrawing a version."""

import hashlib
import threading
import uuid
from collections.abc import Callable
from datetime import timedelta

import pytest
from sqlalchemy import Engine
from tools.synthetic.members import add_member

from app.core.actor import acting_as
from app.core.db import transaction
from app.modules.forms import publish as change
from app.modules.forms.validate import RefusedFormError
from tests.forms.conftest import NOW, OPERATOR, Forms, Refused
from tests.forms.samples import (
    VERSION_1,
    VERSION_2,
    Content,
    added,
    changed,
    form_of,
    next_after,
    question,
)

VERSIONS = """
    SELECT version_no, based_on, status, starts_at, loaded_at, loaded_by, published_at,
           published_by, withdrawn_at, withdrawn_by, created_seq, change_seq
    FROM form_version ORDER BY version_no
"""
NOBODY = (None, None)
BY = "synthetic.operator"


def test_the_first_version_is_in_use_at_once(forms: Forms) -> None:
    version = forms.load_base()
    assert version is not None
    assert (version.number, version.status, version.starts_at) == (1, "published", NOW)
    assert [tuple(row) for row in forms.rows(VERSIONS)] == [
        (1, None, "published", NOW, NOW, BY, NOW, BY, *NOBODY, 1, 1)
    ]
    kept = forms.rows("""
        SELECT definition_text, definition_hash, consent_notice_version, changes_core,
               added_question_count
        FROM form_version
    """)[0]
    assert kept.definition_text.encode("utf-8") == VERSION_1
    assert kept.definition_hash == hashlib.sha256(VERSION_1).hexdigest() == version.hash
    assert (kept.consent_notice_version, kept.changes_core, kept.added_question_count) == (
        1, True, 0,
    )  # fmt: skip
    assert forms.later(hours=1).load_base() is None
    assert forms.audit() == [
        ("form.version_loaded", {"version": 1, "hash": version.hash, "status": "published"})
    ]


def test_a_version_goes_from_testing_to_published_to_withdrawn(forms: Forms) -> None:
    forms.load_base()
    loaded = forms.later(days=1).load(VERSION_2)
    assert (loaded.number, loaded.status, loaded.starts_at) == (2, "testing", None)
    starts_at = NOW + timedelta(days=5)
    published = forms.later(days=2).publish(2, starts_at)
    assert (published.status, published.starts_at) == ("published", starts_at)
    withdrawn = forms.later(days=9).withdraw(2)
    assert (withdrawn.status, withdrawn.starts_at) == ("withdrawn", starts_at)
    assert tuple(forms.rows(VERSIONS)[1]) == (
        2, 1, "withdrawn", starts_at, NOW + timedelta(days=1), BY, NOW + timedelta(days=2), BY,
        NOW + timedelta(days=9), BY, 2, 4,
    )  # fmt: skip
    what = {"version": 2, "hash": hashlib.sha256(VERSION_2).hexdigest()}
    assert forms.audit()[1:] == [
        ("form.version_loaded", {**what, "status": "testing"}),
        ("form.version_published", what),
        ("form.version_withdrawn", what),
    ]
    named = forms.rows("SELECT DISTINCT actor_type, actor_label FROM audit_event")
    assert [tuple(row) for row in named] == [("technical", BY)]


def test_the_same_command_again_changes_nothing(forms: Forms) -> None:
    starts_at = NOW + timedelta(hours=48)
    forms.load_base()
    forms.load(VERSION_2)
    forms.publish(2, starts_at)

    def stands() -> tuple[object, ...]:
        last_number = forms.one("SELECT last_value FROM form_change_seq")
        return forms.rows(VERSIONS), forms.audit(), last_number

    before, again = stands(), forms.later(days=30)
    assert again.load_base() is None
    assert not again.load(VERSION_2).changed
    assert not again.load(VERSION_2, as_withdrawn=True).changed
    assert not again.publish(2, starts_at).changed
    assert stands() == before
    again.withdraw(2)
    before = stands()
    assert not again.later(days=1).withdraw(2).changed
    assert stands() == before


def test_a_start_is_48_hours_away_or_more(forms: Forms, refused: Refused) -> None:
    forms.load_base()
    forms.load(VERSION_2)
    soon = NOW + timedelta(hours=48)
    minute, moment = timedelta(minutes=1), timedelta(microseconds=1)
    assert refused(lambda: forms.publish(2, soon - minute)) == "start_too_soon"
    assert refused(lambda: forms.publish(2, soon - moment)) == "start_too_soon"
    assert refused(lambda: forms.publish(2, NOW)) == "start_too_soon"
    assert forms.one("SELECT status FROM form_version WHERE version_no = 2") == "testing"
    assert forms.publish(2, soon).starts_at == soon


def test_what_is_published_or_withdrawn_stays_so(forms: Forms, refused: Refused) -> None:
    forms.load_base()
    assert refused(lambda: forms.publish(2)) == "unknown_version"
    assert refused(lambda: forms.withdraw(2)) == "unknown_version"
    forms.load(VERSION_2)
    first = forms.publish(2).starts_at
    assert first is not None
    assert refused(lambda: forms.publish(2, first + timedelta(days=1))) == "already_published"
    forms.withdraw(2)
    assert refused(lambda: forms.publish(2, first)) == "already_withdrawn"


def test_a_version_that_is_only_tried_out_can_be_withdrawn(forms: Forms) -> None:
    forms.load_base()
    forms.load(VERSION_2)
    assert forms.withdraw(2).status == "withdrawn"
    row = forms.rows("SELECT starts_at, published_at FROM form_version WHERE version_no = 2")[0]
    assert tuple(row) == NOBODY


def test_the_last_version_in_use_stays_in_use(forms: Forms, refused: Refused) -> None:
    forms.load_base()
    assert refused(lambda: forms.withdraw(1)) == "last_usable"
    forms.load(VERSION_2)
    assert refused(lambda: forms.withdraw(1)) == "last_usable"
    starts_at = forms.publish(2).starts_at
    assert starts_at is not None
    # Until the next one starts, nobody could begin a form.
    before = forms.on(now=starts_at - timedelta(seconds=1))
    assert refused(lambda: before.withdraw(1)) == "last_usable"
    after = forms.on(now=starts_at)
    assert after.withdraw(1).status == "withdrawn"
    assert refused(lambda: after.withdraw(2)) == "last_usable"


def test_a_version_that_has_not_started_can_always_be_withdrawn(forms: Forms) -> None:
    """A mistake found in time must not start, whatever else is in use."""
    forms.load(VERSION_1, as_withdrawn=True)
    forms.load(VERSION_2)
    forms.publish(2)
    assert forms.withdraw(2).status == "withdrawn"


def test_another_file_with_a_used_number_is_refused(forms: Forms) -> None:
    forms.load_base()
    forms.load(VERSION_2)
    for file in (
        changed(VERSION_2),
        changed(VERSION_2, lambda form: form["questions"].pop()),
        changed(VERSION_1),
    ):
        with pytest.raises(RefusedFormError) as error:
            forms.load(file)
        assert "wrong_version_no" in {finding.code for finding in error.value.findings}
    assert forms.one("SELECT count(*) FROM form_version") == 2


def test_nine_added_questions_are_told_and_loaded(forms: Forms) -> None:
    forms.load_base()
    more = changed(
        VERSION_2, lambda form: form["questions"].extend(added(number) for number in range(4, 10))
    )
    version = forms.load(more)
    assert [warning.code for warning in version.warnings] == ["many_added_questions"]
    assert version.status == "testing"
    assert forms.one("SELECT added_question_count FROM form_version WHERE version_no = 2") == 9


def test_the_parts_of_the_first_version_are_rows(forms: Forms) -> None:
    forms.load_base()
    one = form_of(VERSION_1)
    questions = forms.rows("""
        SELECT code, scope, type, core, first_version, label_kn, label_en, updated_in_version
        FROM question
    """)
    assert {tuple(row) for row in questions} == {
        (asked.code, asked.scope, asked.type, True, 1, asked.label.kn, asked.label.en, 1)
        for asked in one.questions
    }
    options = forms.rows("SELECT * FROM option")
    assert {tuple(row) for row in options} == {
        (asked.code, choice.code, choice.kn, choice.en, 1, None, choice.placeholder)
        for asked in one.questions
        for choice in asked.options or ()
    }
    names = forms.rows("SELECT * FROM sub_community ORDER BY position")
    assert [tuple(row) for row in names] == [
        (name.code, name.kn, name.en, place, name.code == "other", name.placeholder, 1, None)
        for place, name in enumerate(one.lists.sub_community, start=1)
    ]


def test_a_later_version_renews_the_rows(forms: Forms) -> None:
    """Each has the wording of the newest version, and says which one brought or retired it."""
    forms.load_base()

    def reword(form: Content) -> None:
        question(form, "own_mobile")["label"]["en"] = "Own mobile"
        example = {"code": "sc27", "kn": "ಉದಾಹರಣೆ ಎರಡು", "en": "Example two"}
        form["lists"]["sub_community"].insert(1, example)

    second = changed(VERSION_2, reword)
    forms.load(second)
    # What was retired keeps the version in which that was done.
    forms.load(next_after(second))

    questions = """
        SELECT label_en, core, register_column, first_version, updated_in_version
        FROM question WHERE code = :code
    """
    assert [
        tuple(*forms.rows(questions, code=code)) for code in ("name", "own_mobile", "q003")
    ] == [
        ("Name", True, "name", 1, 1),
        ("Own mobile", True, "mobile", 1, 2),
        ("Which work?", False, None, 2, 2),
    ]
    options = """
        SELECT code, first_version, retired_in_version, placeholder FROM option
        WHERE question_code IN ('house_type', 'q002') ORDER BY question_code, code
    """
    assert [tuple(row) for row in forms.rows(options)] == [
        ("kutcha", 1, 2, True),
        ("pucca", 1, None, True),
        ("semi_pucca", 1, None, True),
        ("light", 2, None, False),
        ("machine", 2, None, False),
        ("pump", 2, None, False),
    ]
    names = """
        SELECT code, name_en, position, placeholder, first_version FROM sub_community
        WHERE position <= 3 ORDER BY position
    """
    assert [tuple(row) for row in forms.rows(names)] == [
        ("sc01", "Example one", 1, False, 1),
        ("sc27", "Example two", 2, False, 2),
        ("sc02", "Sub-community 02", 3, True, 1),
    ]


def test_every_core_column_exists_in_the_register(forms: Forms) -> None:
    forms.load_base()
    missing = forms.rows("""
        SELECT code FROM question
        WHERE register_column IS NOT NULL AND NOT EXISTS (
            SELECT FROM information_schema.columns
            WHERE column_name = register_column
              AND table_name = CASE scope WHEN 'member' THEN 'person' ELSE 'household' END)
    """)
    assert missing == []
    assert forms.one("SELECT count(*) FROM question WHERE register_column IS NULL") == 1


def test_a_new_notice_is_a_new_row(forms: Forms) -> None:
    forms.load_base()
    forms.load(
        changed(
            VERSION_2,
            lambda form: form["consent"].update(
                notice_version=2, text={"kn": "ಹೊಸ ಮಾತು.", "en": "New words."}
            ),
        )
    )
    rows = forms.rows("SELECT * FROM consent_notice ORDER BY version")
    first, second = form_of(VERSION_1).consent.text, ("ಹೊಸ ಮಾತು.", "New words.")
    assert [tuple(row)[:3] for row in rows] == [(1, first.kn, first.en), (2, *second)]
    assert [tuple(row)[4:] for row in rows] == [(False, False, NOW)] * 2


def test_the_test_group_is_a_mark_on_the_member(
    engine: Engine, forms: Forms, refused: Refused
) -> None:
    member = uuid.uuid4()
    with transaction(engine) as db:
        add_member(db, member, phone=member)

    def put(*, in_group: bool, whom: uuid.UUID = member) -> bool:
        with acting_as(OPERATOR), transaction(engine) as db:
            return change.set_test_group(db, whom, in_group=in_group)

    done = [put(in_group=wanted) for wanted in (False, True, True, False)]
    assert done == [False, True, False, True]
    assert refused(lambda: put(in_group=True, whom=uuid.uuid4())) == "unknown_member"
    rows = forms.rows(
        "SELECT subject_type, subject_id, action, detail FROM audit_event ORDER BY id"
    )
    assert [tuple(row) for row in rows] == [
        ("member", member, "form.test_group_changed", {"in_group": wanted})
        for wanted in (True, False)
    ]


@pytest.mark.parametrize("what", ["load", "publish", "withdraw"])
def test_change_numbers_are_committed_in_their_order(forms: Forms, what: str) -> None:
    """Whoever changes the form waits for the one before, and so no phone can pass a change that
    it has not seen. The changes are of two versions, which no lock on a row would keep apart.
    """
    third = next_after(VERSION_2)
    forms.load_base()
    forms.load(VERSION_2)
    forms.load(third)
    attempts: dict[str, Callable[[], object]] = {
        "load": lambda: forms.load(next_after(third)),
        "publish": lambda: forms.publish(3),
        "withdraw": lambda: forms.withdraw(3),
    }
    done = threading.Event()

    def attempt() -> None:
        attempts[what]()
        done.set()

    with acting_as(OPERATOR), transaction(forms.engine) as db:
        change.publish(db, 2, NOW + timedelta(days=2), live=False, lead_hours=48, now=NOW)
        other = threading.Thread(target=attempt)
        other.start()
        assert not done.wait(0.5)
    other.join(10)
    assert done.is_set()
    numbers = forms.rows("SELECT version_no FROM form_version ORDER BY change_seq DESC")
    assert [row.version_no for row in numbers][:2] == [4 if what == "load" else 3, 2]
