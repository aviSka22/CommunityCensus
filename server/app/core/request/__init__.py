"""What is true of every request: its ID, its client headers and its one log line."""

from app.core.request.client_headers import declare_client_headers
from app.core.request.middleware import RequestMiddleware, asked_route, route_templates
from app.core.request.network_address import network_address

__all__ = [
    "RequestMiddleware",
    "asked_route",
    "declare_client_headers",
    "network_address",
    "route_templates",
]
