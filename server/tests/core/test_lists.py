"""The lists that every stage adds to: settings, audit actions and error codes."""

from collections.abc import Mapping, Sequence

import pytest

from app.core.audit import actions
from app.core.errors import catalogue
from app.core.settings import keys


@pytest.mark.parametrize(
    ("written", "read"),
    [
        (keys._KEYS, keys.KEYS),
        (actions._ACTIONS, actions.ACTIONS),
        (catalogue._ENTRIES, catalogue.CATALOGUE),
    ],
    ids=["settings", "audit actions", "error codes"],
)
def test_no_name_stands_twice(written: Sequence[object], read: Mapping[str, object]) -> None:
    """Of two entries with one name the last is kept, and the rules of the first are gone."""
    kept = {id(entry) for entry in read.values()}
    assert [entry for entry in written if id(entry) not in kept] == []
