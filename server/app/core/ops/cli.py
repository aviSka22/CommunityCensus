"""Which command does what. Each use is an entry in the audit trail, under the person's name."""

import argparse
import json
import os
import sys
import uuid
from collections.abc import Callable, Mapping
from pathlib import Path

from psycopg.conninfo import make_conninfo
from sqlalchemy import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.core import audit
from app.core.actor import Actor, acting_as
from app.core.config import CommandSettings, ConfigurationError, load, load_settings
from app.core.db import make_engine, transaction
from app.core.logging import configure_logging
from app.core.ops.backup import NightlyCopy
from app.core.ops.restore import RestoreVerify
from app.core.ops.runs import Run
from app.core.ops.status import read_status
from app.core.settings import ConfigTable
from app.modules.sync.pause import WHAT_TO_DO
from app.modules.sync.receipts import ReceiptSigner
from app.modules.sync.reconcile import last_run, reconcile
from app.modules.sync.resend import (
    REASONS,
    WHEN_FOUND_LATE,
    RefusedError,
    raise_epoch,
    record_restore,
)

_FAILED = 1
_REFUSED = 2

type Command = Callable[[argparse.Namespace, CommandSettings, Engine], int]


def _nightly_copy(_asked: argparse.Namespace, settings: CommandSettings, engine: Engine) -> int:
    if settings.offsite_bucket is None:
        return _no_store()
    return _tell(NightlyCopy(settings, engine, ConfigTable(engine)).make())


def _restore_verify(asked: argparse.Namespace, settings: CommandSettings, engine: Engine) -> int:
    if settings.offsite_bucket is None:
        return _no_store()
    # A password on a command line could be read by every program of the machine.
    password = os.environ.get("PGPASSWORD")
    target = make_conninfo(asked.target, **({"password": password} if password else {}))
    run = RestoreVerify(settings, engine).check(asked.manifest, asked.private_key_file, target)
    return _tell(run)


def _no_store() -> int:
    sys.stderr.write("This environment has no off-site store: OFFSITE_BUCKET is not set.\n")
    return _REFUSED


def _tell(run: Run) -> int:
    """The row that was written, as one line of JSON."""
    told = {"run": str(run.id), "result": "verified" if run.verified else "failed"}
    if run.manifest_key:
        told["manifest"] = run.manifest_key
    sys.stdout.write(json.dumps({**told, **run.detail}) + "\n")
    return 0 if run.verified else _FAILED


def _record_restore(asked: argparse.Namespace, settings: CommandSettings, engine: Engine) -> int:
    if settings.offsite_bucket is None:
        return _no_store()
    run = record_restore(engine, settings, asked.manifest)
    sys.stderr.write(f"Next: ops/sync/raise-epoch --restore {run.id}. {WHEN_FOUND_LATE}\n")
    return _tell(run)


def _raise_epoch(asked: argparse.Namespace, settings: CommandSettings, engine: Engine) -> int:
    if settings.offsite_bucket is None:
        return _no_store()
    signer = ReceiptSigner(settings.receipt_signing_key)
    raised = raise_epoch(engine, settings, signer, restore_id=asked.restore, reason=asked.reason)
    told: dict[str, object] = {"ledger_epoch": raised.ledger_epoch, "floor": raised.floor}
    if raised.why_lower is not None:
        told["why_lower"] = raised.why_lower
    sys.stdout.write(json.dumps(told) + "\n")
    if raised.floor:
        sys.stderr.write(
            f"{WHEN_FOUND_LATE} It is not too late for that before the API starts: make a copy,"
            " record it, and raise the epoch once more.\n"
        )
    return 0


def _reconcile(_asked: argparse.Namespace, _settings: CommandSettings, engine: Engine) -> int:
    run = reconcile(engine)
    _tell_last_run(engine)
    return 0 if run.result == "balanced" else _FAILED


def _show_reconciliation(
    _asked: argparse.Namespace, _settings: CommandSettings, engine: Engine
) -> int:
    _tell_last_run(engine)
    return 0


def _tell_last_run(engine: Engine) -> None:
    with transaction(engine) as db:
        run = last_run(db)
    sys.stdout.write(json.dumps(run, indent=1, default=str) + "\n")


