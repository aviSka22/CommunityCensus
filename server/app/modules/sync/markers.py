"""The secured marker: the server's signed word that the ledger is, up to a number, in a copy (S17).

Nothing else ever lets a phone remove the bytes of a record. So a marker names only what the newest
nightly copy was found to hold: it was stored and read back, every record was read out of its own
file and computed again (``app/core/ops/compare.py``), and the ledger still goes on from its last
entry. Whatever does not fit ends in no marker. That costs the phones room, and never a record.
"""

import json
import logging
import uuid
from typing import Any

from sqlalchemy import Engine, Row, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import SYSTEM, acting_as
from app.core.config import Settings
from app.core.db import transaction
from app.core.files import FileNotStoredError
from app.core.ops.backup import FORMAT_VERSION
from app.core.ops.offsite import OffsiteStore
from app.modules.sync.pause import begin_pause
from app.modules.sync.receipts import ReceiptSigner, SecuredMarker

_logger = logging.getLogger("app.sync")

# All that a run has to know, found by a few keys. No row during a pause. A copy of another epoch
# is none: a restore has ended that epoch, and the first copy of the new one comes in the night.
#
# Each entry holds the hash of the one before it. So as long as the ledger has the last entry of a
# copy, it goes on from that copy. When it has none or another one under that number, it has lost
# entries, and what it added since may stand under numbers that a marker already covers.
_STATE = text("""
    WITH copy AS (
        SELECT id AS run_id, checksum AS dump_sha256, manifest_key,
               (detail ->> 'ledger_epoch')::int AS ledger_epoch,
               (detail ->> 'highest_ledger_no')::bigint AS highest_ledger_no,
               detail ->> 'highest_entry_hash' AS highest_entry_hash,
               (detail ->> 'compared_up_to')::bigint AS compared_up_to
        FROM backup_run
        WHERE kind = 'nightly_copy' AND environment = :environment AND result = 'verified'
        ORDER BY finished_at DESC LIMIT 1
    ), marker AS (
        -- One that was typed in on a test server has no copy to compare.
        SELECT m.secured_up_to, m.source, b.detail ->> 'highest_entry_hash' AS highest_entry_hash
        FROM secured_marker m LEFT JOIN backup_run b ON b.id = m.backup_run_id
        WHERE m.ledger_epoch = (SELECT epoch FROM ledger_head WHERE id = 1)
        ORDER BY m.secured_up_to DESC, m.source LIMIT 1
    )
    SELECT h.epoch, copy.*, marker.secured_up_to AS marked_up_to, marker.source AS marked_source,
           CASE
               WHEN copy.highest_entry_hash <> coalesce(
                   (SELECT entry_hash FROM ledger_entry WHERE ledger_no = copy.highest_ledger_no),
                   'none'
               ) THEN copy.highest_ledger_no
               WHEN marker.highest_entry_hash <> coalesce(
                   (SELECT entry_hash FROM ledger_entry WHERE ledger_no = marker.secured_up_to),
                   'none'
               ) THEN marker.secured_up_to
           END AS lost_no,
           (SELECT result FROM backup_run
            WHERE kind = 'restore_verify' AND environment = :environment
            ORDER BY finished_at DESC LIMIT 1) AS last_restore_check
    FROM ledger_head h
        LEFT JOIN copy ON copy.ledger_epoch = h.epoch AND copy.highest_ledger_no > 0
        LEFT JOIN marker ON true
    WHERE h.id = 1 AND EXISTS (SELECT FROM config WHERE key = 'markers_paused' AND value = 'false')
""")
# The store took its time. A pause or a new epoch that came meanwhile ends the marker here.
_TIME_IF_STILL_DUE = text("""
    SELECT clock_timestamp() FROM ledger_head
    WHERE id = 1 AND epoch = :epoch
      AND EXISTS (SELECT FROM config WHERE key = 'markers_paused' AND value = 'false')
""")
_ADD = text("""
    INSERT INTO secured_marker
        (ledger_epoch, secured_up_to, source, backup_run_id, published_at, key_id, signature)
    VALUES
        (:ledger_epoch, :secured_up_to, :source, :backup_run_id, :published_at, :key_id, :signature)
    ON CONFLICT (ledger_epoch, secured_up_to, source) DO NOTHING
""")
# What the manifest, the word of the copy itself, has to say as the row of the copy says it.
_IN_BOTH = (
    "dump_sha256", "ledger_epoch", "highest_ledger_no", "highest_entry_hash", "compared_up_to",
)  # fmt: skip


