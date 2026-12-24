"""A secured marker with no copy behind it: ``tools/ops/standin-marker``. Never for live.

With it, removing the details of a household can be tried on a test server on any day. Its source
says ``standin``, which no released app takes for a marker.
"""

import argparse
import os
import sys

from sqlalchemy import Engine, text

from app.core import audit
from app.core.actor import Actor, acting_as
from app.core.config import ConfigurationError, StandinMarkerSettings, load
from app.core.db import make_engine, transaction
from app.modules.sync.markers import add_marker
from app.modules.sync.receipts import ReceiptSigner
from app.modules.sync.restore_checks import copies_are_in_doubt

_REFUSED = 2

_LEDGER = text("""
    SELECT h.epoch, h.last_no, coalesce(max(m.secured_up_to), 0) AS marked_up_to
    FROM ledger_head h LEFT JOIN secured_marker m ON m.ledger_epoch = h.epoch
    WHERE h.id = 1 GROUP BY h.id
""")


class RefusedMarkerError(Exception):
    """Nothing was published."""


def publish_standin(engine: Engine, signer: ReceiptSigner, up_to: int) -> None:
    """Under the rules of a real marker: no pause, no number the ledger lacks, and never down."""
    with transaction(engine) as db:
        ledger = db.execute(_LEDGER).one()
        if not 1 <= up_to <= ledger.last_no:
            raise RefusedMarkerError(f"The ledger ends at {ledger.last_no}.")
        if up_to < ledger.marked_up_to:
            raise RefusedMarkerError(f"There is a marker up to {ledger.marked_up_to} already.")
        if copies_are_in_doubt(db):
            raise RefusedMarkerError("A restore check failed, so no phone is told a marker.")
        marker = add_marker(
            db, signer, epoch=ledger.epoch, up_to=up_to, source="standin", backup_run_id=None
        )
        if marker is None:
            raise RefusedMarkerError("The markers are paused: the server lost entries.")
        audit.write(db, "ops.used", detail={"command": "standin_marker"})


def _publish(up_to: int) -> None:
    settings = load(StandinMarkerSettings, os.environ)
    if not settings.secured_standin_enabled:
        raise RefusedMarkerError("SECURED_STANDIN_ENABLED is not true.")
    engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=1)
    try:
        with acting_as(Actor("technical", label=settings.operator_id)):
            publish_standin(engine, ReceiptSigner(settings.receipt_signing_key), up_to)
    finally:
        engine.dispose()


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/ops/standin-marker")
    options.add_argument(
        "--up-to", required=True, type=int, metavar="N", help="the highest ledger number it covers"
    )
    asked = options.parse_args()
    try:
        _publish(asked.up_to)
    except (ConfigurationError, RefusedMarkerError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    sys.stdout.write(f"Phones may let go of every household up to {asked.up_to}.\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
