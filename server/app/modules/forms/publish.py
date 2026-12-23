"""Loading, publishing and withdrawing a version of the form (master plan Part 7).

Each change is one transaction with one entry in the audit trail, and doing it again changes
nothing. All of them take the form lock first: a phone asks for every change after the last
number that it has seen, so the numbers must be committed in their order.
"""

import hashlib
import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from typing import Literal

from sqlalchemy import TextClause, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import current_actor
from app.core.db import hold_form_lock
from app.modules.forms.models import Form, Option, Words
from app.modules.forms.review import Review, not_for_live, notice_hash, notice_marks
from app.modules.forms.validate import CheckedForm, Finding, check_file, read_form

type Status = Literal["testing", "published", "withdrawn"]
type Refusal = Literal[
    "unknown_version", "already_published", "already_withdrawn", "start_too_soon", "last_usable",
    "unknown_member", "places_missing",
]  # fmt: skip

REFUSALS: Mapping[Refusal, str] = {
    "unknown_version": "no such version is loaded",
    "already_published": "this version is published with another start. Withdraw it, and load the"
    " form again under the next number",
    "already_withdrawn": "this version is withdrawn for ever. Load the form again under the next"
    " number",
    "start_too_soon": "phones that are offline must get the version before it starts",
    "last_usable": "no other version is in use, so nobody could begin a form",
    "unknown_member": "there is no member with this ID",
    "places_missing": "this server does not have the state and its districts yet. Load the places"
    " first",
}

# On live a phone that is offline for two days still gets the version before it starts.
_LEAST_LEAD_HOURS = 48

# Where the register keeps the answer of a core question, when its column has another name. What
# has no column of its own yet stays in the stored record.
_COLUMN_OF: Mapping[str, str | None] = {
    "consent_count": None,
    "ration_card": "ration_card_type",
    "house_ownership": "house_tenure",
    "land": "land_band",
    "respondent": "respondent_person_id",
    "birth": "birth_date",
    "own_mobile": "mobile",
}

_LAST = text("SELECT definition_text FROM form_version ORDER BY version_no DESC LIMIT 1")
_NOTICES = text("SELECT version, text_kn, text_en FROM consent_notice")
_BY_NUMBER = text("""
    SELECT version_no, status, starts_at, definition_hash FROM form_version
    WHERE version_no = :version_no
""")
_BY_HASH = text("""
    SELECT version_no, status, starts_at, definition_hash FROM form_version
    WHERE definition_hash = :hash
""")
_OTHER_IN_USE = text("""
    SELECT EXISTS (
        SELECT FROM form_version
        WHERE status = 'published' AND starts_at <= :now AND version_no <> :version_no
    )
""")
_ADD_NOTICE = text("""
    INSERT INTO consent_notice (version, text_kn, text_en, text_hash, created_at)
    VALUES (:version, :kn, :en, :hash, :now) ON CONFLICT (version) DO NOTHING
""")
_MARK_NOTICE = text("""
    UPDATE consent_notice
    SET kn_reviewed = kn_reviewed OR :kn, legal_reviewed = legal_reviewed OR :legal
    WHERE version = :version AND (:kn AND NOT kn_reviewed OR :legal AND NOT legal_reviewed)
""")
_ADD_VERSION = text("""
    WITH number AS (SELECT nextval('form_change_seq') AS next)
    INSERT INTO form_version
        (version_no, based_on, status, definition_text, definition_hash, consent_notice_version,
         changes_core, added_question_count, loaded_at, loaded_by, starts_at, published_at,
         published_by, withdrawn_at, withdrawn_by, created_seq, change_seq)
    SELECT :version_no, :based_on, :status, :text, :hash, :notice, :changes_core, :added, :now,
        :by, CASE WHEN :published THEN CAST(:now AS timestamptz) END,
        CASE WHEN :published THEN CAST(:now AS timestamptz) END,
        CASE WHEN :published THEN :by END,
        CASE WHEN :withdrawn THEN CAST(:now AS timestamptz) END,
        CASE WHEN :withdrawn THEN :by END, next, next
    FROM number
""")
_PUT_QUESTION = text("""
    INSERT INTO question
        (code, scope, type, core, register_column, first_version, label_kn, label_en,
         updated_in_version)
    VALUES (:code, :scope, :type, :core, :column, :version_no, :kn, :en, :version_no)
    ON CONFLICT (code) DO UPDATE
    SET label_kn = excluded.label_kn, label_en = excluded.label_en,
        updated_in_version = excluded.updated_in_version
    WHERE (question.label_kn, question.label_en) IS DISTINCT FROM
        (excluded.label_kn, excluded.label_en)
""")
_PUT_OPTION = text("""
    INSERT INTO option
        (question_code, code, label_kn, label_en, first_version, retired_in_version, placeholder)
    VALUES (:question, :code, :kn, :en, :version_no, :retired_in, :placeholder)
    ON CONFLICT (question_code, code) DO UPDATE
    SET label_kn = excluded.label_kn, label_en = excluded.label_en,
        placeholder = excluded.placeholder,
        retired_in_version = coalesce(option.retired_in_version, excluded.retired_in_version)
""")
_PUT_NAME = text("""
    INSERT INTO sub_community
        (code, name_kn, name_en, position, is_other, placeholder, first_version,
         retired_in_version)
    VALUES (:code, :kn, :en, :position, :is_other, :placeholder, :version_no, :retired_in)
    ON CONFLICT (code) DO UPDATE
    SET name_kn = excluded.name_kn, name_en = excluded.name_en, position = excluded.position,
        placeholder = excluded.placeholder,
        retired_in_version = coalesce(sub_community.retired_in_version, excluded.retired_in_version)
""")
_PUBLISH = text("""
    UPDATE form_version
    SET status = 'published', starts_at = :starts_at, published_at = :now, published_by = :by,
        change_seq = nextval('form_change_seq')
    WHERE version_no = :version_no
""")
_WITHDRAW = text("""
    UPDATE form_version
    SET status = 'withdrawn', withdrawn_at = :now, withdrawn_by = :by,
        change_seq = nextval('form_change_seq')
    WHERE version_no = :version_no
""")
_SET_GROUP = text("""
    UPDATE member SET form_test_group = :in_group, updated_at = now()
    WHERE id = :id AND form_test_group <> :in_group RETURNING id
""")
_MEMBER = text("SELECT EXISTS (SELECT FROM member WHERE id = :id)")


