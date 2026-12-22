"""Start the worker: ``python -m app.worker``."""

import signal
import sys
import threading

from app.core.db import make_engine
from app.core.logging import configure_logging
from app.core.settings import ConfigTable
from app.start import settings_or_refusal
from app.worker.jobs import HANDLERS
from app.worker.loop import Worker

_REFUSED = 2


def main() -> int:
    settings = settings_or_refusal()
    if settings is None:
        return _REFUSED
    configure_logging(settings.log_level)
    stop = threading.Event()
    for name in (signal.SIGTERM, signal.SIGINT):
        signal.signal(name, lambda _number, _frame: stop.set())
    engine = make_engine(
        settings.database_url_app.get_secret_value(), pool_size=settings.db_pool_worker
    )
    Worker(engine, ConfigTable(engine), HANDLERS).run_until(stop)
    engine.dispose()
    return 0


if __name__ == "__main__":
    sys.exit(main())
