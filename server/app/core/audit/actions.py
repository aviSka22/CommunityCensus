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

from app.core.settings.keys import KEYS

_LONGEST = 100
# A mobile number has ten digits. No count or ledger number of the census comes near that.
_LARGEST = 99_999_999


class Kind(Enum):
    """What a detail value may be."""

    ID = "id"
    CODE = "code"
    NUMBER = "number"
    FLAG = "flag"
    SETTING = "setting"
    KEYED_HASH = "keyed hash"
    # Of a text that everybody may read. Never of a number, a name or a record.
    PUBLIC_HASH = "public hash"
    LIST_ID = "list ID"
    ROUTE = "route"

    def fits(self, value: object) -> bool:
        match self:
            case Kind.ID:
                return isinstance(value, uuid.UUID)
            case Kind.NUMBER:
                return type(value) is int and abs(value) <= _LARGEST
            case Kind.FLAG:
                return isinstance(value, bool)
            case Kind.SETTING:
                return isinstance(value, str) and value in KEYS
            case _:
                return _matches(_FORMS[self], value)


_FORMS = {
    Kind.CODE: re.compile(r"[a-z][a-z_]*(\.[a-z_]+)*"),
    Kind.ROUTE: re.compile(r"/v1(/[a-z0-9_-]+|/\{[a-z_]+\})*"),
    Kind.KEYED_HASH: re.compile(r"[0-9a-f]{64}"),
    Kind.PUBLIC_HASH: re.compile(r"[0-9a-f]{64}"),
    # As "karnataka-1". Too few digits for a mobile number or a one-time code.
    Kind.LIST_ID: re.compile(r"[a-z]+(-[0-9]{1,3})?"),
}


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
    Action("config.changed", {"key": Kind.SETTING, "before": Kind.NUMBER, "after": Kind.NUMBER}),
    Action("device.bound"),
    Action("device.credential_issued"),
    Action("device.replaced"),
    Action("form.location_rule_changed", {"rule": Kind.CODE, "hash": Kind.PUBLIC_HASH}),
    Action("form.test_group_changed", {"in_group": Kind.FLAG}),
    Action(
        "form.version_loaded",
        {"version": Kind.NUMBER, "hash": Kind.PUBLIC_HASH, "status": Kind.CODE},
    ),
    Action("form.version_published", {"version": Kind.NUMBER, "hash": Kind.PUBLIC_HASH}),
    Action("form.version_withdrawn", {"version": Kind.NUMBER, "hash": Kind.PUBLIC_HASH}),
    Action("household.already_counted_checked", {"counted": Kind.FLAG}),
    # Never the number, nor its hash: the reason says what was wrong.
    Action("household.already_counted_refused"),
    # A copy of this epoch ends with an entry that the ledger does not have any more.
    Action("ledger.behind_copy", {"ledger_no": Kind.NUMBER, "ledger_epoch": Kind.NUMBER}),
    # A phone showed a receipt of this epoch that no restore since has taken back, and the server
    # does not have the entry.
    Action("ledger.behind_phone", {"ledger_no": Kind.NUMBER, "ledger_epoch": Kind.NUMBER}),
    # The first entry that does not fit the one before it.
    Action("ledger.chain_break", {"ledger_no": Kind.NUMBER}),
    # After a restore. "put_back" counts the earlier instructions that the restore had removed.
    Action(
        "ledger.epoch_raised",
        {"ledger_epoch": Kind.NUMBER, "floor": Kind.NUMBER, "put_back": Kind.NUMBER},
    ),
    Action("household.already_counted_checked", {"counted": Kind.FLAG}),
    # Never the number, nor its hash: the reason says what was wrong.
    Action("household.already_counted_refused"),
    Action("member.created"),
    Action("member.language_changed", {"from": Kind.CODE, "to": Kind.CODE}),
    Action("ops.used", {"command": Kind.CODE}),
    Action("otp.failed", {"number": Kind.KEYED_HASH}),
    Action("otp.refused", {"number": Kind.KEYED_HASH}),
    Action("otp.sent"),
    Action(
        "places.list_loaded",
        {
            "list_id": Kind.LIST_ID,
            "version": Kind.NUMBER,
            "added": Kind.NUMBER,
            "changed": Kind.NUMBER,
            "retired": Kind.NUMBER,
            "aliases_added": Kind.NUMBER,
            "aliases_retired": Kind.NUMBER,
        },
    ),
    # The last one is false when the audit trail itself does not fit its checkpoints.
    Action(
        "reconciliation.difference",
        {
            "unmatched_receipts": Kind.NUMBER,
            "wrong_submissions": Kind.NUMBER,
            "files": Kind.NUMBER,
            "checkpoints_ok": Kind.FLAG,
        },
    ),
    Action(
        "places.list_loaded",
        {
            "list_id": Kind.LIST_ID,
            "version": Kind.NUMBER,
            "added": Kind.NUMBER,
            "changed": Kind.NUMBER,
            "retired": Kind.NUMBER,
            "aliases_added": Kind.NUMBER,
            "aliases_retired": Kind.NUMBER,
        },
    ),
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
    Action("session.ended"),
    Action("session.started"),
    Action("session.token_reuse"),
    Action("signin.held_id_refused", {"member": Kind.FLAG, "device": Kind.FLAG}),
    Action("signin.rows_recreated", {"member": Kind.FLAG, "device": Kind.FLAG}),
    Action("sync.already_held_alert"),
    Action("sync.hash_mismatch"),
    Action("sync.identity_mismatch"),
    Action("sync.unreadable"),
    # Of the tests' own route (S09): how many switches are on. 0 when all went off.
    Action("test.faults_set", {"switches": Kind.NUMBER}),
)

ACTIONS: Mapping[str, Action] = MappingProxyType({action.name: action for action in _ACTIONS})
