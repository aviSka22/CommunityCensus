"""What a route says about itself, once, beside its function."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from app.core.audit import ACTIONS

type RouteClass = Literal["public", "member", "device-upload"]
type Repeat = Literal["key", "natural", "none"]


@dataclass(frozen=True, slots=True, kw_only=True)
class Declaration:
    """The rules of one route. A combination that breaks a rule cannot be made.

    write: the route changes state.
    repeat: what makes a repeated write harmless. ``key``: the Idempotency-Key header.
        ``natural``: the request repeats safely by itself, and ``repeat_reason`` says why.
        ``none``: a read.
    audit: the action written on success; without one ``no_audit_reason`` says why.
    reads_named_record: it returns a record that names a person.
    test_only: it exists in development and test, and never on live.
    """

    route_class: RouteClass
    write: bool
    repeat: Repeat
    repeat_reason: str | None = None
    audit: str | None = None
    no_audit_reason: str | None = None
    reads_named_record: bool = False
    test_only: bool = False

    def __post_init__(self) -> None:
        if self.write == (self.repeat == "none"):
            raise ValueError("a write route, and only a write route, has a repeat rule")
        if (self.repeat == "natural") != bool(self.repeat_reason):
            raise ValueError("a natural repeat rule, and no other, needs a written reason")
        if bool(self.audit) == bool(self.no_audit_reason):
            raise ValueError("name the audit action, or say why there is none")
        if self.audit is not None and self.audit not in ACTIONS:
            raise ValueError(f"{self.audit} is not an action of the audit trail")
        if self.reads_named_record and self.audit is None:
            raise ValueError("a route that reads a named record writes an audit entry")


_declarations: dict[Callable[..., object], Declaration] = {}


def declare[F: Callable[..., object]](
    route_class: RouteClass,
    *,
    write: bool,
    repeat: Repeat,
    repeat_reason: str | None = None,
    audit: str | None = None,
    no_audit_reason: str | None = None,
    reads_named_record: bool = False,
    test_only: bool = False,
) -> Callable[[F], F]:
    """Stands directly above the function, below the router's own decorator."""
    declaration = Declaration(
        route_class=route_class,
        write=write,
        repeat=repeat,
        repeat_reason=repeat_reason,
        audit=audit,
        no_audit_reason=no_audit_reason,
        reads_named_record=reads_named_record,
        test_only=test_only,
    )

    def remember(function: F) -> F:
        if function in _declarations:
            raise ValueError(f"{function.__name__} is declared twice")
        _declarations[function] = declaration
        return function

    return remember


def declaration_of(function: Callable[..., object]) -> Declaration | None:
    return _declarations.get(function)
