"""How many codes a number, a phone and a network address may ask for (security.md section 10).

Everything is counted from the rows of ``otp_code``. What an address asked for no longer counts
once its number signed in, so that a training hall behind one address is not locked out (PA-51).
"""

import math
import uuid
from dataclasses import dataclass

from sqlalchemy import TextClause, bindparam, column, extract, func, select, table, text
from sqlalchemy.orm import Session

from app.core.settings import ConfigTable

_QUARTER, _HOUR, _DAY = 15 * 60, 60 * 60, 24 * 60 * 60

_CODE = table("otp_code", column("mobile_key"), column("created_at")).alias("o")
_OF_PHONE = text("o.install_id = :install_id")
_OF_NUMBER = text("o.mobile_key = :mobile_key")
_OF_ADDRESS = text("""
    o.address_key = :address_key AND NOT EXISTS (
        SELECT FROM otp_code u
        WHERE u.mobile_key = o.mobile_key AND u.state = 'used'
          AND u.created_at > now() - make_interval(secs => :seconds))
""")
_IN_WINDOW = text("o.created_at > now() - make_interval(secs => :seconds)")
_WINDOW = func.make_interval(text("secs => :seconds"))


@dataclass(frozen=True, slots=True)
class Asker:
    """Who asks for a code, by the three things that are counted."""

    mobile_key: str
    install_id: uuid.UUID
    address_key: str


@dataclass(frozen=True, slots=True)
class Limit:
    """At most ``setting`` codes, or different numbers, in the last ``seconds``."""

    setting: str
    answer: str
    rows: TextClause
    seconds: int
    numbers: bool = False


# In this order. These are looked at before it is known whether the number may sign in, so that at
# a limit a member's number and a stranger's get the same answer.
BEFORE_ELIGIBILITY = (
    Limit("otp_sends_per_phone_hour", "otp_phone_limit", _OF_PHONE, _HOUR),
    Limit("otp_numbers_per_phone_day", "otp_phone_limit", _OF_PHONE, _DAY, numbers=True),
    Limit("otp_sends_per_address_hour", "otp_address_limit", _OF_ADDRESS, _HOUR),
    Limit("otp_numbers_per_address_hour", "otp_address_limit", _OF_ADDRESS, _HOUR, numbers=True),
)
OF_THE_NUMBER = (
    Limit("otp_sends_per_number_day", "otp_number_limit", _OF_NUMBER, _DAY),
    Limit("otp_sends_per_number_15min", "otp_number_limit", _OF_NUMBER, _QUARTER),
)


@dataclass(frozen=True, slots=True)
class Reached:
    """A limit is reached: which answer that is, and when asking again can help."""

    answer: str
    retry_after_seconds: int


def first_reached(
    db: Session, config: ConfigTable, asker: Asker, limits: tuple[Limit, ...]
) -> Reached | None:
    for limit in limits:
        wait = _wait(db, limit, config.integer(limit.setting), asker)
        if wait is not None:
            return Reached(limit.answer, wait)
    return None


def _wait(db: Session, limit: Limit, most: int, asker: Asker) -> int | None:
    """Seconds until the oldest of the ``most`` newest is out of the window, or None below it.

    A number that was asked for before is not one more different number.
    """
    asked_at = func.max(_CODE.c.created_at) if limit.numbers else _CODE.c.created_at
    of_the_oldest = (
        select(extract("epoch", asked_at + _WINDOW - func.now()))
        .select_from(_CODE)
        .where(limit.rows, _IN_WINDOW)
        .order_by(asked_at.desc())
        .offset(bindparam("skipped"))
        .limit(1)
    )
    if limit.numbers:
        another = text("o.mobile_key <> :mobile_key")
        of_the_oldest = of_the_oldest.where(another).group_by(_CODE.c.mobile_key)
    seconds = db.execute(
        of_the_oldest,
        {
            "mobile_key": asker.mobile_key,
            "install_id": asker.install_id,
            "address_key": asker.address_key,
            "seconds": limit.seconds,
            "skipped": most - 1,
        },
    ).scalar()
    return None if seconds is None else max(1, math.ceil(seconds))


def wait_after(config: ConfigTable, sends: int) -> int:
    """How long after this many codes in 15 minutes the next one may be asked for."""
    first = sends <= 1
    return config.integer("otp_resend_wait_seconds" if first else "otp_resend_wait_later_seconds")


def sends_and_age(db: Session, mobile_key: str) -> tuple[int, float]:
    """The codes sent to a number in the last 15 minutes, and the newest one's age in seconds."""
    row = db.execute(
        text("""
            SELECT count(*) AS sends,
                   coalesce(extract(epoch FROM now() - max(created_at)), 0) AS age
            FROM otp_code
            WHERE mobile_key = :mobile_key
              AND created_at > now() - make_interval(secs => :seconds)
        """),
        {"mobile_key": mobile_key, "seconds": _QUARTER},
    ).one()
    return int(row.sends), float(row.age)
