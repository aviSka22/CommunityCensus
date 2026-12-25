"""The records of one request. Each is stored in its own transaction and gets its own answer.

The steps and their order are those of sync-protocol.md section 4. A receipt is signed and logged
inside the transaction of its record; the answer leaves only after COMMIT has returned.
"""

import base64
import hashlib
import logging
import time
import uuid
from collections.abc import Callable, Iterator, Sequence
from contextlib import contextmanager
from dataclasses import asdict, dataclass, field
from typing import Any, Literal

import psycopg
from sqlalchemy import Engine, Row, text
from sqlalchemy.exc import DBAPIError, IntegrityError, OperationalError, SQLAlchemyError
from sqlalchemy.exc import TimeoutError as NoFreeConnectionError
from sqlalchemy.orm import Session

from app.core import audit
from app.core.db import transaction
from app.core.errors import ApiError
from app.core.settings import ConfigTable
from app.modules.forms.versions import is_loaded
from app.modules.ledger.service import append
from app.modules.sync import erasure_hook
from app.modules.sync.format1 import FORM_VERSION_UNKNOWN
from app.modules.sync.holds import reason_to_hold
from app.modules.sync.projector import (
    Arrival,
    Named,
    Parsed,
    UnreadableRecord,
    named_in,
    parse,
    project,
    project_unreadable,
    write,
)
from app.modules.sync.receipts import Receipt, ReceiptSigner
from app.modules.sync.resolver import Uploader

_logger = logging.getLogger("app.sync")

# A phone gives up after 30 seconds (sync-protocol section 6), and the answers of all the other
# records with it. So the server keeps no request waiting longer than this, for whatever it is.
_LONGEST_WAIT_SECONDS = 20

# Where two requests with the same record meet.
_SAME_RECORD = "submission_record_id_key"
# Another transaction was in the way of this record. The next record may get through.
_IN_THE_WAY = (psycopg.errors.LockNotAvailable, psycopg.errors.DeadlockDetected)

_LOCK_WAIT = text("SELECT set_config('lock_timeout', :milliseconds, true)")
# ``epoch_again``: the epoch in which its receipt has to be signed again. That is so after a later
# copy was restored that followed an earlier one: the ledger holds the entry, and the floor of the
# earlier restore lies below it, so no phone believes the stored receipt any more.
_FIND = text("""
    SELECT record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time, key_id, signature,
        answer, hold_reason, member_id, device_id,
        (SELECT epoch FROM ledger_head WHERE EXISTS (
             SELECT FROM resend_instruction i
             WHERE i.ledger_epoch > r.ledger_epoch AND i.floor < r.ledger_no
         ) AND EXISTS (
             SELECT FROM ledger_entry e JOIN submission s USING (ledger_no)
             WHERE e.ledger_no = r.ledger_no AND e.event_type = 'submission.received'
                 AND (e.subject_id, e.content_hash) = (r.record_id, r.payload_hash)
                 AND (s.record_id, s.payload_hash) = (r.record_id, r.payload_hash)
         )) AS epoch_again
    FROM receipt_log r WHERE record_id = :record_id
""")
_ADD_SUBMISSION = text("""
    INSERT INTO submission
        (record_id, rev, payload, payload_hash, device_id, member_id, form_version, received_at,
         ledger_no, auth_mode, arrival_hold_reason)
    VALUES
        (:record_id, :rev, :payload, :payload_hash, :device_id, :member_id, :form_version,
         :received_at, :ledger_no, :auth_mode, :arrival_hold_reason)
""")
_ADD_RECEIPT = text("""
    INSERT INTO receipt_log
        (record_id, rev, payload_hash, ledger_no, ledger_epoch, server_time, key_id, signature,
         answer, hold_reason, member_id, device_id)
    VALUES
        (:record_id, :rev, :payload_hash, :ledger_no, :ledger_epoch, :server_time, :key_id,
         :signature, :answer, :hold_reason, :member_id, :device_id)
""")


@dataclass(frozen=True, slots=True)
class Item:
    """One record as the phone sent it, its bytes still in base64."""

    record_id: uuid.UUID
    rev: int
    payload_hash: str
    payload: str


@dataclass(frozen=True, slots=True, kw_only=True)
class Answer:
    """What the phone is told about one record."""

    record_id: uuid.UUID
    answer: Literal["received", "held", "already_held", "try_later"]
    reason: str | None = None
    receipt: Receipt | None = None
    # When the record was here already: what the phone was told, or should have been, back then.
    original_answer: Literal["received", "held"] | None = None
    hold_reason: str | None = None
    retry_after_seconds: int | None = None


