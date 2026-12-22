"""The phone: its code, its binding, its credential, and rows that a restore lost."""

import re
import uuid

import pytest

from app.core.db import transaction
from app.core.tokens import token_hash
from app.modules.signin.devices import Findings, Held, Phone, bind_device
from tests.signin.conftest import Server

MEMBER, OTHER = "0912345678", "0987654321"
EVERYTHING = "SELECT to_jsonb(m), (SELECT jsonb_agg(d ORDER BY d.id) FROM device d WHERE d.member_id = m.id) FROM member m WHERE m.mobile = :mobile"  # noqa: E501


def test_ten_thousand_codes_are_unique(server: Server) -> None:
    server.as_admin(
        "INSERT INTO member (id, mobile) SELECT gen_random_uuid(), lpad(n::text, 10, '0')"
        " FROM generate_series(1, 10000) n"
    )
    members = [member for (member,) in server.rows("SELECT id FROM member")]
    nothing = Held(None, None, None)
    with transaction(server.engine) as db:
        for member in members:
            phone = Phone(uuid.uuid4(), "ios", "18.1", "Synthetic Two", "1.4.2", False)
            made = bind_device(db, member, phone, nothing, Findings())
            assert made.upload_credential
    codes = [code for (code,) in server.rows("SELECT device_code FROM device")]
    assert len(set(codes)) == len(codes) == 10_000
    assert all(re.fullmatch("[2-9A-HJKMNP-TV-Z]{4}", code) for code in codes)


