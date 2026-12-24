"""An off-site store in memory, what the nightly copy leaves in it, and what comes of that.

``tests/recovery`` makes real copies in a real store.
"""

import json
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import Engine, text

from app.core.config import Settings, load_settings
from app.core.files import FileNotStoredError, FileStoreError
from app.core.ops.offsite import OffsiteStore
from app.core.ops.runs import Run, database_time, write_row
from app.modules.sync.markers import publish_newest
from app.modules.sync.receipts import ReceiptSigner
from tests.conftest import STARTING_ENVIRONMENT
from tests.databases import CensusDatabase

OFFSITE = {
    "OFFSITE_BUCKET": "offsite",
    "OFFSITE_ENDPOINT": "https://127.0.0.1:1",
    "OFFSITE_ACCESS_KEY": "synthetic-access",
    "OFFSITE_SECRET_KEY": "synthetic-hidden-part",
    "BACKUP_PUBLIC_KEY": "age1synthetic",
    "BACKUP_SCRATCH_DIR": "/scratch",
}


def settings_of(database: CensusDatabase, **changes: str) -> Settings:
    given = {**STARTING_ENVIRONMENT, **OFFSITE, "DATABASE_URL_APP": database.app}
    return load_settings(given | changes)


class SyntheticStore(OffsiteStore):
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.refuses = False
        self.asked = 0
        self.meanwhile: Callable[[], object] = lambda: None

    def get(self, key: str) -> bytes:
        self._answer()
        if key not in self.objects:
            raise FileNotStoredError("NoSuchKey")
        return self.objects[key]

    def put(self, key: str, content: bytes) -> None:
        self._answer()
        self.objects[key] = content

    def keys(self, prefix: str) -> list[str]:
        self._answer()
        return sorted(key for key in self.objects if key.startswith(prefix))

    def _answer(self) -> None:
        self.asked += 1
        self.meanwhile()
        if self.refuses:
            raise FileStoreError("AccessDenied")


@dataclass
class Copies:
    """The nightly copies of one server."""

    engine: Engine
    settings: Settings
    store: SyntheticStore = field(default_factory=SyntheticStore)

    @property
    def signer(self) -> ReceiptSigner:
        return ReceiptSigner(self.settings.receipt_signing_key)

    def publish(self, settings: Settings | None = None) -> None:
        """One run of the job that publishes the marker."""
        publish_newest(self.engine, settings or self.settings, self.signer, self.store)

    def make(
        self,
        *,
        up_to: int | None = None,
        manifest: dict[str, Any] | None = None,
        detail: dict[str, Any] | None = None,
    ) -> Run:
        """One that holds the ledger as it is now, or as it was at an earlier number.

        ``manifest`` and ``detail`` change what the manifest and what the row says of it.
        """
        with self.engine.connect() as connection:
            epoch, highest_no, highest_hash = connection.execute(
                text("""
                    SELECT h.epoch, e.ledger_no, e.entry_hash FROM ledger_head h, ledger_entry e
                    WHERE e.ledger_no = coalesce(:up_to, h.last_no)
                """),
                {"up_to": up_to},
            ).one()
        run = Run("nightly_copy", self.settings.environment, database_time(self.engine))
        run.checksum = f"{run.id.int:064x}"
        run.manifest_key = f"nightly/{run.environment}/2026-01-31/{run.id}/manifest.json"
        facts = {
            "ledger_epoch": epoch,
            "highest_ledger_no": highest_no,
            "highest_entry_hash": highest_hash,
            "compared_up_to": highest_no,
        }
        run.detail = facts | {"dump_bytes": 1000} | (detail or {})
        told = {
            "format_version": 1,
            "environment": run.environment,
            "run_id": str(run.id),
            "dump_sha256": run.checksum,
            **facts,
        }
        self.store.objects[run.manifest_key] = json.dumps(told | (manifest or {})).encode()
        write_row(self.engine, run)
        return run


def markers(engine: Engine) -> list[tuple[int, int, str]]:
    """Epoch, number and source of each, the newest last."""
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                "SELECT ledger_epoch, secured_up_to, source FROM secured_marker"
                " ORDER BY published_at"
            )
        )
        return [(row.ledger_epoch, row.secured_up_to, row.source) for row in rows]


def paused(engine: Engine) -> bool:
    with engine.connect() as connection:
        value: bool = connection.execute(
            text("SELECT value FROM config WHERE key = 'markers_paused'")
        ).scalar_one()
    return value
