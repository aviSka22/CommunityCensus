"""After a restore: write down what it left, and begin a new epoch of the ledger with it (S17).

A restored ledger goes on from its old head, and gives numbers to new records that phones already
hold a receipt for. A new epoch tells the two apart. Its signed instruction names the floor, and
every phone sends again what it received above it.

The floor is the last entry that the restore left, or a lower one: whatever a phone believes after
that has to be in this ledger (PA-25). A copy can be older than an epoch, and that epoch gave the
numbers above its own floor to records that this ledger never had, whatever stands there now. So the
floor is never higher than that of an epoch which the restore removed. And the server can have lost
entries that nobody told it of, and gone on (``pause.py``). Then no number is known up to which its
receipts are true, and the floor is 0: phones send again all that they still have. The pause stands
in the database, which a restore of an earlier copy turns back, so the off-site store has it too.
And when the recorded copy was made of this very database, nothing was restored from it, and its end
says nothing of what the server had lost before. Then the floor is 0 as well.

Both steps run while the API and the worker are stopped, and the raise is the first thing that is
written to the restored ledger. The floor is never typed. It comes from the record of the restore,
which ``record_restore`` made from the manifest of the copy, and from the off-site store.
"""

import hashlib
import json
import re
import uuid
from dataclasses import asdict, dataclass
from datetime import UTC
from typing import Any, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, ValidationError
from sqlalchemy import Engine, Row, text
from sqlalchemy.orm import Session

from app.core import audit
from app.core.actor import current_actor
from app.core.config import Settings
from app.core.db import share_audit_lock, transaction
from app.core.files import FileNotStoredError, FileStoreError
from app.core.ops.backup import FORMAT_VERSION
from app.core.ops.offsite import OffsiteStore
from app.core.ops.runs import Run, database_time, write_row
from app.modules.ledger import begin_epoch
from app.modules.sync.pause import end_pause, is_paused
from app.modules.sync.receipts import ReceiptSigner, ResendInstruction, resend_text

RESTORE = "restore"
# Why the ledger lost entries. The last one is for a server that had lost some without anybody
# noticing, and went on: a person can know that before the server does.
LOSS_FOUND_LATE = "loss_found_late"
REASONS = ("restored_from_copy", "restored_to_time", "failover_lost_entries", LOSS_FOUND_LATE)
# What the commands say of it, so that nobody has to remember it.
WHEN_FOUND_LATE = (
    f"The reason is {LOSS_FOUND_LATE}, whatever was restored, if the markers were paused before, or"
    " if the server had lost entries without anybody noticing and took records since. Phones then"
    " send again everything that they still have."
)

# Beside the instructions in the off-site store: the markers were paused in this epoch.
_PAUSE = re.compile(r"paused-([1-9][0-9]*)\.json")

# What the record of a restore says of the ledger that it left.
_LEFT = ("ledger_epoch", "highest_ledger_no", "highest_entry_hash")

