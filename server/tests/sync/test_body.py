"""The body of a batch: compressed or not, cut off, too large or malformed."""

import asyncio
import gzip
import json
import tracemalloc
import zlib
from typing import Any

import pytest
from starlette.types import Message

from app.core.errors import ApiError
from app.core.routes import body as body_module
from app.core.routes.body import _gunzip
from tests.conftest import ErrorBodyCheck
from tests.sync.conftest import STORED_IN, Json, Sender, SyncWorld

NOTHING = dict.fromkeys(STORED_IN, 0)
LIMIT = 6 * 1024 * 1024


def post(sender: Sender, body: bytes, **headers: str) -> Any:  # noqa: ANN401
    return sender.world.client.post(
        "/v1/sync/batch",
        content=body,
        headers={**sender.session, "Content-Type": "application/json", **headers},
    )


def batch(*items: Json) -> bytes:
    return json.dumps({"items": items}).encode()


def test_a_compressed_batch_is_the_same_batch(sync_world: SyncWorld) -> None:
    sender = sync_world.senders[0]
    records = sender.records(20)
    body = batch(*(record.as_item() for record in records))
    packed = gzip.compress(body)
    assert len(packed) < len(body)
    first = post(sender, packed, **{"Content-Encoding": "gzip"}).json()["items"]
    again = post(sender, body).json()["items"]
    assert [answer["answer"] for answer in first] == ["received"] * 20
    assert [answer["receipt"] for answer in first] == [answer["receipt"] for answer in again]
    assert sync_world.counts()["submission"] == 20


def test_a_body_that_is_too_large_is_refused_whole(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck
) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    body = batch(record.as_item())
    fits = body + b" " * (LIMIT - len(body))
    for sent, headers in (
        (fits + b" ", {}),
        (gzip.compress(fits + b" "), {"Content-Encoding": "gzip"}),
        # 200 MB in 200 KB.
        (gzip.compress(body + b" " * 200_000_000, 1), {"Content-Encoding": "gzip"}),
    ):
        answer = post(sender, sent, **headers)
        assert answer.status_code == 413
        assert standard_error(answer.json())["code"] == "too_large"
    assert sync_world.counts() == NOTHING
    assert post(sender, gzip.compress(fits), **{"Content-Encoding": "gzip"}).status_code == 200


def test_a_packed_body_is_never_opened_further_than_the_limit() -> None:
    """200 MB would come out of it. What is held is the pieces, the whole made of them, and what
    is still packed.
    """
    packed = gzip.compress(b" " * 200_000_000, 1)
    tracemalloc.start()
    try:
        with pytest.raises(ApiError):
            _gunzip(packed, LIMIT)
        _now, most = tracemalloc.get_traced_memory()
    finally:
        tracemalloc.stop()
    assert most < 2 * LIMIT + 2 * len(packed)


def test_a_damaged_or_unknown_packing_is_refused(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck
) -> None:
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    body = batch(record.as_item())
    packed = gzip.compress(body)
    in_gzip = {"Content-Encoding": "gzip"}
    for sent, headers, where in (
        (body, in_gzip, "body"),
        (packed[:-9], in_gzip, "body"),
        (packed[:-8] + bytes(8), in_gzip, "body"),
        (packed + b"more", in_gzip, "body"),
        (zlib.compress(body), in_gzip, "body"),
        (body, {"Content-Encoding": "br"}, "header.Content-Encoding"),
    ):
        answer = post(sender, sent, **headers)
        assert answer.status_code == 422
        error = standard_error(answer.json())
        assert (error["code"], error["fields"]) == (
            "invalid_request",
            [{"path": where, "reason": "malformed"}],
        )
    assert sync_world.counts() == NOTHING


