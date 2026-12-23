"""The files of the places are read, or refused with everything that is wrong in them."""

import uuid
from pathlib import Path

import pytest

from app.core.place_files import (
    BASE,
    IN_THIS_REPOSITORY,
    Area,
    PlaceList,
    RefusedPlacesError,
    in_folder,
    read_places,
)

LIST_ID = "synthetic-9"
LOWER = f"lower/{LIST_ID}.csv"
IDS = [str(uuid.uuid5(uuid.NAMESPACE_URL, f"synthetic:{number}")) for number in range(8)]
ROWS = f"""\
level,district_name,taluk_name,hobli_name,name_en,name_kn,source_code,area_id,status,changed_in
village,Mysuru,Mysuru,Sample One,Sample K.R. village,ಮಾದರಿ ಕೆ.ಆರ್. ಗ್ರಾಮ,SYN-2,{IDS[1]},active,1
hobli,Mysuru,Mysuru,,Sample One,ಮಾದರಿ ಒಂದು,SYN-1,{IDS[0]},active,1
ward,Mysuru,Mysuru,Sample One,Sample ward 1,ಮಾದರಿ ವಾರ್ಡ್ 1,SYN-3,{IDS[2]},active,1
hobli,Mysuru,Mysuru,,Sample Two,ಮಾದರಿ ಎರಡು,SYN-4,{IDS[3]},retired,1
village,Mysuru,Mysuru,Sample Two,Sample (old),ಮಾದರಿ (ಹಳೆ),SYN-5,{IDS[4]},retired,1
hobli,Yadgir,Shorapur,,Sample One,ಮಾದರಿ ಒಂದು,SYN-6,{IDS[5]},active,1
"""
VILLAGE = ROWS.splitlines()[1]
WARD = ROWS.splitlines()[3]
OLD = ROWS.splitlines()[5]
# The first district of the first test builds, and Bagalkote.
MADE_UP = "9d181f70-b171-54cd-9703-d4e1ef98b160"
REAL = "2a3d27d2-66d9-4879-9514-cca8cbe2e9f8"


@pytest.fixture(scope="module")
def files() -> dict[str, str]:
    paths = [IN_THIS_REPOSITORY / "VERSION", *IN_THIS_REPOSITORY.glob("*.csv")]
    return {path.name: path.read_text("utf-8") for path in paths} | {LOWER: ROWS}


def by_name(places: PlaceList) -> dict[tuple[str, str], Area]:
    return {(area.level, area.name_en): area for area in places.areas}


def faults(files: dict[str, str], list_id: str = LIST_ID) -> tuple[str, ...]:
    with pytest.raises(RefusedPlacesError) as refused:
        read_places(files.get, list_id)
    return refused.value.faults


def test_each_place_knows_all_that_it_lies_in(files: dict[str, str]) -> None:
    places = read_places(files.get, LIST_ID)
    found = by_name(places)
    district, taluk = found["district", "Mysuru"], found["taluk", "Mysuru"]
    hobli = found["hobli", "Sample Two"]
    old = found["village", "Sample (old)"]
    assert (old.district_id, old.taluk_id, old.hobli_id) == (district.id, taluk.id, hobli.id)
    assert (old.id, old.parent_id, old.retired) == (uuid.UUID(IDS[4]), hobli.id, True)
    assert (old.source_code, taluk.source_code) == ("SYN-5", None)
    assert (hobli.district_id, hobli.taluk_id, hobli.hobli_id) == (district.id, taluk.id, None)
    assert (district.parent_id, district.district_id) == (found["state", "Karnataka"].id, None)
    # Each stands after the one that it lies in, so that the rows can be written in this order.
    seen: set[uuid.UUID | None] = {None}
    for area in places.areas:
        assert area.parent_id in seen, area
        seen.add(area.id)
    # 272, the 22 of the first test builds, and the six above.
    assert (len(places.areas), places.version, places.synthetic) == (300, 1, True)
    assert {area.list_id for area in places.areas if area.level == "taluk"} == {BASE, LIST_ID}

    base = read_places(files.get)
    assert (len(base.areas), len(base.aliases), base.synthetic) == (272, 219, False)
    assert not any(area.kn_reviewed for area in base.areas)


