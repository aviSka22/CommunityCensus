"""Every kind of job, one module each."""

from collections.abc import Mapping
from types import MappingProxyType

from app.worker.jobs import audit_checkpoint, retention
from app.worker.registry import Handler

HANDLERS: Mapping[str, Handler] = MappingProxyType(
    {
        "audit.checkpoint": audit_checkpoint.run,
        "ops.retention": retention.run,
    }
)
