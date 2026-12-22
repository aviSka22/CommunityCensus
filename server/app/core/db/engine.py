"""The engine and the transaction helper."""

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import URL, Engine, create_engine, make_url
from sqlalchemy.orm import Session

_CONNECT_SECONDS = 5
# A process that hangs inside a transaction may hold the ledger head. The database lets go of it.
_LONGEST_IDLE = "-c idle_in_transaction_session_timeout=60s"


def driver_address(address: str) -> URL:
    """The address as SQLAlchemy wants it, with psycopg 3 named as the driver."""
    return make_url(address).set(drivername="postgresql+psycopg")


def make_engine(address: str, *, pool_size: int) -> Engine:
    """Opens no connection yet. At most ``pool_size`` are ever open."""
    return create_engine(
        driver_address(address),
        pool_size=pool_size,
        max_overflow=0,
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={"connect_timeout": _CONNECT_SECONDS, "options": _LONGEST_IDLE},
    )


@contextmanager
def transaction(engine: Engine) -> Iterator[Session]:
    """One transaction: committed at the end of the block, rolled back when it raises."""
    with Session(engine, expire_on_commit=False) as session, session.begin():
        yield session