class RefusedChangeError(Exception):
    """Nothing was changed."""

    def __init__(self, code: Refusal) -> None:
        super().__init__(f"{code}: {REFUSALS[code]}")
        self.code = code


class NotForLiveError(Exception):
    """Nobody may collect on this version on live. It can be loaded there as withdrawn."""

    def __init__(self, reasons: Mapping[str, int]) -> None:
        counted = ", ".join(f"{reason} ({count})" for reason, count in reasons.items())
        super().__init__(f"On live this can be loaded only as withdrawn: {counted}")
        self.reasons = reasons


@dataclass(frozen=True, slots=True)
class Version:
    """A version as it stands now."""

    number: int
    status: Status
    starts_at: datetime | None
    hash: str
    # False when it stood like this before.
    changed: bool
    warnings: tuple[Finding, ...] = ()


def lead_is_too_short(hours: int) -> bool:
    """For live, which does not start with such a setting."""
    return hours < _LEAST_LEAD_HOURS


def loaded_as(db: Session, file: bytes) -> Version | None:
    """The version that was made from this very file."""
    return _find(db, _BY_HASH, hash=hashlib.sha256(file).hexdigest())


def check_next(db: Session, file: bytes) -> CheckedForm:
    """Hold a file against what is loaded. Raises ``RefusedFormError``. Changes nothing."""
    last = db.execute(_LAST).scalar_one_or_none()
    notices = {row.version: Words(kn=row.text_kn, en=row.text_en) for row in db.execute(_NOTICES)}
    return check_file(file, None if last is None else read_form(last), notices)


def load(
    db: Session,
    file: bytes,
    *,
    live: bool,
    review: Review,
    now: datetime,
    as_withdrawn: bool = False,
) -> Version:
    """Take a file as the next version, for the test group only.

    On live a version that may not be used there is refused, unless it is taken as withdrawn. It
    is there then for the records that name it, and for the version that is based on it.
    """
    hold_form_lock(db)
    same = loaded_as(db, file)
    if same is not None:
        return same
    checked = check_next(db, file)
    if live and not as_withdrawn and (reasons := not_for_live(checked, review)):
        raise NotForLiveError(reasons)
    return _add(db, checked, "withdrawn" if as_withdrawn else "testing", review, now)


def load_base(
    db: Session, file: bytes, *, live: bool, review: Review, now: datetime
) -> Version | None:
    """Version 1, when there is no version at all. Every record of the first phase names it.

    It is in use at once, where it may be: no phone has another version that it must outlast.
    """
    hold_form_lock(db)
    if db.execute(_LAST).scalar_one_or_none() is not None:
        return None
    checked = check_next(db, file)
    kept_back = live and not_for_live(checked, review)
    return _add(db, checked, "withdrawn" if kept_back else "published", review, now)


def publish(
    db: Session, number: int, starts_at: datetime, *, live: bool, lead_hours: int, now: datetime
) -> Version:
    """Give a tested version to every phone. New forms use it from ``starts_at`` on."""
    hold_form_lock(db)
    version = _version(db, number)
    if version.status == "withdrawn":
        raise RefusedChangeError("already_withdrawn")
    if version.status == "published":
        if version.starts_at != starts_at:
            raise RefusedChangeError("already_published")
        return version
    least = max(lead_hours, _LEAST_LEAD_HOURS) if live else lead_hours
    if starts_at - now < timedelta(hours=least):
        raise RefusedChangeError("start_too_soon")
    return _change(db, _PUBLISH, version, "form.version_published", now, starts_at=starts_at)


