"""Synthetic members with a phone, put straight into the database.

A test that signs in goes through the routes instead. This is for tests that need only that a
member exists.
"""

import uuid

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.modules.signin.device_code import ALPHABET, LENGTH

_KNOWN = text("SELECT EXISTS (SELECT FROM member WHERE id = :id)")
_MEMBER = text("""
    INSERT INTO member (id, mobile) VALUES (:id, :mobile)
""")
_PHONE = text("""
    INSERT INTO device (id, member_id, install_id, device_code)
    VALUES (:id, :member_id, :install_id, :device_code)
""")


def mobile_of(member_id: uuid.UUID) -> str:
    """Ten digits beginning with 0, a form that no Indian mobile number has."""
    return f"0{member_id.int % 10**9:09}"


def add_member(
    db: Session,
    member_id: uuid.UUID,
    *,
    phone: uuid.UUID | None = None,
    mobile: str | None = None,
    install_id: uuid.UUID | None = None,
) -> None:
    """The member, and their phone if one is given. For a member who exists it does nothing."""
    if db.execute(_KNOWN, {"id": member_id}).scalar_one():
        return
    db.execute(_MEMBER, {"id": member_id, "mobile": mobile or mobile_of(member_id)})
    if phone is not None:
        code = "".join(
            ALPHABET[phone.int // len(ALPHABET) ** place % len(ALPHABET)] for place in range(LENGTH)
        )
        db.execute(
            _PHONE,
            {
                "id": phone,
                "member_id": member_id,
                "install_id": install_id or phone,
                "device_code": code,
            },
        )
