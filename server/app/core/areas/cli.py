"""Bring a list of places into the database of this server.

For the technical team. The files are those of ``data/reference/places/``; its README says how
they are changed. Nothing is written when they break a rule.
"""

import argparse
import os
import sys
from pathlib import Path

from sqlalchemy.exc import SQLAlchemyError

from app.core.actor import Actor, acting_as
from app.core.areas import loader
from app.core.config import ConfigurationError, PlaceSettings, load
from app.core.db import make_engine, transaction
from app.core.place_files import (
    BASE,
    IN_THIS_REPOSITORY,
    RefusedPlacesError,
    in_folder,
    read_places,
)

_FAILED = 1
_REFUSED = 2


def _options() -> argparse.ArgumentParser:
    options = argparse.ArgumentParser(prog="python -m app.core.areas", description=__doc__)
    of_folder = argparse.ArgumentParser(add_help=False)
    of_folder.add_argument(
        "--folder", type=Path, default=IN_THIS_REPOSITORY, help="another copy of the files"
    )
    commands = options.add_subparsers(dest="command", required=True)
    loads = commands.add_parser(
        "load", parents=[of_folder], help="make the places of this server those of the files"
    )
    loads.add_argument("list", help="the name of the list, as karnataka-1")
    commands.add_parser(
        "load-base",
        parents=[of_folder],
        help="the state, the districts and the taluks, when there is no place at all",
    )
    return options


def _run(asked: argparse.Namespace) -> str:
    settings = load(PlaceSettings, os.environ)
    first = asked.command == "load-base"
    places = read_places(in_folder(asked.folder), BASE if first else asked.list)
    engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=1)
    live = settings.environment == "live"
    try:
        with (
            acting_as(Actor("technical", label=settings.operator_id)),
            transaction(engine) as db,
        ):
            loaded = (loader.load_base if first else loader.load)(db, places, live=live)
    finally:
        engine.dispose()
    return "Nothing changed: there are places." if loaded is None else _told(loaded)


def _told(loaded: loader.Loaded) -> str:
    return (
        f"{loaded.list_id}, version {loaded.version}: {loaded.added} places added,"
        f" {loaded.changed} changed, {loaded.retired} retired;"
        f" {loaded.aliases_added} other names added, {loaded.aliases_retired} retired."
    )


def main() -> int:
    asked = _options().parse_args()
    try:
        said = _run(asked)
    except (ConfigurationError, RefusedPlacesError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    except SQLAlchemyError as error:
        # The driver's own text can hold the address, so only its kind is said.
        sys.stderr.write(f"The database does not answer or refuses ({type(error).__name__}).\n")
        return _FAILED
    sys.stdout.write(f"{said}\n")
    return 0
