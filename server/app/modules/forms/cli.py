"""The commands for the form, until the Forms area takes their place (S56).

For the technical team. The files are those of ``data/reference/forms/``, each reviewed as its
README says. A file is given by its name there, or by a path that begins with "/".
"""

import argparse
import os
import sys
import uuid
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.core.actor import Actor, acting_as
from app.core.config import ConfigurationError, FormSettings, load
from app.core.db import make_engine, transaction
from app.core.instants import INDIAN_TIME
from app.core.place_files import RefusedPlacesError
from app.core.settings import ConfigTable
from app.modules.forms import location_rules
from app.modules.forms import publish as change
from app.modules.forms.review import FORMS, committed_review, not_for_live
from app.modules.forms.sheet import sheet_of
from app.modules.forms.validate import (
    CheckedForm,
    Finding,
    RefusedFormError,
    read_form,
    read_text,
)

_FAILED = 1
_REFUSED = 2
_BASE = "form-v0001.json"
_RULES = "location-rules.json"


@dataclass(frozen=True, slots=True)
class _Run:
    """What a command that uses the database has."""

    asked: argparse.Namespace
    engine: Engine
    live: bool
    now: datetime


def _validate(run: _Run) -> str:
    file = _content(run.asked.file)
    with transaction(run.engine) as db:
        same = change.loaded_as(db, file)
        if same is not None:
            return f"This is loaded. {_as_it_stands(same)}"
        checked = change.check_next(db, file)
    _tell_warnings(checked.warnings)
    said = f"This can be loaded as version {checked.form.version_no}."
    reasons = not_for_live(checked, committed_review()) if run.live else {}
    return f"{said} {change.NotForLiveError(reasons)}" if reasons else said


def _load(run: _Run) -> str:
    with transaction(run.engine) as db:
        version = change.load(
            db,
            _content(run.asked.file),
            live=run.live,
            review=committed_review(),
            now=run.now,
            as_withdrawn=run.asked.withdrawn,
        )
    _tell_warnings(version.warnings)
    return _told(version)


def _load_base(run: _Run) -> str:
    with transaction(run.engine) as db:
        version = change.load_base(
            db, _content(Path(_BASE)), live=run.live, review=committed_review(), now=run.now
        )
        rules = location_rules.load_base(db, now=run.now)
    form = "Nothing changed: there is a form." if version is None else _told(version)
    rule = "\n".join(map(_rule_told, rules)) or "Nothing changed: there is a location rule."
    return f"{form}\n{rule}"


def _publish(run: _Run) -> str:
    lead = ConfigTable(run.engine).integer("form_start_lead_hours")
    starts_at: datetime = run.asked.starts_at
    with transaction(run.engine) as db:
        version = change.publish(
            db, run.asked.version, starts_at, live=run.live, lead_hours=lead, now=run.now
        )
    return _told(version)


def _withdraw(run: _Run) -> str:
    with transaction(run.engine) as db:
        return _told(change.withdraw(db, run.asked.version, now=run.now))


def _test_group(run: _Run) -> str:
    in_group = run.asked.wanted == "on"
    with transaction(run.engine) as db:
        changed = change.set_test_group(db, run.asked.member, in_group=in_group)
    stands = "is in the test group" if in_group else "is not in the test group"
    return f"{'' if changed else 'Nothing changed: '}The member {stands}."


def _apply_rules(run: _Run) -> str:
    with transaction(run.engine) as db:
        changes = location_rules.apply(db, _content(run.asked.file), now=run.now)
    return "\n".join(map(_rule_told, changes)) or "Nothing changed: these are the location rules."


_COMMANDS: Mapping[str, Callable[[_Run], str]] = {
    "validate": _validate,
    "load": _load,
    "publish": _publish,
    "withdraw": _withdraw,
    "test-group": _test_group,
    "load-base": _load_base,
    "location-rules": _apply_rules,
}


def _told(version: change.Version) -> str:
    return f"{'' if version.changed else 'Nothing changed: '}{_as_it_stands(version)}"


def _as_it_stands(version: change.Version) -> str:
    said = f"Version {version.number} is {version.status}"
    if version.status == "published" and version.starts_at is not None:
        said += f" and starts at {version.starts_at.astimezone(INDIAN_TIME):%Y-%m-%d %H:%M} (India)"
    return f"{said}. Its hash is {version.hash}."


