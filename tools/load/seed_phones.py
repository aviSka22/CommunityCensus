"""Synthetic members who are signed in, each on a phone of their own, for a load run.

The server's own services make them. Only the code by SMS is left out, so the limits on codes
stay as they are. Never on live.
"""

import argparse
import json
import os
import sys
import uuid
from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import Engine

from app.core.actor import Actor, acting_as
from app.core.config import CommandSettings, ConfigurationError, load
from app.core.db import make_engine, transaction
from app.core.settings import ConfigTable
from app.modules.people.add_member import RefusedMemberError, add_member
from app.modules.signin.devices import Findings, Held, Phone, bind_device
from app.modules.signin.sessions import SessionService, no_roles, start_session

_REFUSED = 2


class _NeverOnLiveError(Exception):
    """Synthetic members are for the machines of tests."""


def seed_phones(engine: Engine, count: int) -> Iterator[dict[str, str]]:
    """What each phone keeps after a sign-in."""
    service = SessionService(ConfigTable(engine), no_roles)
    for number in range(count):
        member_id = add_member(engine, f"09{number:08}", "Synthetika Udaharane", "kn")
        phone = Phone(uuid.uuid4(), "android", "14", "Synthetic One", "0.1.0", False)
        with transaction(engine) as db:
            device = bind_device(db, member_id, phone, Held(None, None, None), Findings())
            tokens = start_session(db, service, member_id, device.id).tokens
        yield {
            "member_id": str(member_id),
            "device_id": str(device.id),
            "device_code": device.code,
            "access_token": tokens.access_token,
            "upload_credential": str(device.upload_credential),
        }


def _settings() -> CommandSettings:
    settings = load(CommandSettings, os.environ)
    if settings.environment == "live":
        raise _NeverOnLiveError("Synthetic members are never entered on live.")
    return settings


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/load/seed-phones")
    options.add_argument("--count", type=int, required=True)
    options.add_argument("file", type=Path, help="a new file: it will hold their tokens")
    asked = options.parse_args()
    try:
        settings = _settings()
        # The second reads the configuration while the first is in a transaction.
        engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=2)
        kept = os.open(asked.file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with (
            os.fdopen(kept, "w") as file,
            acting_as(Actor("technical", label=settings.operator_id)),
        ):
            file.writelines(f"{json.dumps(phone)}\n" for phone in seed_phones(engine, asked.count))
    except (ConfigurationError, _NeverOnLiveError, RefusedMemberError, FileExistsError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    return 0


if __name__ == "__main__":
    sys.exit(main())
