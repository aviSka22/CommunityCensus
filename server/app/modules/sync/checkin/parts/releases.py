"""After a sign-in: the households that came without one and may count now (PA-34)."""

from pydantic import BaseModel

from app.modules.sync.checkin.part import CheckIn, Part
from app.modules.sync.release import Listed, release_after_expiry


class Releases(BaseModel):
    """S26 adds which households were released."""


def _settle(check_in: CheckIn) -> Releases:
    listed = [Listed(one.record_id, one.payload_hash) for one in check_in.report.held_listed]
    if listed:
        uploader = check_in.uploader
        release_after_expiry(check_in.db, uploader.member_id, uploader.device_id, listed)
    return Releases()


# With a session only: the upload credential releases nothing.
PART = Part(Releases, _settle)
