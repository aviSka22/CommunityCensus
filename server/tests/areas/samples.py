"""A few places that nobody lives in, and what a new version of their list changes."""

import uuid
from dataclasses import replace

from app.core.place_files import Alias, Area, PlaceList

LIST_ID = "synthetic-9"


def place(level: str, name: str, *lies_in: Area) -> Area:
    """``lies_in`` begins with the state and ends with its parent."""
    above = {area.level: area.id for area in lies_in}
    return Area(
        id=uuid.uuid5(uuid.NAMESPACE_URL, f"synthetic:{name}"),
        level=level,
        parent_id=lies_in[-1].id if lies_in else None,
        district_id=above.get("district"),
        taluk_id=above.get("taluk"),
        hobli_id=above.get("hobli"),
        name_kn=f"ಮಾದರಿ ({name})",
        name_en=f"Sample {name}",
        kn_reviewed=False,
        source_code=None,
        list_id=LIST_ID,
        synthetic=True,
        retired=False,
        changed_in=1,
    )


STATE = place("state", "state")
DISTRICT = place("district", "district", STATE)
OTHER_DISTRICT = place("district", "other district", STATE)
TALUK = place("taluk", "taluk", STATE, DISTRICT)
OTHER_TALUK = place("taluk", "other taluk", STATE, OTHER_DISTRICT)
HOBLI = place("hobli", "hobli", STATE, DISTRICT, TALUK)
OTHER_HOBLI = place("hobli", "other hobli", STATE, OTHER_DISTRICT, OTHER_TALUK)
VILLAGE = place("village", "village", STATE, DISTRICT, TALUK, HOBLI)
WARD = place("ward", "ward", STATE, DISTRICT, TALUK, HOBLI)
OTHER_VILLAGE = place("village", "other village", STATE, OTHER_DISTRICT, OTHER_TALUK, OTHER_HOBLI)
ALIAS = Alias(DISTRICT.id, "Sample of Old", "former_name", 1)

PLACES = PlaceList(
    LIST_ID,
    (
        STATE, DISTRICT, OTHER_DISTRICT, TALUK, OTHER_TALUK, HOBLI, OTHER_HOBLI, VILLAGE, WARD,
        OTHER_VILLAGE,
    ),
    (ALIAS,),
)  # fmt: skip


def with_changes(places: PlaceList, *changed: Area) -> PlaceList:
    """The next version: each of these is new, or in the place of the one with its ID."""
    version = places.version + 1
    new = {area.id: replace(area, changed_in=version) for area in changed}
    areas = [new.pop(area.id, area) for area in places.areas]
    return PlaceList(places.id, (*areas, *new.values()), places.aliases)
