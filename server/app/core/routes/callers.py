"""Who is calling. Each class of route asks its own resolver."""

import uuid
from collections.abc import Callable
from dataclasses import dataclass

from fastapi import Request

from app.core.actor import SYSTEM, Actor
from app.core.errors import ApiError
from app.core.keyed_hash import keyed_hash


@dataclass(frozen=True, slots=True)
class Caller:
    """What a resolver found out. Nobody is known on a public route."""

    member_id: uuid.UUID | None = None
    device_id: uuid.UUID | None = None

    def actor(self) -> Actor:
        """For a caller whom nobody knows the server itself is the actor."""
        if self.member_id is None:
            return SYSTEM
        return Actor("member", id=self.member_id, device_id=self.device_id)


type Resolver = Callable[[Request], Caller]
"""Gives the caller or raises an ``ApiError``. It runs in a worker thread."""

NOBODY = Caller()


def closed(_request: Request) -> Caller:
    """Refuses everyone. S05 puts the member resolver in its place, S08 the upload one."""
    raise ApiError("sign_in_required")


def caller_key(request: Request, caller: Caller) -> str:
    """Whose repeat keys these are: the member's, or on a public route the network address's."""
    if caller.member_id is not None:
        return f"member:{caller.member_id}"
    address = request.client.host if request.client else ""
    return f"address:{keyed_hash(request.app.state.settings.identifier_hash_key, address)}"
