"""The synthetic records are right by the format's own schema, and the same every time."""

import hashlib
import json
import re
import uuid
from pathlib import Path
from typing import Any

from tools.synthetic.format1 import record_bytes
from tools.synthetic.format1_records import Phone, format1_record, format1_records

REFERENCE = Path(__file__).resolve().parents[2] / "data/reference"
PHONE = Phone(uuid.UUID(int=1), uuid.UUID(int=2), "K7FM")


def test_a_record_is_the_same_every_time() -> None:
    first, again = (list(format1_records(50, 7, PHONE)) for _ in range(2))
    assert first == again
    assert len({one.record_id for one in first}) == len(first)
    assert list(format1_records(20, 7, PHONE, start=30)) == first[30:]


def test_its_hash_is_of_its_bytes_and_its_ids_are_in_them() -> None:
    for one in format1_records(20, 8, PHONE):
        assert hashlib.sha256(one.payload).hexdigest() == one.payload_hash
        content = json.loads(one.payload)
        assert record_bytes(content) == one.payload
        assert (content["record_id"], content["rev"]) == (str(one.record_id), one.rev)
        assert (content["member_id"], content["device_id"]) == (
            str(PHONE.member_id), str(PHONE.device_id)
        )  # fmt: skip


def test_every_core_question_is_asked_and_every_code_is_known() -> None:
    questions = json.loads((REFERENCE / "forms/core-codes-v1.json").read_text("utf-8"))["questions"]
    seen: dict[str, set[str]] = {"household": set(), "member": set()}
    for one in format1_records(200, 9, PHONE):
        content = json.loads(one.payload)
        for scope, answers in [
            ("household", content["answers"]),
            *(("member", person["answers"]) for person in content["persons"]),
        ]:
            known: dict[str, Any] = {one["code"]: one for one in questions if one["scope"] == scope}
            assert set(answers) <= set(known)
            seen[scope] |= set(answers)
            for code, answer in answers.items():
                assert answer is None or answer in known[code].get("options", [answer]), code
    asked = {one["code"] for one in questions if one["code"] != "sub_community_other"}
    assert seen["household"] | seen["member"] == asked


def test_it_can_be_changed_in_one_part() -> None:
    changed = format1_record(7, 0, PHONE, rev=2, at_home="no", location={"reason": "met_elsewhere"})
    content = json.loads(changed.payload)
    assert (changed.rev, content["rev"], content["at_home"]) == (2, 2, "no")
    assert changed.record_id == format1_record(7, 0, PHONE).record_id
    assert re.fullmatch(r"K7FM-[0-9]{4}", content["reference"])