def test_signing_in_again_on_the_same_phone(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    first = dict(phone.sign_in(MEMBER))
    server.later(30)
    second = phone.sign_in(MEMBER, has_upload_credential=True, os_version="15", **phone.held)
    for same in ("member_id", "device_id", "device_code"):
        assert first[same] == second[same]
    assert second["upload_credential"] is None
    assert second["first_on_this_phone"] is False
    assert server.rows("SELECT os_version, upload_credential_hash FROM device") == [
        ("15", token_hash(first["upload_credential"]))
    ]
    assert server.audited()[4:] == [
        ("otp.sent", "ok", None),
        ("session.ended", "ok", "signed_in_again"),
        ("session.started", "ok", None),
    ]
    assert phone.me(first["access_token"]).json()["error"]["code"] == "session_expired"


def test_a_phone_that_lost_its_credential_gets_a_new_one(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    first = dict(phone.sign_in(MEMBER))
    server.later(30)
    second = phone.sign_in(MEMBER, has_upload_credential=False)
    assert second["upload_credential"] not in {None, first["upload_credential"]}
    assert second["device_code"] == first["device_code"]
    assert (
        server.audited("device.credential_issued") == [("device.credential_issued", "ok", None)] * 2
    )


def test_another_phone_replaces_the_first(server: Server) -> None:
    server.member(MEMBER)
    old, new = server.phone(), server.phone()
    old.sign_in(MEMBER)
    server.later(30)
    new.sign_in(MEMBER)
    assert new.kept["device_code"] != old.kept["device_code"]
    assert new.kept["first_on_this_phone"] is True
    assert dict(server.rows("SELECT id::text, binding_state FROM device")) == {
        old.kept["device_id"]: "replaced",
        new.kept["device_id"]: "bound",
    }
    # Its credential goes on working (S08), so its hash stays.
    assert server.rows("SELECT count(*) FROM device WHERE upload_credential_hash IS NOT NULL") == [
        (2,)
    ]
    assert server.audited()[4:] == [
        ("otp.sent", "ok", None),
        ("session.ended", "ok", "phone_replaced"),
        ("device.replaced", "ok", None),
        ("device.bound", "ok", None),
        ("device.credential_issued", "ok", None),
        ("session.started", "ok", None),
    ]
    for answer in (old.me(old.kept["access_token"]), old.refresh(old.kept["refresh_token"])):
        assert (answer.status_code, answer.json()["error"]["code"]) == (403, "phone_replaced")
    assert new.me(new.kept["access_token"]).status_code == 200
    # And back again: the same row, bound once more.
    server.later(60)
    back = old.sign_in(MEMBER, has_upload_credential=True)
    assert back["first_on_this_phone"] is False
    assert server.rows("SELECT count(*) FROM device") == [(2,)]


def test_two_members_on_one_phone(server: Server) -> None:
    phone = server.phone()
    kept = []
    for mobile in (MEMBER, OTHER):
        server.member(mobile)
        kept.append(dict(phone.sign_in(mobile)))
    assert kept[0]["device_code"] != kept[1]["device_code"]
    assert [phone.me(one["access_token"]).status_code for one in kept] == [200, 200]


def lose(server: Server, *tables: str) -> None:
    """As a restore from a copy that is older than these rows."""
    for table in ("session", "otp_code", "device", "member"):
        if table in ("session", "otp_code") or table in tables:
            server.as_admin(f"DELETE FROM {table}")


@pytest.mark.parametrize("case", ["device", "member and device", "signed in elsewhere first"])
def test_rows_lost_in_a_restore(server: Server, case: str) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.sign_in(MEMBER)
    held = phone.held
    if case == "device":
        lose(server, "device")
        now_known_as = held["member_id"]
    else:
        lose(server, "device", "member")
        now_known_as = str(server.member(MEMBER))
        assert now_known_as != held["member_id"]
    if case == "signed in elsewhere first":
        server.phone().sign_in(MEMBER)
        server.later(30)
    given = phone.sign_in(MEMBER, has_upload_credential=True, **held)
    assert phone.held == held
    assert given["first_on_this_phone"] is False
    assert given["upload_credential"]  # The old one went with the row.
    assert server.rows("SELECT member_id::text, install_id::text, device_code FROM device"
                       " WHERE id = CAST(:id AS uuid)", id=held["device_id"]) == [
        (now_known_as, phone.install_id, held["device_code"])
    ]  # fmt: skip
    former = [] if case == "device" else [held["member_id"]]
    assert server.rows("SELECT id::text, former_ids::text[] FROM member") == [
        (now_known_as, former)
    ]
    assert server.audited("signin.rows_recreated", "signin.held_id_refused") == [
        ("signin.rows_recreated", "ok", None)
    ]
    # The next time nothing is missing any more: no second entry, no second former ID.
    server.later(60)
    phone.sign_in(MEMBER, has_upload_credential=True, **held)
    assert phone.held == held
    assert server.rows("SELECT former_ids::text[] FROM member") == [(former,)]
    assert len(server.audited("signin.rows_recreated")) == 1


@pytest.mark.parametrize("theirs", ["own", "former"])
def test_the_ids_of_another_number_are_refused(server: Server, theirs: str) -> None:
    server.member(OTHER)
    other = server.phone()
    other.sign_in(OTHER)
    held = other.held
    if theirs == "former":
        lose(server, "device", "member")
        server.member(OTHER)
        other.sign_in(OTHER, **held)
    before = server.rows(EVERYTHING, mobile=OTHER)
    member_id = str(server.member(MEMBER))
    phone = server.phone()
    given = phone.sign_in(MEMBER, **held)
    assert given["member_id"] == member_id
    assert given["device_id"] != held["device_id"]
    assert given["device_code"] != held["device_code"]
    assert server.rows(EVERYTHING, mobile=OTHER) == before
    assert other.me(other.kept["access_token"]).status_code == 200
    assert server.rows("SELECT former_ids FROM member WHERE mobile = :m", m=MEMBER) == [([],)]
    assert server.audited("signin.held_id_refused") == [("signin.held_id_refused", "refused", None)]


def test_the_device_id_alone_of_another_number_is_refused(server: Server) -> None:
    server.member(OTHER)
    other = server.phone()
    other.sign_in(OTHER)
    before = server.rows(EVERYTHING, mobile=OTHER)
    server.member(MEMBER)
    given = server.phone().sign_in(MEMBER, device_id=other.kept["device_id"], device_code="2222")
    assert given["device_id"] != other.kept["device_id"]
    assert server.rows(EVERYTHING, mobile=OTHER) == before
    assert server.rows(
        "SELECT detail FROM audit_event WHERE action = 'signin.held_id_refused'"
    ) == [({"member": False, "device": True},)]


def test_a_device_code_that_is_taken_is_not_kept(server: Server) -> None:
    server.member(OTHER)
    taken = server.phone().sign_in(OTHER)["device_code"]
    server.member(MEMBER)
    held = {"device_id": str(uuid.uuid4()), "device_code": taken}
    given = server.phone().sign_in(MEMBER, **held)
    assert given["device_id"] == held["device_id"]
    assert given["device_code"] != taken


def test_a_device_code_of_the_wrong_form_is_not_kept(server: Server) -> None:
    server.member(MEMBER)
    held = {"device_id": str(uuid.uuid4()), "device_code": "O0 1"}
    given = server.phone().sign_in(MEMBER, **held)
    assert re.fullmatch("[2-9A-HJKMNP-TV-Z]{4}", given["device_code"])


def test_the_app_installed_again_gets_a_row_of_its_own(server: Server) -> None:
    """With the IDs of the earlier installation, which another one of the same member still has."""
    server.member(MEMBER)
    first = server.phone()
    first.sign_in(MEMBER)
    server.later(30)
    again = server.phone().sign_in(MEMBER, **first.held)
    assert again["device_id"] != first.kept["device_id"]
    assert server.audited("signin.held_id_refused", "signin.rows_recreated") == []


def test_nothing_is_changed_when_a_step_fails(server: Server) -> None:
    server.member(MEMBER)
    phone = server.phone()
    phone.ask(MEMBER)
    server.as_admin("ALTER TABLE session ADD CONSTRAINT never CHECK (false) NOT VALID")
    assert phone.verify(MEMBER).status_code == 500
    server.as_admin("ALTER TABLE session DROP CONSTRAINT never")
    assert server.rows("SELECT state FROM otp_code") == [("live",)]
    assert server.rows("SELECT * FROM device") == []
    assert phone.verify(MEMBER).status_code == 200