_LEDGER = text("""
    SELECT h.epoch, (SELECT entry_hash FROM ledger_entry WHERE ledger_no = :ledger_no) AS entry_hash
    FROM ledger_head h WHERE h.id = 1
""")
# The head stays locked to the end, so two raises never look for the next epoch together. The store
# is asked meanwhile, and may take longer than an idle transaction is given.
_LOCK_HEAD = text("SELECT epoch FROM ledger_head WHERE id = 1 FOR UPDATE")
_WAIT_FOR_THE_STORE = text("SET LOCAL idle_in_transaction_session_timeout = 0")
_RECORD = text("""
    WITH restore AS (
        SELECT (detail ->> 'ledger_epoch')::int AS epoch,
               (detail ->> 'highest_ledger_no')::bigint AS last_no,
               detail ->> 'highest_entry_hash' AS entry_hash, manifest_key
        FROM backup_run
        WHERE id = :id AND kind = 'restore' AND environment = :environment AND result = 'verified'
    )
    SELECT epoch, last_no,
           last_no = 0 OR EXISTS (
               SELECT FROM ledger_entry e
               WHERE e.ledger_no = restore.last_no AND e.entry_hash = restore.entry_hash
           ) AS is_of_this_ledger,
           EXISTS (SELECT FROM receipt_log WHERE ledger_no > restore.last_no) AS took_records_since,
           -- The row of a copy is written after the copy, so what was made from it never has that.
           EXISTS (
               SELECT FROM backup_run copy
               WHERE copy.kind = 'nightly_copy' AND copy.manifest_key = restore.manifest_key
           ) AS knows_the_copy
    FROM restore
""")
_EPOCH = text("SELECT epoch FROM ledger_head WHERE id = 1")
_KNOWN = text("""
    SELECT ledger_epoch, floor, issued_at, key_id, signature, reason_code FROM resend_instruction
""")
# Why the floor is lower than the end of the ledger, as the operator reads it.
_FROM_BEFORE = (
    "The restored ledger ends at {0}. It is from before an epoch that began after {1}, and has"
    " nothing of what phones received in that epoch. So they send again everything above {1}."
)
_HAD_LOST = (
    "The server had lost entries that nobody told it of, and went on. Nobody knows which of its"
    " receipts are still true. So phones send again everything that they still have."
)
_NO_RESTORE = (
    "The recorded copy was made of this very database, so nothing was restored from it, and it"
    " does not say what the server had lost before. So phones send again everything that they still"
    " have."
)
_KEEP = text("""
    INSERT INTO resend_instruction (ledger_epoch, floor, issued_at, key_id, signature, reason_code)
    VALUES (:ledger_epoch, :floor, :issued_at, :key_id, :signature, :reason_code)
""")


class RefusedError(Exception):
    """Nothing was changed. The text tells the person at the command why."""


@dataclass(frozen=True, slots=True)
class Raised(ResendInstruction):
    """The instruction for the phones, and what only the operator hears."""

    # When the floor lies below the last entry that the restore left.
    why_lower: str | None


class _Kept(BaseModel):
    """An instruction as its object in the off-site store holds it."""

    model_config = ConfigDict(strict=True)

    format_version: Literal[1] = 1
    environment: str
    ledger_epoch: int
    floor: int
    issued_at: AwareDatetime
    key_id: str
    signature: str
    reason_code: str

    @property
    def signed_text(self) -> str:
        return resend_text(
            ledger_epoch=self.ledger_epoch,
            floor=self.floor,
            issued_at=self.issued_at,
            key_id=self.key_id,
        )


def record_restore(
    engine: Engine, settings: Settings, manifest_key: str, store: OffsiteStore | None = None
) -> Run:
    """Write down that this database was made from this copy: its epoch and its last entry.

    The restore commands of S44 write the same record for every restore that they make.
    """
    try:
        manifest = json.loads((store or OffsiteStore(settings)).get(manifest_key))
        copy_of = (manifest["format_version"], manifest["environment"])
        checksum, detail = manifest["dump_sha256"], {name: manifest[name] for name in _LEFT}
    except FileNotStoredError:
        raise RefusedError("The off-site store has nothing under this key.") from None
    except FileStoreError as error:
        raise RefusedError(f"The off-site store does not answer or refuses ({error}).") from None
    except (KeyError, TypeError, ValueError):
        raise RefusedError("This is not the manifest of a copy.") from None
    if copy_of != (FORMAT_VERSION, settings.environment):
        raise RefusedError("This is not a copy of this environment.")
    with transaction(engine) as db:
        ledger = db.execute(_LEDGER, {"ledger_no": detail["highest_ledger_no"]}).one()
    if ledger.epoch != detail["ledger_epoch"]:
        raise RefusedError("The ledger is in another epoch than this copy.")
    if detail["highest_ledger_no"] and ledger.entry_hash != detail["highest_entry_hash"]:
        raise RefusedError("The ledger does not have the last entry of this copy.")
    run = Run(RESTORE, settings.environment, database_time(engine))
    run.checksum, run.manifest_key, run.detail = checksum, manifest_key, detail
    write_row(engine, run)
    return run


