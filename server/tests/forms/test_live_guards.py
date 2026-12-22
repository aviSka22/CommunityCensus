"""What live refuses: words that nobody has read, made-up names, and a start that comes too soon."""

import os
import re
from datetime import timedelta

import psycopg
import pytest
from psycopg import sql
from sqlalchemy import Engine
from tools.i18n.texts import read_texts

from app.core.actor import acting_as
from app.core.settings.change import change as change_setting
from app.modules.forms.publish import NotForLiveError
from app.modules.forms.review import Review, committed_review, notice_hash
from app.modules.forms.validate import hash_of
from app.start import settings_or_refusal
from tests.conftest import STARTING_ENVIRONMENT
from tests.databases import CensusDatabase
from tests.forms.conftest import NOW, OPERATOR, Forms, Refused
from tests.forms.samples import (
    VERSION_1,
    added,
    changed,
    form_of,
    next_after,
    option,
    question,
    real_and_final,
)

FINAL = changed(VERSION_1, real_and_final)
CONSENT = form_of(FINAL).consent
NOTICE_ID, NOTICE_HASH = "form:notice.1", notice_hash(CONSENT)
# As ``tools/i18n mark-reviewed`` writes it when a reader has marked every row of the sheet.
ALL_KANNADA = {text.id: text.kn_hash for text in read_texts() if text.source == "form"}
ALL_READ = Review(ALL_KANNADA, {"1": NOTICE_HASH})
ADDED = added(1)


def without(key: str) -> Review:
    return Review({name: mark for name, mark in ALL_KANNADA.items() if name != key}, ALL_READ.legal)


# What is missing, and how live names it.
HELD_BACK: list[tuple[bytes, Review, dict[str, int]]] = [
    (changed(FINAL, lambda form: option(form, "land", "none").update(placeholder=True)),
     ALL_READ, {"placeholder": 1}),
    (changed(FINAL, lambda form: option(form, "sub_community", "sc26").update(placeholder=True)),
     ALL_READ, {"placeholder": 1}),
    (FINAL, without(NOTICE_ID), {"notice_not_reviewed": 1}),
    (FINAL, Review(ALL_KANNADA, {}), {"notice_not_reviewed": 1}),
    (FINAL, without("form:question.head_name"), {"label_not_reviewed": 1}),
    (FINAL, without("form:option.ration_card.apl"), {"label_not_reviewed": 1}),
    (FINAL, without("form:sub_community.sc01"), {"label_not_reviewed": 1}),
    # A wording that changed after it was read has not been read.
    (changed(FINAL, lambda form: question(form, "head_name")["label"].update(kn="ಮುಖ್ಯಸ್ಥರು")),
     ALL_READ, {"label_not_reviewed": 1}),
]  # fmt: skip


@pytest.fixture
def live(forms: Forms) -> Forms:
    return forms.on(live=True)


@pytest.mark.parametrize(("file", "review", "reasons"), HELD_BACK)
def test_live_takes_such_a_version_only_as_withdrawn(
    live: Forms, file: bytes, review: Review, reasons: dict[str, int]
) -> None:
    live = live.on(review=review)
    with pytest.raises(NotForLiveError) as refused:
        live.load(file)
    assert refused.value.reasons == reasons
    assert live.rows("SELECT FROM form_version") == []
    assert live.audit() == []
    assert live.load(file, as_withdrawn=True).status == "withdrawn"


@pytest.mark.parametrize(("file", "review", "reasons"), HELD_BACK)
def test_the_first_version_comes_as_withdrawn_when_it_may_not_be_used(
    live: Forms, file: bytes, review: Review, reasons: dict[str, int]
) -> None:
    version = live.on(review=review).load_base(file)
    assert reasons
    assert version is not None
    assert version.status == "withdrawn"
    assert version.starts_at is None