def test_a_name_that_a_native_reader_has_checked(files: dict[str, str]) -> None:
    text = files["district-names.csv"]
    ((line, name),) = [(it, it.split(",")[0]) for it in text.splitlines() if it[:7] == "Yadgir,"]
    checked = line.replace(",check,", ",reviewed,").replace(",high,", ",reviewed,")
    places = read_places({**files, "district-names.csv": text.replace(line, checked)}.get)
    assert [area.name_en for area in places.areas if area.kn_reviewed] == [name]


@pytest.mark.parametrize(
    ("file", "old", "new", "said"),
    [
        # A village or ward that names no hobli: a family there could not be saved (D2).
        (LOWER, WARD, WARD.replace(",Sample One,", ",,"), "it names no hobli of this taluk"),
        (LOWER, WARD, WARD.replace("Sample One", "Sample Six"), "it names no hobli of this taluk"),
        (LOWER, WARD, WARD.replace("Mysuru,Mysuru", "Yadgir,Yadgir"), "it names no hobli"),
        (LOWER, OLD, OLD.replace("retired", "active"), "its hobli is retired"),
        (LOWER, "Mysuru,,Sample Two", "Mysuru,Sample One,Sample Two", "and no hobli_name"),
        (LOWER, "Sample Two", "Sample One", "the taluk has two hoblis of this name"),
        (LOWER, "Yadgir,Shorapur", "Mysuru,Shorapur", "no such taluk in this district"),
        (LOWER, "ward,", "town,", "level is not hobli or village or ward"),
        (LOWER, "ward,", "taluk,", "level is not hobli or village or ward"),
        (LOWER, "SYN-4", "4", "SYN- is the source code of made-up rows, and only of them"),
        (LOWER, f"{IDS[2]},active", f"{IDS[2]},", "status is not active or retired"),
        # IDs.
        (LOWER, IDS[2], "", "area_id is no ID. A new row gets one from tools/load-places/stamp"),
        (LOWER, IDS[2], IDS[2].upper(), "area_id is no ID"),
        (LOWER, IDS[2], IDS[2].replace("-", ""), "area_id is no ID"),
        (LOWER, IDS[2], IDS[1], "this ID stands twice"),
        # The version of the last change.
        (LOWER, f"{IDS[2]},active,1", f"{IDS[2]},active,", "changed_in is no version up to"),
        (LOWER, f"{IDS[2]},active,1", f"{IDS[2]},active,0", "changed_in is no version up to"),
        (LOWER, f"{IDS[2]},active,1", f"{IDS[2]},active,2", "changed_in is no version up to"),
        ("VERSION", "1", "one", "VERSION holds no whole number"),
        # Names.
        (LOWER, "Sample ward 1", "", "name_en is empty"),
        (LOWER, "ಮಾದರಿ ವಾರ್ಡ್ 1", "", "name_kn is empty"),
        (LOWER, "ಮಾದರಿ ವಾರ್ಡ್ 1", "Sample", "name_kn holds no Kannada letter"),
        (LOWER, "Sample ward 1", "ಮಾದರಿ", "name_en holds no Latin letter"),
        (LOWER, "Sample ward 1", "Sample  ward", "name_en holds a stray space"),
        (LOWER, "Sample ward 1", "Sample ward ", "name_en holds a stray space"),
        (LOWER, "Sample ward 1", "Sāmple", "name_en holds more than the two scripts"),
        (LOWER, "Sample ward 1", "Sample\tward", "name_en holds more than the two scripts"),
        (LOWER, "ಮಾದರಿ ವಾರ್ಡ್ 1", "ಮಾದರಿ ग्राम", "name_kn holds more than the two scripts"),
        (LOWER, "ಮಾದರಿ ವಾರ್ಡ್ 1", "ಮಾದ\u200cರಿ", "name_kn holds more than the two scripts"),
        (LOWER, "ಮಾದರಿ ವಾರ್ಡ್ 1", "ಮಾದರ\u0cc6\u0cc2", "name_kn is not in the normal form (NFC)"),
        ("taluk-names.csv", "ಸುರಪುರ", "ಸುರಪುರ ", "taluk_name_kn holds a stray space"),
        # The districts and taluks.
        ("area-ids.csv", "taluk,Yadgir,Shorapur", "taluk,Yadgir,Surapura", "no such name"),
        ("area-ids.csv", "taluk,Yadgir,Shorapur", "taluk,Yadgir,Yadgir", "or it stands twice"),
        ("area-ids.csv", "state,,", "district,,", "holds {'district': 32, 'taluk': 240} and not"),
        ("district-names.csv", "Yadgir,", "Mysuru,", "this place stands twice"),
        ("district-names.csv", ",check,", ",sure,", "confidence is not high or check or reviewed"),
        ("taluk-names.csv", "Yadgir,Shorapur", "Yadgir,Surapura", "area-ids.csv has no taluk"),
        ("aliases.csv", "former_name", "name", "kind is not former_name or older_spelling or"),
        ("aliases.csv", "boundary_files", "the_internet", "source is not boundary_files or"),
        ("aliases.csv", "district,", "taluk,", "no such district or taluk"),
        ("aliases.csv", "Bagalkot,", "ಬಾಗಲಕೋಟ,", "the place has this alias already"),
        # The files themselves.
        (LOWER, "hobli_name", "hobli", "the columns are not level, district_name, taluk_name"),
        (LOWER, "Sample One,ಮಾದರಿ", 'Sample "One",ಮಾದರಿ, ಮಾದರಿ', "not 10 values"),
        (LOWER, "SYN-3", '"SYN-3', "unexpected end of data"),
        ("earlier-test-places.csv", "taluk,", "village,", "it does not lie in a place of the"),
        ("earlier-test-places.csv", f"{MADE_UP},Sample", f"{REAL},Sample", "lies in a real one"),
    ],
)
def test_a_file_that_breaks_a_rule_is_refused(
    files: dict[str, str], file: str, old: str, new: str, said: str
) -> None:
    assert old in files[file]
    found = faults({**files, file: files[file].replace(old, new, 1)})
    assert [fault for fault in found if fault.startswith(f"{file}") and said in fault] or (
        # Of a place that a file does not name, the other file is told.
        file == "taluk-names.csv" and [fault for fault in found if said in fault]
    ), found