@dataclass(frozen=True, slots=True)
class BatchHandler:
    """Handles the records of one caller, one after the other.

    before_commit: called when everything of a record is written and nothing is committed yet. An
        ``ApiError`` from it ends the whole request. It is for the fault switches of S09.
    waiting_since: when the server began to keep the phone waiting, by ``time.monotonic``.
    """

    engine: Engine
    config: ConfigTable
    signer: ReceiptSigner
    uploader: Uploader
    before_commit: Callable[[], None] | None = None
    waiting_since: float = field(default_factory=time.monotonic)

    def handle(self, items: Sequence[Item]) -> list[Answer]:
        """One answer for each record, in their order. One bad record never fails the others."""
        # The database is away, or the time is over and what the records need is still locked.
        no_use = False
        answers = []
        for item in items:
            started = time.perf_counter()
            if no_use:
                answer = self._busy(item)
            else:
                try:
                    answer = self._handle_one(item)
                except ApiError:
                    raise
                except Exception as error:
                    # Nothing of this record is stored, or nobody knows, so the phone sends it
                    # again. A fault of our own in one record must not keep back the others.
                    answer = self._busy(item)
                    cause = error.orig if isinstance(error, DBAPIError) else None
                    if isinstance(cause, _IN_THE_WAY):
                        no_use = self._milliseconds_left() <= 0
                    else:
                        _logger.exception("sync_item_failed", extra=_fields(item))
                        no_use = isinstance(error, (OperationalError, NoFreeConnectionError))
            answers.append(answer)
            took = round((time.perf_counter() - started) * 1000, 1)
            _logger.info(
                "sync_item",
                extra=_fields(item, result=answer.answer, reason=answer.reason, ms=took),
            )
        return answers

    def _milliseconds_left(self) -> int:
        """For waiting. What needs no waiting is done all the same."""
        return int((self.waiting_since + _LONGEST_WAIT_SECONDS - time.monotonic()) * 1000)

    def _busy(self, item: Item) -> Answer:
        wait = self.config.integer("sync_busy_retry_seconds")
        return Answer(
            record_id=item.record_id, answer="try_later", reason="busy", retry_after_seconds=wait
        )

    def _handle_one(self, item: Item) -> Answer:
        payload = _decoded(item.payload)
        if payload is not None and len(payload) > self.config.integer("sync_max_item_bytes"):
            return Answer(record_id=item.record_id, answer="try_later", reason="too_large")
        if payload is None or hashlib.sha256(payload).hexdigest() != item.payload_hash:
            with self._transaction() as db:
                audit.write(db, "sync.hash_mismatch", subject=_subject(item), outcome="refused")
            return Answer(record_id=item.record_id, answer="try_later", reason="hash_mismatch")
        try:
            return self._find_or_store(item, payload)
        except IntegrityError as error:
            if not _is_same_record(error):
                raise
            # Another request stored it while this one waited for the ledger. Now it is found.
            return self._find_or_store(item, payload)

    @contextmanager
    def _transaction(self) -> Iterator[Session]:
        """In which no lock is waited for longer than the setting says and the request allows."""
        setting = self.config.integer("sync_lock_wait_ms")
        with transaction(self.engine) as db:
            # First the connection: to the phone the wait for a free one is a wait like any other.
            db.connection()
            # Never 0: that would be no limit at all.
            longest = max(1, min(setting, self._milliseconds_left()))
            db.execute(_LOCK_WAIT, {"milliseconds": str(longest)})
            yield db

    def _find_or_store(self, item: Item, payload: bytes) -> Answer:
        with self._transaction() as db:
            erased = erasure_hook.erased_receipt(db, item.record_id)
            if erased is not None:
                return Answer(record_id=item.record_id, answer="received", receipt=erased)
            found = db.execute(_FIND, {"record_id": item.record_id}).one_or_none()
            if found is not None:
                return self._already_held(db, item, found)
            # The slow work comes before the first lock.
            parsed = _parsed(payload)
            stranger = self._stranger(parsed if isinstance(parsed, Parsed) else named_in(payload))
            if stranger is not None:
                audit.write(
                    db,
                    "sync.identity_mismatch",
                    subject=_subject(item),
                    outcome="refused",
                    reason_code=stranger,
                )
                return Answer(record_id=item.record_id, answer="try_later", reason="sign_in")
            form_version = None
            if isinstance(parsed, Parsed):
                form_version = parsed.form_version
                if not is_loaded(db, form_version):
                    # Nobody knows what its questions meant. It is read again when they do.
                    parsed = FORM_VERSION_UNKNOWN
            return self._store(db, item, payload, parsed, form_version)

    def _already_held(self, db: Session, item: Item, found: Row[Any]) -> Answer:
        """The first copy stands, and its receipt is given again. An exact repeat is no news.

        Whether it is held, and why, says something about the member who sent it, so nobody else
        is told.
        """
        if found.device_id != self.uploader.device_id:
            alarm = "other_device"
        elif item.rev < found.rev:
            alarm = "lower_revision"
        elif item.rev == found.rev and item.payload_hash != found.payload_hash:
            alarm = "other_content"
        else:
            alarm = None
        if alarm is not None:
            audit.write(db, "sync.already_held_alert", subject=_subject(item), reason_code=alarm)
        is_theirs = found.member_id in {self.uploader.member_id, *self.uploader.former_ids}
        return Answer(
            record_id=item.record_id,
            answer="already_held",
            receipt=self._receipt_of(found),
            original_answer=found.answer if is_theirs else None,
            hold_reason=found.hold_reason if is_theirs else None,
        )

    def _receipt_of(self, found: Row[Any]) -> Receipt:
        """The stored one as it stands, or one of the same entry that a phone can believe again.

        The second is worked out each time and kept nowhere.
        """
        said = {
            name: getattr(found, name)
            for name in ("record_id", "rev", "payload_hash", "ledger_no", "server_time")
        }
        if found.epoch_again is not None:
            return self.signer.receipt(**said, ledger_epoch=found.epoch_again)
        return Receipt(
            **said,
            ledger_epoch=found.ledger_epoch,
            key_id=found.key_id,
            signature=found.signature,
        )

    def _stranger(self, named: Parsed | Named) -> str | None:
        """Who else wrote this record down. A phone sends each member's records as that member.

        Bytes that name nobody are the sender's own.
        """
        sender = self.uploader
        if named.member_id not in {None, sender.member_id, *sender.former_ids}:
            return "other_member"
        return "other_device" if named.device_id not in {None, sender.device_id} else None

    def _store(
        self,
        db: Session,
        item: Item,
        payload: bytes,
        parsed: Parsed | str,
        form_version: int | None,
    ) -> Answer:
        """The submission, its ledger entry, the register and the receipt, or nothing at all.

        From ``append`` on every other record of the census waits for this one.
        """
        sender = self.uploader
        arrival_hold = reason_to_hold(sender)
        entry = append(
            db,
            "submission.received",
            subject_id=item.record_id,
            content_hash=item.payload_hash,
            actor=sender.actor(),
        )
        db.execute(
            _ADD_SUBMISSION,
            {
                "record_id": item.record_id,
                "rev": item.rev,
                "payload": payload,
                "payload_hash": item.payload_hash,
                "device_id": sender.device_id,
                "member_id": sender.member_id,
                "form_version": form_version,
                "received_at": entry.at,
                "ledger_no": entry.ledger_no,
                "auth_mode": sender.auth_mode,
                "arrival_hold_reason": arrival_hold,
            },
        )
        arrival = Arrival(
            record_id=item.record_id,
            rev=item.rev,
            member_id=sender.member_id,
            device_id=sender.device_id,
            received_at=entry.at,
            ledger_no=entry.ledger_no,
            hold_reason=arrival_hold,
        )
        hold_reason = _write_register(db, arrival, parsed)
        receipt = self.signer.receipt(
            record_id=item.record_id,
            rev=item.rev,
            payload_hash=item.payload_hash,
            ledger_no=entry.ledger_no,
            ledger_epoch=entry.epoch,
            server_time=entry.at,
        )
        answer: Literal["received", "held"] = "received" if hold_reason is None else "held"
        db.execute(
            _ADD_RECEIPT,
            {
                **asdict(receipt),
                "answer": answer,
                "hold_reason": hold_reason,
                "member_id": sender.member_id,
                "device_id": sender.device_id,
            },
        )
        if self.before_commit is not None:
            self.before_commit()
        return Answer(record_id=item.record_id, answer=answer, reason=hold_reason, receipt=receipt)


