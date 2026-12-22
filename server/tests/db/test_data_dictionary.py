"""docs/data-dictionary.md says what the migrations make."""

import pytest
from tools.datadict.compare import DOCUMENT, Table, built, described, differences

from tests.databases import CensusDatabase


@pytest.fixture(scope="module")
def schema(migrated_database: CensusDatabase) -> dict[str, Table]:
    # A copy of a database can be made only while nobody is connected to it. This is over at once.
    return built(migrated_database.release)


def test_the_document_matches_the_schema(schema: dict[str, Table]) -> None:
    assert differences(described(DOCUMENT.read_text("utf-8")), schema) == []


@pytest.mark.parametrize(
    ("before", "after", "said"),
    [
        ("| `rev` | integer | no | Revision, 1 or more |\n", "", "submission.rev is not described"),
        ("| `rev` | integer |", "| `rev` | text |", "submission.rev is integer, empty: no"),
        ("| `rev` | integer | no |", "| `rev` | integer | yes |", "submission.rev is integer"),
        ("| `rev` |", "| `revision` |", "submission.revision is described and does not exist"),
        ("### `person`", "#### person", "person is not described"),
        ("### `person`", "### `people`", "people is described and does not exist"),
        ("Rights: SELECT, INSERT\n", "Rights: SELECT, INSERT, DELETE\n", "submission: the rights"),
    ],
)
def test_a_wrong_document_is_found(
    schema: dict[str, Table], before: str, after: str, said: str
) -> None:
    document = DOCUMENT.read_text("utf-8")
    assert before in document
    found = differences(described(document.replace(before, after, 1)), schema)
    assert any(line.startswith(said) for line in found), found