def test_everything_that_is_wrong_is_told_at_once_with_its_line(files: dict[str, str]) -> None:
    wrong = {**files, LOWER: ROWS.replace("ward,", "town,").replace(IDS[1], "")}
    assert faults(wrong) == (
        f"{LOWER}:2: area_id is no ID. A new row gets one from tools/load-places/stamp",
        f"{LOWER}:4: level is not hobli or village or ward",
    )
    many = "".join(ROWS.splitlines(keepends=True)[:1]) + f"{VILLAGE}\n" * 30
    with pytest.raises(RefusedPlacesError) as refused:
        read_places({**files, LOWER: many}.get, LIST_ID)
    assert len(refused.value.faults) == 30
    assert str(refused.value).splitlines()[-1] == "and 10 more"


def test_an_official_list_holds_no_made_up_row_and_a_list_has_a_plain_name(
    files: dict[str, str],
) -> None:
    official = {**files, "lower/karnataka-9.csv": ROWS}
    assert len(faults(official, "karnataka-9")) == 6
    codes = ROWS.replace("SYN-", "")
    places = read_places({**files, "lower/karnataka-9.csv": codes}.get, "karnataka-9")
    # The places of the first test builds come with a made-up list only.
    assert (len(places.areas), places.synthetic) == (278, False)
    for other in ("\u0969", "3\x00", "3\u200b"):
        odd = codes.replace(",3,", f",{other},", 1)
        said = "source_code holds more than the two scripts, digits and punctuation"
        assert faults({**files, "lower/karnataka-9.csv": odd}, "karnataka-9") == (
            f"lower/karnataka-9.csv:4: {said}",
        )
    for name in ("synthetic", "Karnataka-1", "../base", "synthetic-1234", ""):
        assert faults(files, name) == (f"{name!r} is no name of a list, as synthetic-1 is",)
    assert faults(files, "karnataka-9") == ("lower/karnataka-9.csv is missing",)


def test_a_file_in_another_encoding_is_refused(tmp_path: Path, files: dict[str, str]) -> None:
    for name, text in files.items():
        (tmp_path / name).parent.mkdir(exist_ok=True)
        (tmp_path / name).write_text(text, "utf-8")
    assert len(read_places(in_folder(tmp_path), LIST_ID).areas) == 300
    (tmp_path / LOWER).write_text(ROWS, "utf-16")
    with pytest.raises(RefusedPlacesError, match=r"lower/synthetic-9\.csv is not in UTF-8"):
        read_places(in_folder(tmp_path), LIST_ID)
