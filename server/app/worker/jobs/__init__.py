"""Every kind of job, one module each."""

from collections.abc import Mapping
from types import MappingProxyType

from app.core.config import Settings
from app.worker.jobs import audit_checkpoint, nightly_copy, retention
from app.worker.registry import Handler


def handlers(settings: Settings) -> Mapping[str, Handler]:
    return MappingProxyType(
        {
            "audit.checkpoint": audit_checkpoint.run,
            "backup.nightly_copy": nightly_copy.handler(settings),
            "ops.retention": retention.run,
        }
    )
