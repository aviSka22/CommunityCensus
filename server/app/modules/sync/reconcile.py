"""The nightly reconciliation: does the server hold all that it signed for, and do the phones agree?

The totals and the chain of the ledger are read whole every night (sync-protocol.md section 11).
Everything else begins behind the last run that found it right, so a difference is told every night
until it is gone. What a phone reports is compared with what the server knows, and is never proof
of anything.

Records arrive meanwhile and make no difference: what one statement compares was written in one
transaction.

The bytes of the older records are left to the nightly copy, which reads every one of them out of
its own file in the same night and computes it again (``app/core/ops/compare.py``).
"""

import json
import logging
import uuid
from collections.abc import Mapping
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Engine, TextClause, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.db import transaction
from app.modules.ledger import verify_audit_checkpoints, verify_chain, verify_submissions

_logger = logging.getLogger("app.sync")

type Item = dict[str, Any]

# A check-in is kept under the time at which it began. The next run looks this far back, so that it
# does not miss one that began before this run and ended after it. An event may be told twice.
_LONGEST_CHECK_IN = timedelta(minutes=5)
_BEFORE_ALL = datetime(2000, 1, 1, tzinfo=UTC)
# So many of a kind are named. Whoever looks needs the first ones, and how many there are.
_MOST = 1000
# No phone has let go of so many households. One that says so fills no row with them.
_MOST_OF_ONE_PHONE = 10_000