def _rule_told(change: location_rules.Change) -> str:
    before = f", and not {change.before} any more" if change.before else ""
    return f"The location rule of {change.name} is {change.rule}{before}."


def _tell_warnings(warnings: tuple[Finding, ...]) -> None:
    for warning in warnings:
        sys.stderr.write(f"Look at this: {warning}\n")


def _sheet(file: Path) -> str:
    """Of what stands in the file, whatever is loaded. It needs no database."""
    text = read_text(_content(file))
    return sheet_of(CheckedForm(text, read_form(text), changes_core=False, warnings=()))


def _check_rules(file: Path) -> str:
    """Whatever is applied. It needs no database either."""
    rules = location_rules.check(_content(file))
    said = [f"{rules.names[place]}: {rule}" for place, rule in rules.by_place.items()]
    return "\n".join(["This can be applied. Every other district follows the state.", *said])


def _content(file: Path) -> bytes:
    return (FORMS / file).read_bytes()


def _moment(given: str) -> datetime:
    moment = datetime.fromisoformat(given)
    if moment.tzinfo is None:
        raise argparse.ArgumentTypeError("say the zone too, as in 2027-01-20T06:00+05:30")
    return moment.astimezone(UTC)


def _options() -> argparse.ArgumentParser:
    options = argparse.ArgumentParser(prog="tools/ops/forms", description=__doc__)
    commands = options.add_subparsers(dest="command", required=True)

    of_file = argparse.ArgumentParser(add_help=False)
    of_file.add_argument("file", type=Path, help="as form-v0002.json")
    of_version = argparse.ArgumentParser(add_help=False)
    of_version.add_argument("version", type=int)

    commands.add_parser(
        "validate", parents=[of_file], help="say what is wrong with a file; changes nothing"
    )
    loads = commands.add_parser(
        "load", parents=[of_file], help="take a file as the next version, for the test group only"
    )
    loads.add_argument(
        "--withdrawn",
        action="store_true",
        help="as withdrawn: the only way on live for a version that may not be used there",
    )
    publishes = commands.add_parser(
        "publish", parents=[of_version], help="give a version to every phone"
    )
    publishes.add_argument(
        "--starts-at",
        required=True,
        type=_moment,
        metavar="TIME",
        help="when new forms begin to use it, as 2027-01-20T06:00+05:30",
    )
    commands.add_parser("withdraw", parents=[of_version], help="keep new forms off a version")
    group = commands.add_parser(
        "test-group", help="whether a member's phone gets versions that are being tried out"
    )
    group.add_argument("member", type=uuid.UUID, help="the member's ID")
    group.add_argument("wanted", choices=["on", "off"])
    commands.add_parser(
        "sheet", parents=[of_file], help="print a file as a table in both languages"
    )
    commands.add_parser(
        "load-base",
        help="version 1 when there is no version at all, and the first location rule likewise",
    )
    rules = commands.add_parser(
        "location-rules", help="whether phones look for their location, by district"
    )
    rules.add_argument("step", choices=["check", "apply"])
    rules.add_argument("file", nargs="?", type=Path, default=Path(_RULES), help=f"or {_RULES}")
    return options


def _said(asked: argparse.Namespace) -> str:
    if asked.command == "sheet":
        return _sheet(asked.file)
    if asked.command == "location-rules" and asked.step == "check":
        return _check_rules(asked.file)
    return _with_the_database(asked)


def _with_the_database(asked: argparse.Namespace) -> str:
    settings = load(FormSettings, os.environ)
    engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=1)
    run = _Run(asked, engine, settings.environment == "live", datetime.now(UTC))
    try:
        with acting_as(Actor("technical", label=settings.operator_id)):
            return _COMMANDS[asked.command](run)
    finally:
        engine.dispose()


def main() -> int:
    asked = _options().parse_args()
    try:
        said = _said(asked)
    except (
        ConfigurationError,
        RefusedFormError,
        RefusedPlacesError,
        change.NotForLiveError,
        change.RefusedChangeError,
        location_rules.RefusedRulesError,
    ) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    except OSError as error:
        sys.stderr.write(f"{error.filename}: {error.strerror}\n")
        return _REFUSED
    except SQLAlchemyError as error:
        # The driver's own text can hold the address, so only its kind is said.
        sys.stderr.write(f"The database does not answer or refuses ({type(error).__name__}).\n")
        return _FAILED
    sys.stdout.write(f"{said.rstrip()}\n")
    return 0