def test_a_malformed_list_is_refused_and_nothing_of_it_is_handled(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck
) -> None:
    sender = sync_world.senders[0]
    good, *many = (record.as_item() for record in sender.records(21))
    for body, where, why in (
        (b"", "body", "missing"),
        (b"{not json", "body", "malformed"),
        (batch(), "body.items", "out_of_range"),
        (batch(good, *many), "body.items", "out_of_range"),
        (batch(good, {**many[0], "record_id": "K7F2-0042"}), "body.items.1.record_id", "malformed"),
        (batch(good, {**many[0], "rev": 0}), "body.items.1.rev", "out_of_range"),
        (batch(good, {**many[0], "rev": 2**31}), "body.items.1.rev", "out_of_range"),
        (batch(good, {**many[0], "payload_hash": "AB" * 32}), "body.items.1.payload_hash",
         "malformed"),
        (batch(good, {"record_id": good["record_id"]}), "body.items.1.rev", "missing"),
    ):  # fmt: skip
        answer = post(sender, body)
        assert answer.status_code == 422, answer.text
        error = standard_error(answer.json())
        assert error["code"] == "invalid_request"
        assert {"path": where, "reason": why} in error["fields"]
    assert sync_world.counts() == NOTHING


def test_a_list_without_an_end_is_refused_in_a_few_words(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck
) -> None:
    """Every bad item is named in the answer, so 171 bytes would bring back 9 MB."""
    sender = sync_world.senders[0]
    packed = gzip.compress(b'{"items":[' + b"{}," * 39_999 + b"{}]}")
    assert len(packed) < 200
    answer = post(sender, packed, **{"Content-Encoding": "gzip"})
    assert answer.status_code == 422
    assert standard_error(answer.json())["fields"] == [
        {"path": "body.items", "reason": "out_of_range"}
    ]


def test_a_raised_limit_lets_more_records_through(sync_world: SyncWorld) -> None:
    sync_world.set("sync_max_items", 21)
    sender = sync_world.senders[0]
    assert len(sender.answers(*sender.records(21))) == 21


def test_what_a_newer_app_adds_refuses_nothing(sync_world: SyncWorld) -> None:
    """Every app ever released sends its records until the census closes."""
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    body = {"items": [{**record.as_item(), "added": 1}], "also_added": "yes"}
    answer = post(
        sender,
        json.dumps(body).encode(),
        **{
            "X-App-Version": "Synthetika Udaharane",
            "X-App-Build": "0912345678x",
            "X-Platform": "neither",
            "Idempotency-Key": "x",
        },
    )
    assert answer.json()["items"][0]["answer"] == "received"
    (line,) = [line for line in sync_world.log.lines if line["event"] == "request"]
    assert set(line) & {"app_version", "app_build", "platform"} == set()


def test_a_connection_that_breaks_off_is_no_fault_of_the_server(sync_world: SyncWorld) -> None:
    """Half a body and then nothing: daily business on a village network."""
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    came: list[Message] = [
        {"type": "http.request", "body": batch(record.as_item())[:500], "more_body": True},
        {"type": "http.disconnect"},
    ]

    async def receive() -> Message:
        return came.pop(0)

    assert sender.send_in_parts(receive)[0]["status"] == 422
    assert [line for line in sync_world.log.lines if line["level"] == "ERROR"] == []
    assert sync_world.counts() == NOTHING


def test_a_body_without_an_end_is_not_read_to_the_end(sync_world: SyncWorld) -> None:
    """Whatever length was announced. Of 100 MB the first 7 are read."""
    parts = 0

    async def receive() -> Message:
        nonlocal parts
        parts += 1
        return {"type": "http.request", "body": b" " * 2**20, "more_body": parts < 100}

    assert sync_world.senders[0].send_in_parts(receive)[0]["status"] == 413
    assert parts == 7


def test_a_body_that_does_not_come_is_not_waited_for(
    sync_world: SyncWorld, standard_error: ErrorBodyCheck, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Its caller was looked at before it. Whoever sent the rest a day later would still be that
    caller, whatever had happened to the member and the phone in the meantime.
    """
    assert body_module._LONGEST_READ_SECONDS == 60
    monkeypatch.setattr(body_module, "_LONGEST_READ_SECONDS", 0.05)
    sender = sync_world.senders[0]
    (record,) = sender.records(1)
    came: list[Message] = [
        {"type": "http.request", "body": batch(record.as_item())[:500], "more_body": True}
    ]

    async def receive() -> Message:
        return came.pop() if came else await asyncio.get_running_loop().create_future()

    begins, answer = sender.send_in_parts(receive)
    assert begins["status"] == 503
    assert standard_error(json.loads(answer["body"]))["code"] == "try_later"
    assert [line for line in sync_world.log.lines if line["level"] == "ERROR"] == []
    assert sync_world.counts() == NOTHING
