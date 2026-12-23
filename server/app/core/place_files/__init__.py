"""The places as files (`data/reference/places/`): read, held to every rule, and compared.

Nothing here needs more than Python itself: the phone's list of places is built from these files
on machines that have no more.
"""

from app.core.place_files.changes import Changes, changes, gone, moved, unstamped
from app.core.place_files.read import (
    BASE,
    IN_THIS_REPOSITORY,
    SYNTHETIC,
    Files,
    RefusedPlacesError,
    in_folder,
    read_places,
)
from app.core.place_files.rows import LEVELS, Alias, Area, PlaceList

__all__ = [
    "BASE",
    "IN_THIS_REPOSITORY",
    "LEVELS",
    "SYNTHETIC",
    "Alias",
    "Area",
    "Changes",
    "Files",
    "PlaceList",
    "RefusedPlacesError",
    "changes",
    "gone",
    "in_folder",
    "moved",
    "read_places",
    "unstamped",
]
