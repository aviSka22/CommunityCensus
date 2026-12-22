"""Enter one member: ``tools/people/add-member``. For the technical team only."""

import argparse
import os
import re
import sys
import unicodedata
import uuid

from sqlalchemy import Engine, text

from app.core import audit
from app.core.actor import Actor, acting_as
from app.core.config import ConfigurationError, OperatorSettings, load
from app.core.db import make_engine, transaction

_MOBILE = re.compile(r"[0-9]{10}")
_LONGEST_NAME = 100
_REFUSED = 2

_ADD = text("""
    INSERT INTO member (id, mobile, name, language) VALUES (:id, :mobile, :name, :language)
    ON CONFLICT (mobile) DO NOTHING RETURNING id
""")


class RefusedMemberError(Exception):
    """Nobody was entered. The message repeats neither the number nor the name."""


def add_member(engine: Engine, mobile: str, name: str, language: str) -> uuid.UUID:
    """An active member, with the entry of the audit trail. Gives the ID."""
    if not _MOBILE.fullmatch(mobile):
        raise RefusedMemberError("A mobile number has ten digits, 0 to 9, and nothing else.")
    name = " ".join(unicodedata.normalize("NFC", name).split())
    if (
        not 0 < len(name) <= _LONGEST_NAME
        or not name.replace("\u200c", "").replace("\u200d", "").isprintable()
    ):
        raise RefusedMemberError(f"A name has 1 to {_LONGEST_NAME} characters.")
    member_id = uuid.uuid4()
    with transaction(engine) as db:
        given = {"id": member_id, "mobile": mobile, "name": name, "language": language}
        if db.execute(_ADD, given).scalar() is None:
            raise RefusedMemberError("A member with this number exists already.")
        audit.write(db, "member.created", subject=("member", member_id))
    return member_id


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/people/add-member")
    options.add_argument("--mobile", required=True, help="ten digits")
    options.add_argument("--name", required=True)
    options.add_argument("--language", required=True, choices=["kn", "en"])
    asked = options.parse_args()
    try:
        settings = load(OperatorSettings, os.environ)
        engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=1)
        with acting_as(Actor("technical", label=settings.operator_id)):
            member_id = add_member(engine, asked.mobile, asked.name, asked.language)
    except (ConfigurationError, RefusedMemberError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    sys.stdout.write(f"{member_id}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
