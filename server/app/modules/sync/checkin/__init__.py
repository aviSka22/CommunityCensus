"""The check-in: a phone reports, and hears what is new for its households (PA-33, ADR-0040).

``parts`` holds one file for each matter. A stage that adds one writes its file and its line there,
and nothing else of the check-in changes.
"""

from app.modules.sync.checkin.answer import CheckinAnswer, assemble
from app.modules.sync.checkin.part import CheckIn
from app.modules.sync.checkin.report import CheckinReport

__all__ = ["CheckIn", "CheckinAnswer", "CheckinReport", "assemble"]
