"""What is wrong with the place files, by themselves and beside what phones and servers have."""

from collections.abc import Iterable, Sequence

from fixed_ids import boundary_places, changed_ids, ids_in
from folders import Folder, lists_of

from app.core.place_files import (
    BASE,
    PlaceList,
    RefusedPlacesError,
    moved,
    read_places,
    unstamped,
)

# The one taluk whose Kannada name does not follow the sound of the English one.
_SHORAPUR = ("Shorapur", "ಸುರಪುರ")


def faults_of(now: Folder, *, earlier: Sequence[Folder], ids: Iterable[str]) -> list[str]:
    """Every fault once, and those of the files by themselves first.

    ``earlier``: what may be loaded or carried anywhere, as it was committed.
    ``ids``: the text of `area-ids.csv` in each commit that ever changed it.
    """
    lists = dict.fromkeys(
        [BASE, *(list_id for folder in (now, *earlier) for list_id in lists_of(folder))]
    )
    faults: list[str] = []
    places: dict[str, PlaceList] = {}
    for list_id in lists:
        try:
            places[list_id] = read_places(now.get, list_id)
        except RefusedPlacesError as error:
            faults += error.faults
    if BASE in places:
        faults += _of_fixed_places(places[BASE], now["area-ids.csv"], ids)
    if faults:
        # Beside earlier files they would only bring a long list of what follows from them: with
        # another ID for the state, every district lies in another place.
        return list(dict.fromkeys(faults))
    for before in earlier:
        for list_id in (BASE, *lists_of(before)):
            if list_id in places:
                faults += _beside(read_places(before.get, list_id), places[list_id])
    return list(dict.fromkeys(faults))


def _of_fixed_places(base: PlaceList, text: str, ids: Iterable[str]) -> Iterable[str]:
    if ids_in(text).keys() != set(boundary_places()):
        yield "area-ids.csv does not have the names of data/boundaries/karnataka_taluks_list.csv"
    if _SHORAPUR not in {(area.name_en, area.name_kn) for area in base.areas}:
        yield "Shorapur is not ಸುರಪುರ"
    for before in ids:
        yield from changed_ids(before, text)


def _beside(before: PlaceList, now: PlaceList) -> Iterable[str]:
    yield from moved(before, now)
    yield from unstamped(before, now)
    stay = {area.id for area in now.areas}
    for area in before.areas:
        if area.id not in stay:
            # The app carries these files, and an earlier record still shows its village.
            yield f"{area.level} {area.name_en} ({area.id}) is gone. A row stays, as retired"
