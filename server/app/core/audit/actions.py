"""Every action the audit trail knows, with the detail keys it may carry.

A new action gets its entry here. A key not named here cannot be written, and each kind of
value has a form that no name, mobile number, one-time code or free text fits.
"""

import re
import uuid
from collections.abc import Mapping
from dataclasses import dataclass, field
from enum import Enum
from types import MappingProxyType

_CODE = re.compile(r"[a-z][a-z_]*(\.[a-z_]+)*")
_ROUTE = re.compile(r"/v1(/[a-z0-9_-]+|/\{[a-z_]+\})*")
_LONGEST = 100
# A mobile number has ten digits. No count or ledger number of the census comes near that.
_LARGEST = 99_999_999


class Kind(Enum):
    """What a detail value may be."""

    ID = "id"
    CODE = "code"
    NUMBER = "number"
    FLAG = "flag"
    ROUTE = "route"

    def fits(self, value: object) -> bool:
        match self:
            case Kind.ID:
                return isinstance(value, uuid.UUID)
            case Kind.NUMBER:
                return type(value) is int and abs(value) <= _LARGEST
            case Kind.FLAG:
                return isinstance(value, bool)
            case Kind.CODE:
                return _matches(_CODE, value)
            case Kind.ROUTE:
                return _matches(_ROUTE, value)


def is_code(value: object) -> bool:
    """Lower-case words joined by dots and underscores. It holds no digit and no space."""
    return Kind.CODE.fits(value)


def _matches(form: re.Pattern[str], value: object) -> bool:
    return isinstance(value, str) and len(value) <= _LONGEST and form.fullmatch(value) is not None


@dataclass(frozen=True, slots=True)
class Action:
    """One action, named ``area.what_happened``."""

    name: str
    detail: Mapping[str, Kind] = field(default_factory=dict)


_ACTIONS = (
    Action("access.refused", {"route": Kind.ROUTE, "method": Kind.CODE}),
    Action("config.changed", {"key": Kind.CODE, "before": Kind.NUMBER, "after": Kind.NUMBER}),
    Action("ops.used", {"command": Kind.CODE}),
    Action(
        "retention.pruned",
        {
            "idempotency_key": Kind.NUMBER,
            "job": Kind.NUMBER,
            "push_send": Kind.NUMBER,
            "diagnostic_event": Kind.NUMBER,
            "already_counted_check": Kind.NUMBER,
        },
    ),
)

ACTIONS: Mapping[str, Action] = MappingProxyType({action.name: action for action in _ACTIONS})
