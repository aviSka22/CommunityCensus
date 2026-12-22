"""The route registry: closed by default (ADR-0025, security.md section 6)."""

from app.core.routes.callers import Caller, Resolver, closed
from app.core.routes.declaration import Declaration, declare
from app.core.routes.gated import Db, GatedRoute, gated_router
from app.core.routes.walk import RouteRefusedError, check_served_routes, undeclared_routes

__all__ = [
    "Caller",
    "Db",
    "Declaration",
    "GatedRoute",
    "Resolver",
    "RouteRefusedError",
    "check_served_routes",
    "closed",
    "declare",
    "gated_router",
    "undeclared_routes",
]
