"""What the API and the worker check before they start."""

import os
import sys

from sqlalchemy import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import ConfigurationError, Settings, load_settings
from app.core.db import make_engine
from app.core.db.checks import login_problems
from app.core.settings import ConfigTable
from app.modules.forms.publish import lead_is_too_short


def settings_or_refusal() -> Settings | None:
    """The settings, or None after the reason for not starting was written.

    A database out of reach is such a reason too: a login that cannot be checked is not trusted.
    Whatever started the program starts it again.
    """
    try:
        settings = load_settings(os.environ)
        problems = _database_problems(settings)
    except ConfigurationError as error:
        sys.stderr.write(f"{error}\n")
        return None
    if problems:
        sys.stderr.write(f"The server cannot start. {' '.join(problems)}\n")
        return None
    return settings


def _database_problems(settings: Settings) -> list[str]:
    engine = make_engine(settings.database_url_app.get_secret_value(), pool_size=1)
    live = settings.environment == "live"
    try:
        return [*login_problems(engine, live=live), *(_form_problems(engine) if live else ())]
    except SQLAlchemyError:
        # The driver's own text can hold the address, so it is not repeated.
        return ["The database does not answer, or it refuses the login of DATABASE_URL_APP."]
    finally:
        engine.dispose()


def _form_problems(engine: Engine) -> list[str]:
    if lead_is_too_short(ConfigTable(engine).integer("form_start_lead_hours")):
        return ["A new form could start too soon: form_start_lead_hours is under 48."]
    return []