def _status(_asked: argparse.Namespace, settings: CommandSettings, engine: Engine) -> int:
    status = read_status(engine, pools=settings.db_pool_api + settings.db_pool_worker)
    sys.stdout.write(json.dumps(status, indent=1) + "\n")
    if status["markers_paused"]:
        sys.stderr.write(f"{WHAT_TO_DO}\n")
    return 0


# The name that the audit trail keeps, and the code that runs.
_COMMANDS: Mapping[str, Command] = {
    "backup_nightly_copy": _nightly_copy,
    "reconcile_run": _reconcile,
    "reconcile_show": _show_reconciliation,
    "restore_verify": _restore_verify,
    "status": _status,
    "sync_raise_epoch": _raise_epoch,
    "sync_record_restore": _record_restore,
}


def _options() -> argparse.ArgumentParser:
    options = argparse.ArgumentParser(prog="entry ops", description=__doc__)
    areas = options.add_subparsers(dest="area", required=True)
    areas.add_parser("status", help="the state in numbers, as JSON").set_defaults(runs="status")
    backup = areas.add_parser("backup").add_subparsers(dest="what", required=True)
    backup.add_parser("nightly-copy", help="make the off-site copy now").set_defaults(
        runs="backup_nightly_copy"
    )
    restore = areas.add_parser("restore").add_subparsers(dest="what", required=True)
    verify = restore.add_parser(
        "verify",
        help="restore a copy into an empty database, compare it with its manifest, and drop it",
    )
    verify.add_argument("--manifest", required=True, metavar="KEY")
    verify.add_argument("--private-key-file", required=True, type=Path, metavar="FILE")
    verify.add_argument(
        "--target", required=True, metavar="ADDRESS",
        help="the empty database, with its admin account; the password comes from PGPASSWORD",
    )  # fmt: skip
    verify.set_defaults(runs="restore_verify")
    # After a restore of the server's own database, with the API and the worker stopped, first the
    # one and then the other (sync-protocol.md section 10).
    sync = areas.add_parser("sync").add_subparsers(dest="what", required=True)
    record = sync.add_parser(
        "record-restore", help="write down where the restored ledger ends, from the copy's manifest"
    )
    record.add_argument("--manifest", required=True, metavar="KEY")
    record.set_defaults(runs="sync_record_restore")
    epoch = sync.add_parser(
        "raise-epoch", help="begin a new epoch, so that phones send again what the restore lost"
    )
    epoch.add_argument(
        "--restore", required=True, type=uuid.UUID, metavar="ID",
        help="the run that record-restore printed",
    )  # fmt: skip
    epoch.add_argument("--reason", required=True, choices=REASONS, help=WHEN_FOUND_LATE)
    epoch.set_defaults(runs="sync_raise_epoch")
    reconciliation = areas.add_parser("reconcile").add_subparsers(dest="what", required=True)
    reconciliation.add_parser(
        "run", help="compare submissions, receipts, ledger and phones now, as every night"
    ).set_defaults(runs="reconcile_run")
    reconciliation.add_parser("show", help="what the last comparison found, as JSON").set_defaults(
        runs="reconcile_show"
    )
    settings = areas.add_parser("settings").add_subparsers(dest="what", required=True)
    settings.add_parser(
        "check", help="name each setting that is missing or wrong; touches nothing"
    ).set_defaults(runs="settings_check")
    return options


def main() -> int:
    asked = _options().parse_args()
    try:
        if asked.runs == "settings_check":
            load_settings(os.environ)
            sys.stdout.write("The settings are complete.\n")
            return 0
        settings = load(CommandSettings, os.environ)
    except ConfigurationError as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    configure_logging(settings.log_level, sys.stderr)
    engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=2)
    try:
        with acting_as(Actor("technical", label=settings.operator_id)):
            with transaction(engine) as db:
                audit.write(db, "ops.used", detail={"command": asked.runs})
            return _COMMANDS[asked.runs](asked, settings, engine)
    except RefusedError as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    except SQLAlchemyError as error:
        # The driver's own text can hold the address, so only its kind is said.
        sys.stderr.write(f"The database does not answer or refuses ({type(error).__name__}).\n")
        return _FAILED
    finally:
        engine.dispose()
