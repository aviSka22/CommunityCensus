"""Every key of the ``config`` table, declared once.

A migration seeds the row; the default here is only what the server falls back on when a row
is missing or wrong, and the readiness check then fails. No key is ever renamed.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType
from typing import Literal

type ValueType = Literal["integer", "text", "boolean"]
type Value = int | str | bool


@dataclass(frozen=True, slots=True)
class Key:
    """One adjustable value. The bounds of a text are the bounds of its length."""

    name: str
    default: Value
    least: int = 0
    most: int = 0
    # The row of job_schedule whose interval this number is.
    schedule: str | None = None
    # The command that takes it back, where the server sets it itself and nobody may by hand.
    taken_back_by: str | None = None

    @property
    def value_type(self) -> ValueType:
        if isinstance(self.default, bool):
            return "boolean"
        return "integer" if isinstance(self.default, int) else "text"

    def accepts(self, value: object) -> bool:
        match value:
            case bool():
                return self.value_type == "boolean"
            case int():
                return self.value_type == "integer" and self.least <= value <= self.most
            case str():
                return self.value_type == "text" and self.least <= len(value) <= self.most
        return False


_DAY = 86_400

_KEYS = (
    Key("worker.poll_seconds", default=5, least=1, most=60),
    Key("worker.stale_lock_minutes", default=15, least=1, most=1440),
    Key("audit.checkpoint_seconds", default=300, least=1, most=_DAY, schedule="audit.checkpoint"),
    Key("repeat_key.min_length", default=8, least=8, most=64),
    Key("files.link_seconds", default=300, least=10, most=3600),
    Key("backup.scratch_factor", default=2, least=1, most=10),
    # Signing in: security.md section 10. A limit of 0 would let nobody in.
    Key("otp_resend_wait_seconds", default=30, least=1, most=900),
    Key("otp_resend_wait_later_seconds", default=60, least=1, most=900),
    Key("otp_sends_per_number_15min", default=3, least=1, most=100),
    Key("otp_sends_per_number_day", default=6, least=1, most=100),
    Key("otp_sends_per_phone_hour", default=10, least=1, most=1000),
    Key("otp_numbers_per_phone_day", default=5, least=1, most=1000),
    Key("otp_sends_per_address_hour", default=60, least=1, most=100_000),
    Key("otp_numbers_per_address_hour", default=30, least=1, most=100_000),
    Key("otp_answer_floor_ms", default=800, least=0, most=5000),
    Key("access_token_minutes_field", default=720, least=5, most=1440),
    Key("access_token_minutes_senior", default=60, least=5, most=1440),
    Key("refresh_pending_max", default=10, least=2, most=100),
    Key("refresh_idle_days", default=30, least=1, most=365),
    # Sending: sync-protocol.md section 4. Released apps rely on the two sizes, so they may be
    # raised and never lowered: a record above them would never arrive.
    Key("sync_max_items", default=20, least=20, most=100),
    Key("sync_max_item_bytes", default=262_144, least=262_144, most=1_048_576),
    Key("sync_lock_wait_ms", default=5000, least=100, most=20_000),
    Key("sync_busy_retry_seconds", default=30, least=1, most=3600),
    # The form: S10. Live refuses to start, and to publish, with a lead under 48 hours.
    Key("form_start_lead_hours", default=48, least=0, most=1440),
    Key("forms_page_size", default=5, least=1, most=10),
    # The places: S14. The list is named by its loader, and by nobody by hand.
    Key("places_list_id", default="base", least=1, most=40),
    Key("places_page_size", default=500, least=1, most=1000),
    # A family counted twice, and its location: S15. With a limit of 0 nobody is told of a number.
    Key("already_counted_daily_limit", default=40, least=0, most=1000),
    Key("location_try_seconds", default=60, least=1, most=600),
    # The check-in: S17. A phone names at most 500 due records unless it was told more, and keeps
    # each of them 7 days, so these two may be raised and never lowered.
    Key("app.android.min_collect_build", default=0, least=0, most=99_999_999),
    Key("app.ios.min_collect_build", default=0, least=0, most=99_999_999),
    Key("app.android.min_collect_now", default=False),
    Key("app.ios.min_collect_now", default=False),
    Key("checkin.status_page", default=200, least=1, most=1000),
    Key("checkin.trim_days", default=7, least=7, most=365),
    Key("checkin.trim_cap", default=500, least=500, most=2000),
    # Set when the ledger turns out to have lost entries, and read from the table itself. Taken
    # back by hand, it would let phones trim on a marker whose numbers stand for other records.
    Key("markers_paused", default=False, taken_back_by="ops/sync/raise-epoch"),
    # The places: S14. The list is named by its loader, and by nobody by hand.
    Key("places_list_id", default="base", least=1, most=40),
    Key("places_page_size", default=500, least=1, most=1000),
    # A family counted twice, and its location: S15. With a limit of 0 nobody can ask anything new.
    # A question of the last seven days is still answered again.
    Key("already_counted_daily_limit", default=40, least=0, most=1000),
    Key("location_try_seconds", default=60, least=1, most=600),
)

KEYS: Mapping[str, Key] = MappingProxyType({key.name: key for key in _KEYS})
