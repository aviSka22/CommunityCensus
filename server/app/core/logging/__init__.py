"""Structured logs that never hold content."""

from app.core.logging.setup import JsonFormatter, configure_logging

__all__ = ["JsonFormatter", "configure_logging"]
