"""The places: the state, its districts and taluks, and the hoblis, villages and wards below them.

One list with one version. Its loader writes the two tables; everything else asks ``service``.
"""

from app.core.areas.models import Alias, Area, ListVersion
from app.core.areas.service import ancestors, children, get, is_within, list_version, names

__all__ = [
    "Alias",
    "Area",
    "ListVersion",
    "ancestors",
    "children",
    "get",
    "is_within",
    "list_version",
    "names",
]