class NoMarkerError(Exception):
    """This copy gives no marker. The code says why, and a person has to look at it."""

    def __init__(self, code: str) -> None:
        self.code = code
        super().__init__(code)


def publish_newest(
    engine: Engine, settings: Settings, signer: ReceiptSigner, store: OffsiteStore | None = None
) -> None:
    """Publish the marker of the newest copy, if it has none yet and nothing stops the markers.

    Raises ``NoMarkerError`` when something is wrong with that copy or with the ledger. An older
    copy is never taken in its place.
    """
    source = source_of(settings)
    if source is None:
        return
    with transaction(engine) as db:
        state = db.execute(_STATE, {"environment": settings.environment}).one_or_none()
        if state is not None and state.lost_no is not None:
            _pause_for_lost_entries(db, state)
    if state is None:
        return
    if state.lost_no is not None:
        raise NoMarkerError("ledger_lost_entries")
    if state.run_id is None or _is_marked(state, source):
        return
    if state.marked_up_to is not None and state.marked_up_to > state.highest_ledger_no:
        raise NoMarkerError("copy_older_than_marker")
    # What no night can prove is that the key of its holders opens a copy. Every copy is encrypted
    # alike, so when the last restore check failed, whichever copy it took, none gives a marker.
    if state.last_restore_check == "failed":
        raise NoMarkerError("restore_check_failed")
    _refuse_unproven(state, store or OffsiteStore(settings), settings.environment)
    with transaction(engine) as db:
        add_marker(
            db, signer, epoch=state.epoch, up_to=state.highest_ledger_no, source=source,
            backup_run_id=state.run_id,
        )  # fmt: skip


def source_of(settings: Settings) -> str | None:
    """What a marker says of the store of its copy. None where no marker may be published.

    Live publishes nothing until a person has restored a copy from its store and says so.
    """
    if settings.offsite_bucket is None:
        return None
    if settings.offsite_store_verified:
        return "offsite"
    return None if settings.environment == "live" else "standin"


def _is_marked(state: Row[Any], source: str) -> bool:
    # The word of a verified store is worth more than that of a stand-in, not less.
    return state.marked_up_to == state.highest_ledger_no and state.marked_source in {
        source, "offsite"
    }  # fmt: skip


def _refuse_unproven(state: Row[Any], store: OffsiteStore, environment: str) -> None:
    try:
        manifest = json.loads(store.get(state.manifest_key))
    except FileNotStoredError:
        raise NoMarkerError("manifest_missing") from None
    except ValueError:
        manifest = None
    if not isinstance(manifest, dict):
        raise NoMarkerError("manifest_unreadable")
    expected = {
        "format_version": FORMAT_VERSION,
        "environment": environment,
        "run_id": str(state.run_id),
        **{name: getattr(state, name) for name in _IN_BOTH},
    }
    for name, value in expected.items():
        if manifest.get(name) != value:
            raise NoMarkerError(f"{name}_differs")
    if state.compared_up_to != state.highest_ledger_no:
        raise NoMarkerError("copy_holds_wrong_record")


def add_marker(
    db: Session,
    signer: ReceiptSigner,
    *,
    epoch: int,
    up_to: int,
    source: str,
    backup_run_id: uuid.UUID | None,
) -> SecuredMarker | None:
    """Sign and keep one. None when a pause or a new epoch has stopped the markers."""
    now = db.execute(_TIME_IF_STILL_DUE, {"epoch": epoch}).scalar_one_or_none()
    if now is None:
        return None
    marker = signer.secured(
        secured_up_to=up_to, ledger_epoch=epoch, source=source, published_at=now
    )
    db.execute(
        _ADD,
        {
            "ledger_epoch": marker.ledger_epoch,
            "secured_up_to": marker.secured_up_to,
            "source": marker.source,
            "backup_run_id": backup_run_id,
            "published_at": marker.published_at,
            "key_id": marker.key_id,
            "signature": marker.signature,
        },
    )
    fields = {"ledger_epoch": epoch, "secured_up_to": up_to, "source": source}
    _logger.info("secured_marker_published", extra={"fields": fields})
    return marker


def _pause_for_lost_entries(db: Session, state: Row[Any]) -> None:
    """As when a phone finds the loss (``checkin/parts/held.py``). Only a new epoch ends it."""
    if begin_pause(db, epoch=state.epoch, by="publish_marker"):
        with acting_as(SYSTEM):
            audit.write(
                db,
                "ledger.behind_copy",
                detail={"ledger_no": state.lost_no, "ledger_epoch": state.epoch},
            )
