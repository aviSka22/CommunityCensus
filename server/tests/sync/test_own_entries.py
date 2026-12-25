"""A member's own list from the server: every household once, and nobody else's (S18, A9)."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import event

from tests.conftest import ErrorBodyCheck
from tests.sync.conftest import Json, Sender, SyncWorld

ALLOWED = {"record_id", "reference", "village_id", "collected_on", "status"}
FIRST = "2027-03-08T11:30:00.000000Z_00000000-0000-4000-8000-000000000001"


def ask(world: SyncWorld, sender: Sender, **query: object) -> Json:
    given = {name: str(value) for name, value in query.items()}
    answer = world.client.get("/v1/me/entries", params=given, headers=sender.session)
    assert answer.status_code == 200, answer.text
    return dict(answer.json())


def store(sender: Sender, saved_at: list[str]) -> list[str]:
    """One household for each time. Gives their IDs."""
    records = [
        sender.record(number, saved_at=time) for number, time in enumerate(saved_at, sender.made)
    ]
    sender.made += len(records)
    for first in range(0, len(records), 20):
        sender.answers(*records[first : first + 20])
    return [str(record.record_id) for record in records]


def test_120_households_come_in_three_pages(sync_world: SyncWorld) -> None:
    """The newest first, each once, though ten of them were saved in one second (A9)."""
    ours, theirs = sync_world.senders[:2]
    start = datetime(2027, 3, 8, 6, 0, tzinfo=UTC)
    # The ten stand across the end of the first page: numbers 45 to 54 of the list.
    times = [
        f"{start - timedelta(hours=45 if 45 <= number < 55 else number):%Y-%m-%dT%H:%M:%SZ}"
        for number in range(120)
    ]
    ids = store(ours, times)
    foreign = store(theirs, times[:30])
    expected = sorted(zip(times, ids, strict=True), reverse=True)

    pages: list[Json] = []
    cursor: dict[str, str] = {}
    for _ in range(3):
        pages.append(ask(sync_world, ours, limit=50, **cursor))
        cursor = {"cursor": pages[-1]["next_cursor"]}
    assert [len(page["items"]) for page in pages] == [50, 50, 20]
    assert [page["total"] for page in pages] == [120] * 3
    assert pages[-1]["next_cursor"] is None
    items = [item for page in pages for item in page["items"]]
    assert [item["record_id"] for item in items] == [record_id for _, record_id in expected]
    assert all(set(item) == ALLOWED for item in items)
    # Two different sets, and each asks for its own whoever's cursor it has.
    assert ask(sync_world, ours)["items"] == pages[0]["items"]
    assert {item["record_id"] for item in ask(sync_world, theirs)["items"]} == set(foreign)
    elsewhere = ask(sync_world, theirs, limit=100, cursor=pages[0]["next_cursor"])
    assert {item["record_id"] for item in elsewhere["items"]} < set(foreign)


def test_what_arrives_between_two_pages_moves_no_other_household(sync_world: SyncWorld) -> None:
    """An old phone sends what it saved long ago, while the list is read on a new one."""
    phone = sync_world.senders[0]
    before = store(phone, [f"2027-03-0{day}T06:00:00Z" for day in range(1, 9)])
    first = ask(sync_world, phone, limit=3)
    # Newer than all of them, among those that were told, right beside the cursor, and behind it.
    times = ["2027-03-09T06:00:00Z", "2027-03-07T12:00:00Z", "2027-03-06T06:00:01Z"]
    _newest, _among, _beside, behind = store(phone, [*times, "2027-03-04T12:00:00Z"])
    rest = ask(sync_world, phone, limit=100, cursor=first["next_cursor"])
    told = [item["record_id"] for item in first["items"] + rest["items"]]
    # Of those that came meanwhile only the one that lies ahead is told. All others stand once.
    assert told == [*reversed(before[4:]), behind, *reversed(before[:4])]
    assert (first["total"], rest["total"], rest["next_cursor"]) == (8, 12, None)
    # Whoever asks anew is told of all of them.
    assert len(ask(sync_world, phone, limit=100)["items"]) == 12


def test_what_is_told_of_a_household(sync_world: SyncWorld) -> None:
    """The date is that of India, where the evening of one day is the next one."""
    phone = sync_world.senders[0]
    (counted, late) = store(phone, ["2027-03-08T18:29:59Z", "2027-03-08T18:30:00Z"])
    (held,) = phone.answers(phone.record(7), headers=phone.alone)
    (unread,) = phone.answers(phone.record(8, answers={"consent_count": None}))
    answer = ask(sync_world, phone)
    before = datetime.fromisoformat(answer["server_time"])
    assert abs(datetime.now(UTC) - before) < timedelta(minutes=1)
    items = {item["record_id"]: item for item in answer["items"]}
    assert (len(items), answer["total"], answer["next_cursor"]) == (4, 4, None)
    assert [items[one]["collected_on"] for one in (counted, late)] == ["2027-03-08", "2027-03-09"]
    assert [items[one]["status"] for one in (counted, held["record_id"])] == ["active", "held"]
    (reference, village) = sync_world.one(
        "SELECT reference, village_id::text FROM household WHERE id = CAST(:id AS uuid)",
        id=counted,
    )
    assert (items[counted]["reference"], items[counted]["village_id"]) == (reference, village)
    # The bytes of this one say nothing that can be read. It is there all the same.
    nothing = {"reference": None, "village_id": None, "collected_on": None}
    unread_id = unread["record_id"]
    assert items[unread_id] == nothing | {"record_id": unread_id, "status": "held"}


def test_a_clock_in_the_last_hours_of_the_calendar_breaks_no_page(sync_world: SyncWorld) -> None:
    """India is ahead of it, and has no day left. The household was stored like any other."""
    phone = sync_world.senders[0]
    (last, ordinary) = store(phone, ["9999-12-31T23:59:59Z", "2027-03-08T06:00:00Z"])
    first = ask(sync_world, phone, limit=1)
    second = ask(sync_world, phone, limit=1, cursor=first["next_cursor"])
    told = [(item["record_id"], item["collected_on"]) for item in first["items"] + second["items"]]
    assert told == [(last, "9999-12-31"), (ordinary, "2027-03-08")]


def test_a_household_that_cannot_be_read_stands_where_it_came_in(sync_world: SyncWorld) -> None:
    """Nobody knows when it was collected, and paging needs a place for it."""
    phone = sync_world.senders[0]
    unread = [
        answer["record_id"]
        for answer in phone.answers(
            *(phone.record(number, answers={"consent_count": None}) for number in (91, 92, 93))
        )
    ]
    (older, newer) = store(phone, ["2020-01-01T00:00:00Z", "2100-01-01T00:00:00Z"])
    seen: list[str] = []
    cursor: dict[str, str] = {}
    for _ in range(5):
        page = ask(sync_world, phone, limit=1, **cursor)
        seen += [item["record_id"] for item in page["items"]]
        cursor = {"cursor": page["next_cursor"]}
    assert (seen[0], set(seen[1:4]), seen[4]) == (newer, set(unread), older)
    assert page["next_cursor"] is None


def test_a_member_without_a_household_gets_an_empty_list(sync_world: SyncWorld) -> None:
    answer = ask(sync_world, sync_world.senders[0])
    assert (answer["items"], answer["total"], answer["next_cursor"]) == ([], 0, None)


@pytest.mark.parametrize(
    ("query", "code"),
    [
        ({"cursor": ""}, "bad_cursor"),
        ({"cursor": "2"}, "bad_cursor"),
        ({"cursor": FIRST[:-1]}, "bad_cursor"),
        ({"cursor": FIRST.replace("Z_", "_")}, "bad_cursor"),
        ({"cursor": FIRST.replace(".000000Z", "+05:30")}, "bad_cursor"),
        ({"cursor": FIRST.replace("2027-03-08", "2027-02-30")}, "bad_cursor"),
        ({"cursor": FIRST.replace("2027-03-08T11:30:00.000000Z", "9999-12-31T23:59:59-01:00")},
         "bad_cursor"),
        ({"cursor": f"{FIRST}' OR true --"}, "bad_cursor"),
        ({"limit": "0"}, "bad_limit"),
        ({"limit": "101"}, "bad_limit"),
        ({"limit": "many"}, "bad_limit"),
        ({"limit": ""}, "bad_limit"),
    ],
)  # fmt: skip
def test_a_place_in_the_list_that_was_never_given(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck, query: dict[str, str], code: str
) -> None:
    refused = sync_world.client.get(
        "/v1/me/entries", params=query, headers=sync_world.senders[0].session
    )
    assert (refused.status_code, standard_error(refused.json())["code"]) == (422, code)


def test_only_a_member_who_is_signed_in_reads_it(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck
) -> None:
    """The upload credential opens nothing, nor does the session of who was switched off."""
    phone = sync_world.senders[0]
    store(phone, ["2027-03-08T06:00:00Z"])

    def refusal(headers: dict[str, str]) -> tuple[int, str]:
        answer = sync_world.client.get("/v1/me/entries", headers=headers)
        return answer.status_code, standard_error(answer.json())["code"]

    assert refusal({}) == (401, "sign_in_required")
    assert refusal(phone.alone) == (401, "sign_in_required")
    sync_world.as_admin(
        "UPDATE member SET state = 'switched_off' WHERE id = %s", phone.phone.member_id
    )
    assert refusal({**phone.session, **phone.alone}) == (403, "member_switched_off")


def test_reading_it_writes_nothing(sync_world: SyncWorld) -> None:
    phone = sync_world.senders[0]
    store(phone, ["2027-03-08T06:00:00Z"])
    written = "SELECT (SELECT count(*) FROM audit_event), (SELECT count(*) FROM idempotency_key)"
    before = sync_world.one(written)
    for _ in range(3):
        ask(sync_world, phone)
    assert sync_world.one(written) == before


def test_a_page_costs_three_statements(sync_world: SyncWorld) -> None:
    """The session, the page and the count, and none for each household."""
    phone = sync_world.senders[0]
    store(phone, ["2027-03-08T06:00:00Z"] * 20)
    statements: list[str] = []
    event.listen(
        sync_world.app.state.engine,
        "before_cursor_execute",
        lambda _connection, _cursor, statement, *_rest: statements.append(statement),
    )
    ask(sync_world, phone, limit=20)
    assert len(statements) == 3
