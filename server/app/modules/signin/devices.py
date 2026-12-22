"""Which phone this is: its row, its code, its binding and its upload credential.

A phone also says which IDs it holds. After a restore the server may not know them any more; then
the missing rows are made with those very IDs, so that the records on the phone still match
(PA-51).
"""

import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.tokens import UPLOAD, new_token, token_hash
from app.modules.signin.device_code import ALPHABET, LENGTH, new_device_code

_DEVICE_CODE = re.compile(f"[{ALPHABET}]{{{LENGTH}}}")

_OWNER_OF_MEMBER_ID = text("""
    SELECT id FROM member WHERE id = :held OR former_ids @> ARRAY[CAST(:held AS uuid)] LIMIT 1
""")
_REMEMBER = text("""
    UPDATE member SET former_ids = former_ids || CAST(:held AS uuid), updated_at = now()
    WHERE id = :member_id
""")
_KNOWN = text("""
    SELECT id, device_code, binding_state, created_at, upload_credential_hash FROM device
    WHERE member_id = :member_id AND install_id = :install_id
""")
_OWNER_OF_DEVICE_ID = text("SELECT member_id FROM device WHERE id = :held")
_REPLACE_OTHERS = text("""
    UPDATE device SET binding_state = 'replaced'
    WHERE member_id = :member_id AND binding_state = 'bound' AND install_id <> :install_id
    RETURNING id
""")
_ADD = text("""
    INSERT INTO device (id, member_id, install_id, device_code)
    VALUES (:id, :member_id, :install_id, :device_code)
    ON CONFLICT (device_code) DO NOTHING RETURNING created_at
""")
_DESCRIBE = text("""
    UPDATE device
    SET binding_state = 'bound', platform = :platform, os_version = :os_version, model = :model,
        app_version = :app_version
    WHERE id = :id
""")
_SET_CREDENTIAL = text("""
    UPDATE device SET upload_credential_hash = :hash, credential_issued_at = now() WHERE id = :id
""")


@dataclass(frozen=True, slots=True)
class Held:
    """What the phone holds for this number from an earlier sign-in, if anything."""

    member_id: uuid.UUID | None
    device_id: uuid.UUID | None
    device_code: str | None


@dataclass(frozen=True, slots=True)
class Phone:
    """What the phone says of itself."""

    install_id: uuid.UUID
    platform: str
    os_version: str
    model: str
    app_version: str | None
    has_upload_credential: bool


@dataclass(slots=True)
class Findings:
    """What was done, for the audit trail. It is written when every row has been changed."""

    replaced: list[uuid.UUID] = field(default_factory=list)
    bound: bool = False
    member_recreated: bool = False
    member_refused: bool = False
    device_recreated: bool = False
    device_refused: bool = False


@dataclass(frozen=True, slots=True)
class Device:
    id: uuid.UUID
    code: str
    created_at: datetime
    # The phone knew this very ID before it signed in.
    was_held: bool
    upload_credential: str | None


def recognise_member(db: Session, member_id: uuid.UUID, held: Held, found: Findings) -> uuid.UUID:
    """The ID that the phone goes on with: its own, if that is or was this member's."""
    if held.member_id is None or held.member_id == member_id:
        return member_id
    owner = db.execute(_OWNER_OF_MEMBER_ID, {"held": held.member_id}).scalar()
    if owner is None:
        db.execute(_REMEMBER, {"held": held.member_id, "member_id": member_id})
        found.member_recreated = True
    elif owner != member_id:
        found.member_refused = True
        return member_id
    return held.member_id


def bind_device(
    db: Session, member_id: uuid.UUID, phone: Phone, held: Held, found: Findings
) -> Device:
    """Make this phone the member's one bound phone. An earlier one is replaced."""
    whose = {"member_id": member_id, "install_id": phone.install_id}
    found.replaced += db.execute(_REPLACE_OTHERS, whose).scalars()
    known = db.execute(_KNOWN, whose).one_or_none()
    free_id = _free_id(db, member_id, held, known.id if known else None, found)
    if known is None:
        device_id = free_id or uuid.uuid4()
        found.device_recreated = free_id is not None
        code, created_at = _add(db, whose, device_id, held.device_code if free_id else None)
        has_credential = False
    else:
        device_id, code, created_at = known.id, known.device_code, known.created_at
        has_credential = phone.has_upload_credential and known.upload_credential_hash is not None
    found.bound = known is None or known.binding_state != "bound"
    db.execute(
        _DESCRIBE,
        {
            "id": device_id,
            "platform": phone.platform,
            "os_version": phone.os_version,
            "model": phone.model,
            "app_version": phone.app_version,
        },
    )
    credential = None
    if not has_credential:
        credential = new_token(UPLOAD)
        db.execute(_SET_CREDENTIAL, {"id": device_id, "hash": token_hash(credential)})
    return Device(device_id, code, created_at, held.device_id == device_id, credential)


def _free_id(
    db: Session, member_id: uuid.UUID, held: Held, known: uuid.UUID | None, found: Findings
) -> uuid.UUID | None:
    """The device ID that the phone holds, when the server knows nobody by it.

    A phone whose member ID was another's is not believed about its device either.
    """
    if held.device_id is None or held.device_id == known or found.member_refused:
        return None
    owner = db.execute(_OWNER_OF_DEVICE_ID, {"held": held.device_id}).scalar()
    if owner is None:
        return held.device_id
    # One of the member's own, under another installation: the app was installed again.
    found.device_refused = owner != member_id
    return None


def _add(
    db: Session, whose: dict[str, uuid.UUID], device_id: uuid.UUID, held_code: str | None
) -> tuple[str, datetime]:
    """With the code that the phone holds if it is free, else with a new one."""
    code = held_code if held_code and _DEVICE_CODE.fullmatch(held_code) else new_device_code()
    while True:
        created_at = db.execute(_ADD, {**whose, "id": device_id, "device_code": code}).scalar()
        if created_at is not None:
            return code, created_at
        code = new_device_code()
