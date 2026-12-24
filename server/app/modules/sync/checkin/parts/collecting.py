"""From which build of the app on a new household may begin (PA-34). Sending is never stopped."""

from pydantic import BaseModel, Field

from app.modules.sync.checkin.part import CheckIn, Part


class Collecting(BaseModel):
    min_collect_build: int | None = Field(
        default=None,
        description="The lowest build that may begin a new household; 0 for every build",
    )
    min_collect_now: bool | None = Field(
        default=None, description="It holds at once, without the days of grace (PA-51)"
    )


def _settle(check_in: CheckIn) -> Collecting:
    platform = check_in.report.platform
    return Collecting(
        min_collect_build=check_in.config.integer(f"app.{platform}.min_collect_build"),
        min_collect_now=check_in.config.boolean(f"app.{platform}.min_collect_now"),
    )


PART = Part(Collecting, _settle)
