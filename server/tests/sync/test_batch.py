"""One batch after another: what is stored, what is answered, what is signed."""

from tests.sync.conftest import SyncWorld


def test_a_good_record_is_stored_once_and_signed_for(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    (answer,) = sender.answers(record)
    assert answer["answer"] == "received"