def test_a_version_that_was_read_and_has_no_made_up_name_comes_as_published(live: Forms) -> None:
    version = live.on(review=ALL_READ).load_base(FINAL)
    assert version is not None
    assert (version.status, version.starts_at) == ("published", NOW)
    marks = live.rows("SELECT kn_reviewed, legal_reviewed FROM consent_notice")
    assert [tuple(row) for row in marks] == [(True, True)]


def test_a_later_version_is_held_to_the_same(live: Forms) -> None:
    live = live.on(review=ALL_READ)
    live.load_base(FINAL)
    more = next_after(FINAL, lambda form: form["questions"].append(ADDED))
    with pytest.raises(NotForLiveError, match=r"only as withdrawn: label_not_reviewed \(1\)$"):
        live.load(more)
    read = {**ALL_KANNADA, "form:question.q001": hash_of(ADDED["label"]["kn"])}
    version = live.on(review=Review(read, ALL_READ.legal)).load(more)
    assert version.status == "testing"


def test_a_mark_of_a_notice_is_added_and_never_taken_away(live: Forms) -> None:
    live.on(review=Review(ALL_KANNADA, {})).load_base(FINAL)
    marks = "SELECT kn_reviewed, legal_reviewed FROM consent_notice"
    assert [tuple(row) for row in live.rows(marks)] == [(True, False)]
    second = next_after(FINAL)
    live.on(review=Review({}, ALL_READ.legal)).load(second, as_withdrawn=True)
    assert [tuple(row) for row in live.rows(marks)] == [(True, True)]


def test_live_keeps_48_hours_whatever_the_setting_says(live: Forms, refused: Refused) -> None:
    live = live.on(review=ALL_READ)
    live.load_base(FINAL)
    live.load(next_after(FINAL))
    hasty = live.on(lead_hours=1)
    early = NOW + timedelta(hours=47, minutes=59)
    assert refused(lambda: hasty.publish(2, early)) == "start_too_soon"
    assert hasty.publish(2, NOW + timedelta(hours=48)).status == "published"


def test_live_may_ask_for_more_than_48_hours(live: Forms, refused: Refused) -> None:
    live = live.on(review=ALL_READ, lead_hours=72)
    live.load_base(FINAL)
    live.load(next_after(FINAL))
    assert refused(lambda: live.publish(2, NOW + timedelta(hours=71))) == "start_too_soon"
    assert live.publish(2, NOW + timedelta(hours=72)).status == "published"


@pytest.mark.parametrize(
    ("environment", "hours", "starts"),
    [("live", 47, False), ("live", 48, True), ("live", 72, True), ("test", 0, True)],
)
def test_a_live_server_does_not_start_with_a_shorter_lead(
    database: CensusDatabase,
    engine: Engine,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    environment: str,
    hours: int,
    starts: bool,
) -> None:
    with acting_as(OPERATOR):
        change_setting(engine, "form_start_lead_hours", hours)
    with psycopg.connect(database.admin, autocommit=True) as admin:
        # The databases of the tests answer before they have stored, which live refuses too.
        name = sql.Identifier(database.name)
        admin.execute(sql.SQL("ALTER DATABASE {} SET synchronous_commit = on").format(name))
    for given in list(os.environ):
        monkeypatch.delenv(given)
    settings = {"ENVIRONMENT": environment, "DATABASE_URL_APP": database.app}
    for given, value in {**STARTING_ENVIRONMENT, **settings}.items():
        monkeypatch.setenv(given, value)
    assert (settings_or_refusal() is not None) == starts
    assert ("form_start_lead_hours is under 48" in capsys.readouterr().err) != starts


def test_the_committed_marks_can_be_read_and_version_1_stays_off_live(live: Forms) -> None:
    """Its names are made up. The committee's own come with a later version (D4)."""
    review = committed_review()
    assert all(re.fullmatch("[0-9a-f]{64}", mark) for mark in review.legal.values())
    assert {int(number) for number in review.legal} <= {1}
    with pytest.raises(NotForLiveError) as refused:
        live.on(review=review).load(VERSION_1)
    assert refused.value.reasons["placeholder"] > 26
