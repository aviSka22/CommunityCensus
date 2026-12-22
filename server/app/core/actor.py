"""Who is acting now. The audit trail and the ledger take it from here."""

import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Literal

type ActorType = Literal["member", "system", "technical"]


@dataclass(frozen=True, slots=True)
class Actor:
    """A member by ID, the system itself, or a technical person by account name."""

    type: ActorType
    id: uuid.UUID | None = None
    label: str | None = None
    device_id: uuid.UUID | None = None

    def __post_init__(self) -> None:
        if (self.type == "member") != (self.id is not None):
            raise ValueError("a member, and only a member, has an ID")
        if (self.type == "technical") != (self.label is not None):
            raise ValueError("a technical person, and nobody else, has an account name")


SYSTEM = Actor("system")

_actor: ContextVar[Actor] = ContextVar("actor")


def current_actor() -> Actor:
    """Fails when nobody was named: a member's act must never pass for the system's."""
    return _actor.get()


@contextmanager
def acting_as(actor: Actor) -> Iterator[None]:
    """Name the actor for everything done inside the block."""
    before = _actor.set(actor)
    try:
        yield
    finally:
        _actor.reset(before)