_LEDGER = text("SELECT clock_timestamp(), epoch, last_no FROM ledger_head WHERE id = 1")
_EARLIER_RUNS = text("""
    SELECT coalesce(max(head_no) FILTER (
               WHERE submissions_ok AND checkpoints_ok AND device_differences = '[]'
           ), 0) AS records_right_up_to,
           max(started_at) FILTER (WHERE phone_differences = '[]') AS phones_right_at,
           max(started_at) AS events_told_at
    -- Nor one that the database dated ahead when its clock was wrong: until that day it would hide
    -- every report and every event.
    FROM reconciliation_run WHERE result <> 'failed' AND started_at <= clock_timestamp()
""")
_TOTALS = text("""
    SELECT (SELECT count(*) FROM submission) AS submissions,
           (SELECT count(*) FROM receipt_log) AS receipts,
           (SELECT count(*) FROM ledger_entry WHERE event_type = 'submission.received') AS entries
""")
_RECEIPTS_BESIDE_SUBMISSIONS = text("""
    SELECT ledger_no, coalesce(s.device_id, r.device_id) AS device_id,
           CASE WHEN r.record_id IS NULL THEN 'no_receipt'
                WHEN s.record_id IS NULL THEN 'no_submission'
                ELSE 'other_receipt' END AS what,
           count(*) OVER () AS in_all
    FROM (
        SELECT ledger_no, device_id, record_id, rev, payload_hash
        FROM submission WHERE ledger_no > :after
    ) s FULL JOIN (
        SELECT ledger_no, device_id, record_id, rev, payload_hash
        FROM receipt_log WHERE ledger_no > :after
    ) r USING (ledger_no)
    WHERE (s.device_id, s.record_id, s.rev, s.payload_hash)
        IS DISTINCT FROM (r.device_id, r.record_id, r.rev, r.payload_hash)
    ORDER BY ledger_no LIMIT :most
""")
_WHO_SENT = text("""
    SELECT ledger_no, device_id, 'wrong_submission' AS what
    FROM unnest(CAST(:numbers AS bigint[])) AS wrong (ledger_no)
        LEFT JOIN submission USING (ledger_no)
    ORDER BY ledger_no
""")
# A restore takes entries and their receipts with it. So what it took is no difference: not the
# newest receipt of a phone, when it stood above a floor; not the counts of one that had not heard
# of the new epoch when it reported; and not the households that it can no longer send, once a run
# has named them for people. After a restore a phone tells all of these by their IDs, also those
# that the server still has. When the server loses one of them later, no run has named it, and that
# is a difference. A later copy can bring some back, and then they are not lost. Its receipts of
# such entries can have been signed again (``batch.py``), in any epoch since the first one whose
# floor lies below the entry.
_PHONES = text("""
    WITH told AS (
        SELECT device_id, file_no, highest_receipt_epoch AS epoch, highest_receipt_no AS ledger_no,
               (SELECT coalesce(sum(how_many::bigint), 0)::bigint
                FROM jsonb_each_text(counts) AS c (state, how_many)
                WHERE state IN ('received', 'held', 'secured', 'trimmed')) AS receipted,
               (SELECT count(*) FROM receipt_log r
                WHERE r.device_id = device_report.device_id) AS issued,
               (markers_in ->> 'ledger_epoch')::int < :epoch AS before_the_restore
        FROM device_report WHERE received_at >= :since
    ), more AS (
        -- After some restores every phone names all that it has let go of. So the names are read
        -- for these phones alone, and once for all files of one.
        SELECT DISTINCT device_id FROM told WHERE receipted > issued
    ), named AS (
        -- By this run, and by those before it.
        SELECT device_id, gone.id
        FROM more JOIN phone_event USING (device_id),
            jsonb_array_elements_text(detail -> 'record_ids') AS gone (id)
        WHERE received_at >= :events_since AND kind = 'trimmed_above_floor'
        UNION
        SELECT device_id, gone.id
        FROM reconciliation_run, jsonb_array_elements(lost_above_floor) AS phone
            JOIN more ON device_id = CAST(phone ->> 'device_id' AS uuid),
            jsonb_array_elements_text(phone -> 'record_ids') AS gone (id)
    ), gone AS (
        SELECT device_id, count(*) AS lost FROM named
        WHERE NOT EXISTS (SELECT FROM receipt_log r WHERE r.record_id = CAST(named.id AS uuid))
        GROUP BY device_id
    ), known AS (
        SELECT device_id, file_no, ledger_no, receipted, issued, before_the_restore,
               coalesce(lost, 0) AS lost,
               EXISTS (
                   SELECT FROM receipt_log r
                   WHERE r.ledger_no = told.ledger_no AND r.device_id = told.device_id
                       AND (r.ledger_epoch = told.epoch OR (told.epoch <= :epoch AND EXISTS (
                           SELECT FROM resend_instruction i
                           WHERE i.ledger_epoch > r.ledger_epoch AND i.floor < r.ledger_no
                       )))
               ) OR EXISTS (
                   SELECT FROM resend_instruction i
                   WHERE i.ledger_epoch > told.epoch AND i.floor < told.ledger_no
               ) AS receipt_is_known
        FROM told LEFT JOIN gone USING (device_id)
    )
    SELECT device_id, file_no, receipted, issued, lost,
           CASE WHEN NOT receipt_is_known THEN ledger_no END AS unknown_receipt,
           count(*) OVER () AS in_all
    FROM known
    WHERE (ledger_no IS NOT NULL AND NOT receipt_is_known)
        OR (receipted > issued + lost AND before_the_restore IS NOT TRUE)
    ORDER BY device_id, file_no LIMIT :most
""")
_STORE_EVENTS = text("""
    SELECT device_id, kind, detail ->> 'reason' AS reason,
           sum(coalesce((detail ->> 'count')::bigint, 1))::bigint AS how_many,
           count(*) OVER () AS in_all
    FROM phone_event
    WHERE received_at >= :since AND kind <> 'trimmed_above_floor'
    GROUP BY device_id, kind, detail ->> 'reason'
    ORDER BY device_id, kind, reason LIMIT :most
""")
# Every phone, however many there are: what no run has named is a difference in all later nights.
_LOST_ABOVE_FLOOR = text("""
    SELECT device_id, array_agg(id ORDER BY id) AS record_ids, count(*) OVER () AS in_all
    FROM (
        SELECT device_id, id, row_number() OVER (PARTITION BY device_id ORDER BY id) AS place
        FROM (
            SELECT DISTINCT device_id, gone.id
            FROM phone_event, jsonb_array_elements_text(detail -> 'record_ids') AS gone (id)
            WHERE received_at >= :since AND kind = 'trimmed_above_floor' AND NOT EXISTS (
                SELECT FROM receipt_log r WHERE r.record_id = CAST(gone.id AS uuid)
            )
        ) AS named
    ) AS named
    WHERE place <= :most GROUP BY device_id ORDER BY device_id
""")
_KEEP = text("""
    INSERT INTO reconciliation_run
        (id, started_at, finished_at, result, ledger_epoch, head_no, totals, device_differences,
         phone_differences, store_events, lost_above_floor, chain_ok, submissions_ok,
         checkpoints_ok, chain_first_bad)
    VALUES
        (:id, :started_at, clock_timestamp(), :result, :ledger_epoch, :head_no,
         CAST(:totals AS jsonb), CAST(:device_differences AS jsonb),
         CAST(:phone_differences AS jsonb), CAST(:store_events AS jsonb),
         CAST(:lost_above_floor AS jsonb), :chain_ok, :submissions_ok, :checkpoints_ok,
         :chain_first_bad)
""")
_AS_JSON = ("totals", "device_differences", "phone_differences", "store_events", "lost_above_floor")
_NOTHING_FOUND = {
    "unmatched_receipts": 0, "wrong_submissions": 0, "files": 0, "checkpoints_ok": True,
}  # fmt: skip
_LAST = text("SELECT * FROM reconciliation_run ORDER BY finished_at DESC LIMIT 1")


@dataclass
class ReconciliationRun:
    """What one run found, as its row has it: IDs, numbers and codes only."""

    started_at: datetime
    ledger_epoch: int
    head_no: int
    result: str = "failed"
    # How many there are in all, also where a list below names the first ones only.
    totals: dict[str, int] = field(default_factory=dict)
    device_differences: list[Item] = field(default_factory=list)
    phone_differences: list[Item] = field(default_factory=list)
    store_events: list[Item] = field(default_factory=list)
    lost_above_floor: list[Item] = field(default_factory=list)
    # None for what a failed run did not reach.
    chain_ok: bool | None = None
    submissions_ok: bool | None = None
    checkpoints_ok: bool | None = None
    chain_first_bad: int | None = None
    id: uuid.UUID = field(default_factory=uuid.uuid4)