def withdraw(db: Session, number: int, *, now: datetime) -> Version:
    """Keep new forms off a version. Records made on it are taken for ever."""
    hold_form_lock(db)
    version = _version(db, number)
    if version.status == "withdrawn":
        return version
    in_use = version.starts_at is not None and version.starts_at <= now
    others = db.execute(_OTHER_IN_USE, {"now": now, "version_no": number}).scalar_one()
    if in_use and not others:
        raise RefusedChangeError("last_usable")
    return _change(db, _WITHDRAW, version, "form.version_withdrawn", now)


def set_test_group(db: Session, member_id: uuid.UUID, *, in_group: bool) -> bool:
    """Whether this member's phone gets versions that are only being tried out (OQ-19).

    Gives False when it was so before.
    """
    given = {"id": member_id, "in_group": in_group}
    if db.execute(_SET_GROUP, given).scalar() is None:
        if not db.execute(_MEMBER, {"id": member_id}).scalar_one():
            raise RefusedChangeError("unknown_member")
        return False
    audit.write(
        db,
        "form.test_group_changed",
        subject=("member", member_id),
        detail={"in_group": in_group},
    )
    return True


def _add(
    db: Session, checked: CheckedForm, status: Status, review: Review, now: datetime
) -> Version:
    form = checked.form
    consent = form.consent
    kn_reviewed, legal_reviewed = notice_marks(consent, review)
    number = {"version": consent.notice_version}
    db.execute(
        _ADD_NOTICE,
        {
            **number,
            "kn": consent.text.kn,
            "en": consent.text.en,
            "hash": notice_hash(consent),
            "now": now,
        },
    )
    db.execute(_MARK_NOTICE, {**number, "kn": kn_reviewed, "legal": legal_reviewed})
    db.execute(
        _ADD_VERSION,
        {
            "version_no": form.version_no,
            "based_on": form.based_on,
            "status": status,
            "published": status == "published",
            "withdrawn": status == "withdrawn",
            "text": checked.text,
            "hash": checked.hash,
            "notice": consent.notice_version,
            "changes_core": checked.changes_core,
            "added": len(form.added),
            "now": now,
            "by": name_of_actor(),
        },
    )
    _put_parts(db, form)
    audit.write(
        db,
        "form.version_loaded",
        detail={"version": form.version_no, "hash": checked.hash, "status": status},
    )
    starts_at = now if status == "published" else None
    return Version(form.version_no, status, starts_at, checked.hash, True, checked.warnings)


def _put_parts(db: Session, form: Form) -> None:
    """The questions, options and names, each with the wording of this version."""
    version = {"version_no": form.version_no}
    db.execute(
        _PUT_QUESTION,
        [
            {
                **version,
                "code": question.code,
                "scope": question.scope,
                "type": question.type,
                "core": question.core,
                "column": _COLUMN_OF.get(question.code, question.code) if question.core else None,
                "kn": question.label.kn,
                "en": question.label.en,
            }
            for question in form.questions
        ],
    )
    options = [
        {**_of_option(option, form.version_no), "question": question.code}
        for question in form.questions
        for option in question.options or ()
    ]
    if options:
        db.execute(_PUT_OPTION, options)
    names: Sequence[dict[str, object]] = [
        {**_of_option(name, form.version_no), "position": position, "is_other": name.other_text}
        for position, name in enumerate(form.lists.sub_community, start=1)
    ]
    db.execute(_PUT_NAME, names)


def _of_option(option: Option, version_no: int) -> dict[str, object]:
    return {
        "version_no": version_no,
        "code": option.code,
        "kn": option.kn,
        "en": option.en,
        "retired_in": version_no if option.retired else None,
        "placeholder": option.placeholder,
    }


def _change(
    db: Session, change: TextClause, version: Version, action: str, now: datetime, **given: object
) -> Version:
    values = {"version_no": version.number, "now": now, "by": name_of_actor(), **given}
    db.execute(change, values)
    audit.write(db, action, detail={"version": version.number, "hash": version.hash})
    return replace(_version(db, version.number), changed=True)


def _version(db: Session, number: int) -> Version:
    version = _find(db, _BY_NUMBER, version_no=number)
    if version is None:
        raise RefusedChangeError("unknown_version")
    return version


def _find(db: Session, which: TextClause, **given: object) -> Version | None:
    row = db.execute(which, given).one_or_none()
    if row is None:
        return None
    return Version(row.version_no, row.status, row.starts_at, row.definition_hash, changed=False)


def name_of_actor() -> str:
    """As the audit trail names an actor: a technical person by account name, a member by ID."""
    actor = current_actor()
    return actor.label or f"{actor.type}:{actor.id}"