def keep_pause_outside(
    engine: Engine, settings: Settings, store: OffsiteStore | None = None
) -> None:
    """While the markers are paused, the off-site store says so too, once for each epoch.

    Otherwise a restore of a copy from before the pause would make the server forget the loss.
    """
    if settings.offsite_bucket is None:
        return
    with transaction(engine) as db:
        epoch = db.execute(_EPOCH).scalar_one() if is_paused(db) else None
    if epoch is not None:
        _keep_pause(store or OffsiteStore(settings), settings.environment, epoch)


def raise_epoch(
    engine: Engine,
    settings: Settings,
    signer: ReceiptSigner,
    *,
    restore_id: uuid.UUID,
    reason: str,
    store: OffsiteStore | None = None,
) -> Raised:
    """Begin the epoch after every one that was ever begun."""
    if reason not in REASONS:
        raise RefusedError(f"The reason is one of: {', '.join(REASONS)}.")
    outside = _Outside(store or OffsiteStore(settings), settings.environment, signer)
    try:
        with transaction(engine) as db:
            return _raise(db, outside, restore_id, reason)
    except FileStoreError as error:
        raise RefusedError(
            f"The off-site store does not answer or refuses ({error}). Without it nobody knows"
            " which epochs there were, or whether the markers were paused, so the epoch was not"
            " raised."
        ) from None


def _raise(db: Session, outside: "_Outside", restore_id: uuid.UUID, reason: str) -> Raised:
    db.execute(_WAIT_FOR_THE_STORE)
    share_audit_lock(db)
    epoch: int = db.execute(_LOCK_HEAD).scalar_one()
    restore = _recorded(db, restore_id, outside.environment, epoch)
    ever = outside.all()
    removed = _removed_by_the_restore(db, outside.environment, ever.instructions)
    floor, why_lower = _floor(restore.last_no, removed)
    if reason == LOSS_FOUND_LATE or is_paused(db) or ever.knows_of_a_loss:
        floor, why_lower = 0, _HAD_LOST
    elif restore.knows_the_copy:
        floor, why_lower = 0, _NO_RESTORE
    now = db.execute(text("SELECT clock_timestamp()")).scalar_one().astimezone(UTC)
    raised = outside.signer.resend(
        ledger_epoch=1 + max([epoch, *(one.ledger_epoch for one in removed)]),
        floor=floor,
        issued_at=now,
    )
    kept = _Kept(environment=outside.environment, reason_code=reason, **asdict(raised))
    # Outside first: an epoch that phones may have heard of is never forgotten. When this stops
    # half way, the next raise finds the object and goes one further.
    outside.add(kept)
    begin_epoch(
        db,
        raised.ledger_epoch,
        content_hash=hashlib.sha256(kept.signed_text.encode()).hexdigest(),
        actor=current_actor(),
    )
    for one in (*removed, kept):
        db.execute(_KEEP, one.model_dump())
    end_pause(db, by="raise_epoch")
    audit.write(
        db,
        "ledger.epoch_raised",
        reason_code=reason,
        detail={"ledger_epoch": raised.ledger_epoch, "floor": floor, "put_back": len(removed)},
    )
    return Raised(**asdict(raised), why_lower=why_lower)


def _floor(last_no: int, removed: list[_Kept]) -> tuple[int, str | None]:
    """Up to where every receipt that a phone can still believe is true of this ledger, if no loss
    is known of. And why that is not its end."""
    lowest = min((one.floor for one in removed), default=last_no)
    if lowest < last_no:
        return lowest, _FROM_BEFORE.format(last_no, lowest)
    return last_no, None


