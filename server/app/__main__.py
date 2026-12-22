"""Start the API: ``python -m app``."""

import asyncio
import sys

import uvicorn

from app.core.config import Settings
from app.core.logging import configure_logging
from app.core.routes import RouteRefusedError
from app.main import create_app
from app.start import settings_or_refusal
from app.tls import ServerCertificate, UnusableCertificateError

_REFUSED = 2
_DID_NOT_START = 3


class _NoCertificateError(Exception):
    """Only a development server may answer without TLS."""


def main() -> int:
    settings = settings_or_refusal()
    if settings is None:
        return _REFUSED
    try:
        app = create_app(settings)
        certificate = _certificate(settings)
    except (RouteRefusedError, UnusableCertificateError, _NoCertificateError) as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    configure_logging(settings.log_level)
    server = uvicorn.Server(
        uvicorn.Config(
            app,
            host=settings.api_host,
            port=settings.api_port,
            ssl_context_factory=(lambda _config, _default: certificate.context)
            if certificate
            else None,
            log_config=None,
            access_log=False,
            server_header=False,
            proxy_headers=False,
        )
    )
    asyncio.run(_serve(server, certificate))
    return 0 if server.started else _DID_NOT_START


def _certificate(settings: Settings) -> ServerCertificate | None:
    if settings.tls_key_file and settings.tls_cert_file:
        return ServerCertificate(settings.tls_key_file, settings.tls_cert_file)
    if settings.environment == "development":
        return None
    raise _NoCertificateError(
        "The server cannot start. TLS_KEY_FILE is missing. TLS_CERT_FILE is missing."
    )


async def _serve(server: uvicorn.Server, certificate: ServerCertificate | None) -> None:
    following = asyncio.create_task(certificate.follow()) if certificate else None
    await server.serve()
    if following:
        following.cancel()


if __name__ == "__main__":
    sys.exit(main())
