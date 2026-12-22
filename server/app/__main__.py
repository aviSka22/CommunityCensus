"""Start the API: ``python -m app``."""

import os
import sys

import uvicorn

from app.core.config import ConfigurationError, load_settings
from app.core.logging import configure_logging
from app.main import create_app

_REFUSED = 2


def main() -> int:
    try:
        settings = load_settings(os.environ)
    except ConfigurationError as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    app = create_app(settings)
    configure_logging(settings.log_level)
    uvicorn.run(
        app,
        host=settings.api_host,
        port=settings.api_port,
        log_config=None,
        access_log=False,
        server_header=False,
        proxy_headers=False,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
