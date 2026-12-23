"""The route registry: closed by default (ADR-0025, security.md section 6)."""

from app.core.routes.callers import NOBODY, UPLOAD_CREDENTIAL, Caller, Resolver, address_key
from app.core.routes.declaration import Declaration, declare
from app.core.routes.gated import Db, GatedRoute, gated_router
from app.core.routes.member_resolver import live_session, member_of
from app.core.routes.own_code import OR_BAD_LIMIT, OR_BAD_MARKER
from app.core.routes.walk import RouteRefusedError, check_served_routes, undeclared_routes

__all__ = [
    "NOBODY",
    "OR_BAD_LIMIT",
    "OR_BAD_MARKER",
    "UPLOAD_CREDENTIAL",
    "Caller",
    "Db",
    "Declaration",
    "GatedRoute",
    "Resolver",
    "RouteRefusedError",
    "address_key",
    "check_served_routes",
    "declare",
    "gated_router",
    "live_session",
    "member_of",
    "undeclared_routes",
]
