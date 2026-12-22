"""Start the API: ``python -m app``."""

import sys

import uvicorn

from app.core.logging import configure_logging
from app.core.routes import RouteRefusedError
from app.main import create_app
from app.start import settings_or_refusal

_REFUSED = 2


def main() -> int:
    settings = settings_or_refusal()
    if settings is None:
        return _REFUSED
    try:
        app = create_app(settings)
    except RouteRefusedError as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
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
