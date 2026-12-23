"""The parts of a check-in, one file and one line for each.

They are settled in this order. What writes comes first, so that the rest tells how things stand
after it.
"""

from app.modules.sync.checkin.part import Part
from app.modules.sync.checkin.parts import (
    clock,
    collecting,
    events,
    held,
    limits,
    reference,
    releases,
    reported,
    resend,
    secured,
    statuses,
)

PARTS: tuple[Part, ...] = (
    reported.PART,
    events.PART,
    releases.PART,
    clock.PART,
    secured.PART,
    resend.PART,
    held.PART,
    statuses.PART,
    collecting.PART,
    reference.PART,
    limits.PART,
)