def _write_register(db: Session, arrival: Arrival, parsed: Parsed | str) -> str | None:
    """Gives the reason for which the household is held, if it is.

    The savepoint keeps a projector that fails from costing the submission and its receipt.
    """
    if isinstance(parsed, Parsed):
        try:
            with db.begin_nested(), _faults_make_it_unreadable():
                write(db, project(arrival, parsed))
        except UnreadableRecord as error:
            parsed = error.code
        else:
            return arrival.hold_reason
    unreadable = project_unreadable(arrival)
    write(db, unreadable)
    audit.write(
        db,
        "sync.unreadable",
        subject=("household", arrival.record_id),
        outcome="failed",
        reason_code=parsed,
    )
    return unreadable.household.hold_reason


def _parsed(payload: bytes) -> Parsed | str:
    """What the bytes say, or the code of why they cannot be read."""
    try:
        with _faults_make_it_unreadable():
            return parse(payload)
    except UnreadableRecord as error:
        return error.code


@contextmanager
def _faults_make_it_unreadable() -> Iterator[None]:
    """A fault of our own in the projector, too: the bytes are kept, and can be read again later.

    Only what the database itself has to say goes on as it is.
    """
    try:
        yield
    except (UnreadableRecord, SQLAlchemyError):
        raise
    except Exception as error:
        _logger.exception("projector_failed")
        raise UnreadableRecord("projector_failed") from error


def _decoded(payload: str) -> bytes | None:
    try:
        return base64.b64decode(payload, validate=True)
    except ValueError:
        return None


def _is_same_record(error: IntegrityError) -> bool:
    cause = error.orig
    return isinstance(cause, psycopg.Error) and cause.diag.constraint_name == _SAME_RECORD


def _subject(item: Item) -> tuple[str, uuid.UUID]:
    return "household", item.record_id


def _fields(item: Item, **more: object) -> dict[str, dict[str, object]]:
    return {"fields": {"record": str(item.record_id), **more}}
