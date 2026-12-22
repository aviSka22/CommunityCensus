"""A synthetic phone that is signed in: what it sends, and as whom."""

import json
import uuid

from tools.synthetic.format1_records import Phone, Record, format1_records


class SignedInPhone:
    """Made from one line of what ``tools/load/seed-phones`` wrote.

    seed: another one for each phone, so that no two have a household in common.
    """

    def __init__(self, line: str, seed: int) -> None:
        kept = json.loads(line)
        self._phone = Phone(
            uuid.UUID(kept["member_id"]), uuid.UUID(kept["device_id"]), kept["device_code"]
        )
        self._seed = seed
        self._made = 0
        self.headers = {
            "Authorization": f"Bearer {kept['access_token']}",
            "X-Upload-Credential": kept["upload_credential"],
            "Content-Type": "application/json",
            "X-App-Version": "0.1.0",
            "X-App-Build": "1",
            "X-Platform": "android",
            "X-OS-Version": "14",
        }

    def next_records(self, count: int) -> list[Record]:
        """Households that it has not sent before."""
        records = list(format1_records(count, self._seed, self._phone, start=self._made))
        self._made += count
        return records


def body_of(records: list[Record]) -> str:
    """A batch, as ``POST /v1/sync/batch`` takes it."""
    return json.dumps({"items": [record.as_item() for record in records]})
