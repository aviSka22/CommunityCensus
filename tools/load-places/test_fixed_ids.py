"""The IDs of the state, the districts and the taluks (S14, activity 1)."""

import subprocess
import uuid

from fixed_ids import ROOT, boundary_places, changed_ids, ids_in, new_ids

FILE = ROOT / "data/reference/places/area-ids.csv"


def test_each_place_of_the_boundary_files_has_one_id() -> None:
    ids = ids_in(FILE.read_text("utf-8"))
    assert list(ids) == boundary_places()
    assert len(set(ids.values())) == 272 == len(FILE.read_text("utf-8").splitlines()) - 1
    assert [level for level, _, _ in ids].count("district") == 31
    assert [level for level, _, _ in ids].count("taluk") == 240
    # Random ones. An ID that is made of a name would say what a place was called.
    assert {uuid.UUID(area_id).version for area_id in ids.values()} == {4}


def test_they_are_made_once() -> None:
    before = FILE.read_bytes()
    again = subprocess.run(
        [ROOT / "tools/load-places/make-ids"], check=False, capture_output=True, text=True
    )
    assert again.returncode == 2
    assert "they never change" in again.stderr
    assert FILE.read_bytes() == before


def test_every_id_that_is_no_longer_the_same_is_told() -> None:
    before = FILE.read_text("utf-8")
    assert not list(changed_ids(before, before))
    assert len(list(changed_ids(before, new_ids()))) == 272

    lines = before.splitlines(keepends=True)
    gone = lines.pop()
    lines[1] = lines[1].replace(ids_in(before)["state", "", ""], str(uuid.uuid4()))
    assert list(changed_ids(before, "".join(lines))) == [
        f"state had the ID {ids_in(before)['state', '', '']}",
        "taluk / Yadgir / Yadgir had the ID " + gone.split(",")[3],
    ]
    # A place that is new is no change of an ID.
    assert not list(changed_ids("".join(lines), "".join([*lines, gone])))