def _recorded(db: Session, restore_id: uuid.UUID, environment: str, epoch: int) -> Row[Any]:
    """What the record says of this restore, if it is the last thing that happened to the ledger."""
    restore = db.execute(_RECORD, {"id": restore_id, "environment": environment}).one_or_none()
    if restore is None:
        raise RefusedError("There is no record of this restore. ops/sync/record-restore makes it.")
    if restore.epoch != epoch:
        raise RefusedError("The epoch was raised after this restore already.")
    if not restore.is_of_this_ledger:
        raise RefusedError("The ledger does not have the last entry that this restore left.")
    if restore.took_records_since:
        raise RefusedError(
            "There are receipts above the last entry that this restore left. If it was another"
            " copy, record that one. If the server took records since, do not restore again: they"
            " would be lost. Leave the API and the worker stopped, make a copy now, record that"
            " one, and raise the epoch from it."
        )
    return restore


def _removed_by_the_restore(db: Session, environment: str, ever: dict[int, _Kept]) -> list[_Kept]:
    """What stands in the off-site store and not in the restored database, the oldest first."""
    known = {
        row["ledger_epoch"]: _Kept(environment=environment, **row)
        for row in db.execute(_KNOWN).mappings()
    }
    for epoch, one in known.items():
        if ever.get(epoch) != one:
            raise RefusedError(
                f"The off-site store does not hold the instruction of epoch {epoch} as the database"
                " does. Is it the store of this server?"
            )
    return [ever[epoch] for epoch in sorted(ever.keys() - known.keys())]


def _folder(environment: str) -> str:
    return f"resend/{environment}/"


def _keep_pause(store: OffsiteStore, environment: str, epoch: int) -> None:
    """The key says all that a raise has to know. The content is for people."""
    key = f"{_folder(environment)}paused-{epoch}.json"
    if key not in store.keys(key):
        said = {"format_version": 1, "environment": environment, "ledger_epoch": epoch}
        store.put(key, json.dumps(said, indent=1).encode())


@dataclass(frozen=True, slots=True)
class _Ever:
    """What the off-site store tells of a server."""

    # By the epoch that each began.
    instructions: dict[int, _Kept]
    # The epochs in which the markers were paused.
    paused: frozenset[int]

    @property
    def knows_of_a_loss(self) -> bool:
        """One that no epoch since has told the phones, as only a floor of 0 does."""
        told = max(
            (one.ledger_epoch for one in self.instructions.values() if not one.floor), default=0
        )
        return any(epoch >= told for epoch in self.paused)


class _Outside:
    """Every instruction ever signed, in the off-site store, which no restore turns back."""

    def __init__(self, store: OffsiteStore, environment: str, signer: ReceiptSigner) -> None:
        self.environment = environment
        self.signer = signer
        self._store = store
        self._prefix = _folder(environment)

    def all(self) -> _Ever:
        """One that cannot be read ends the raise, because nobody knows then which epoch it had."""
        instructions, paused = {}, set()
        for key in self._store.keys(self._prefix):
            pause = _PAUSE.fullmatch(key.removeprefix(self._prefix))
            if pause:
                paused.add(int(pause[1]))
            else:
                one = self._read(key)
                instructions[one.ledger_epoch] = one
        return _Ever(instructions, frozenset(paused))

    def add(self, one: _Kept) -> None:
        key, content = self._key(one), one.model_dump_json(indent=1).encode()
        self._store.put(key, content)
        if self._store.get(key) != content:
            raise RefusedError("The off-site store did not keep the instruction as it was written.")

    def _read(self, key: str) -> _Kept:
        try:
            one = _Kept.model_validate_json(self._store.get(key))
        except ValidationError:
            raise RefusedError(f"The object {key} is no instruction.") from None
        # One of an earlier key cannot be checked here. The phones know that key, and check it.
        is_signed = one.key_id != self.signer.key_id or self.signer.signed(
            one.signed_text, one.signature
        )
        if one.environment != self.environment or key != self._key(one) or not is_signed:
            raise RefusedError(f"The object {key} is no instruction of this server.")
        return one

    def _key(self, one: _Kept) -> str:
        return f"{self._prefix}{one.ledger_epoch}.json"
