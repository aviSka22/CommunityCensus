"""The commands of the database's structure.

python -m migrations bootstrap    once for each database, with its admin account
python -m migrations              bring the database to the newest revision
"""

import argparse
import os
import sys

import psycopg
import sqlalchemy.exc

from app.core.config import BootstrapSettings, ConfigurationError, MigrationSettings, load
from migrations.bootstrap import bootstrap
from migrations.upgrade import NotPreparedError, known_revisions, upgrade

_REFUSED = 2


def main() -> int:
    options = argparse.ArgumentParser(prog="python -m migrations")
    options.add_argument("step", nargs="?", choices=("upgrade", "bootstrap"), default="upgrade")
    try:
        if options.parse_args().step == "bootstrap":
            addresses = load(BootstrapSettings, os.environ)
            bootstrap(
                addresses.database_url_admin.get_secret_value(),
                addresses.database_url_release.get_secret_value(),
                addresses.database_url_app.get_secret_value(),
            )
            sys.stdout.write("The database is prepared.\n")
        else:
            upgrade(load(MigrationSettings, os.environ).database_url_release.get_secret_value())
            sys.stdout.write(f"The database is at revision {known_revisions()[-1]}.\n")
    except (ConfigurationError, NotPreparedError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    except (psycopg.OperationalError, sqlalchemy.exc.OperationalError) as error:
        cause = error.orig if isinstance(error, sqlalchemy.exc.OperationalError) else error
        if getattr(cause, "sqlstate", None) is not None:
            raise  # The database did answer, so this is something else.
        # The driver's own text can hold the address.
        sys.stderr.write(
            "The database does not answer at the given address, or refuses this login.\n"
        )
        return _REFUSED
    return 0


if __name__ == "__main__":
    sys.exit(main())