def reconcile(engine: Engine) -> ReconciliationRun:
    """One run. It leaves a row however it ends, unless the database cannot take one."""
    with transaction(engine) as db:
        run = ReconciliationRun(*db.execute(_LEDGER).one())
    try:
        with transaction(engine) as db:
            _compare(db, run)
    except Exception:
        run.result = "failed"
        _keep(engine, run)
        raise
    _keep(engine, run)
    return run


def _keep(engine: Engine, run: ReconciliationRun) -> None:
    row = asdict(run)
    with transaction(engine) as db:
        db.execute(_KEEP, row | {name: json.dumps(row[name]) for name in _AS_JSON})
        on_reconciliation_result(db, run)


def _compare(db: Session, run: ReconciliationRun) -> None:
    earlier = db.execute(_EARLIER_RUNS).one()
    run.totals = dict(db.execute(_TOTALS).mappings().one())
    # Equal totals say that no older record is gone. Otherwise the one that is has to be found.
    after = earlier.records_right_up_to if len(set(run.totals.values())) == 1 else 0

    run.device_differences = _find(
        db, run, "unmatched_receipts", _RECEIPTS_BESIDE_SUBMISSIONS, after=after
    )
    wrong = verify_submissions(db, after + 1)
    run.totals["wrong_submissions"] = len(wrong)
    if wrong:
        senders = db.execute(_WHO_SENT, {"numbers": wrong[:_MOST]})
        run.device_differences += [_item(row) for row in senders.mappings()]
    run.submissions_ok = not wrong
    run.checkpoints_ok = verify_audit_checkpoints(db, after + 1) is None
    run.chain_first_bad = verify_chain(db)
    run.chain_ok = run.chain_first_bad is None

    since = _look_back(earlier.events_told_at)
    run.phone_differences = _find(
        db, run, "phone_files", _PHONES,
        since=_look_back(earlier.phones_right_at), events_since=since, epoch=run.ledger_epoch,
    )  # fmt: skip
    run.store_events = _find(db, run, "store_events", _STORE_EVENTS, since=since)
    run.lost_above_floor = _find(
        db, run, "phones_with_losses", _LOST_ABOVE_FLOOR, since=since, most=_MOST_OF_ONE_PHONE
    )

    right = run.submissions_ok and run.checkpoints_ok and run.chain_ok
    differs = run.device_differences or run.phone_differences
    run.result = "balanced" if right and not differs else "difference"


def _look_back(earlier: datetime | None) -> datetime:
    return _BEFORE_ALL if earlier is None else earlier - _LONGEST_CHECK_IN


def _find(
    db: Session, run: ReconciliationRun, name: str, statement: TextClause, **given: object
) -> list[Item]:
    """The first ones, and in the totals how many there are."""
    rows = db.execute(statement, {"most": _MOST} | given).mappings().all()
    run.totals[name] = rows[0]["in_all"] if rows else 0
    return [_item(row) for row in rows]


def _item(row: Mapping[Any, Any]) -> Item:
    """What is empty says nothing and is left out. IDs are written as texts."""
    return {
        name: _written(value)
        for name, value in row.items()
        if value is not None and name != "in_all"
    }


def _written(value: object) -> object:
    return str(value) if isinstance(value, uuid.UUID) else value


def on_reconciliation_result(db: Session, run: ReconciliationRun) -> None:
    """What a result leads to, in the transaction that keeps it. S30 adds the alert here."""
    fields = {"run": str(run.id), "head_no": run.head_no}
    if run.result == "balanced":
        _logger.info("reconciliation_balanced", extra={"fields": fields})
        return
    if run.result == "failed":
        _logger.error("reconciliation_failed", extra={"fields": fields})
        return
    if not run.chain_ok:
        first_bad = {"ledger_no": run.chain_first_bad}
        _logger.error("ledger_chain_break", extra={"fields": fields | first_bad})
        audit.write(db, "ledger.chain_break", detail=first_bad)
    found = {
        "unmatched_receipts": run.totals["unmatched_receipts"],
        "wrong_submissions": run.totals["wrong_submissions"],
        "files": run.totals["phone_files"],
        "checkpoints_ok": run.checkpoints_ok,
    }
    if found != _NOTHING_FOUND:
        _logger.error("reconciliation_difference", extra={"fields": fields | found})
        audit.write(db, "reconciliation.difference", detail=found)


def last_run(db: Session) -> dict[str, Any] | None:
    """The row of the newest run, for ``ops/reconcile/show``."""
    row = db.execute(_LAST).mappings().one_or_none()
    return None if row is None else dict(row)
