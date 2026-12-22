"""What a native speaker and the lawyer have read, and what live may collect on.

Both marks are files of the repository, and the image holds them too. ``tools/i18n mark-reviewed``
writes the one for the Kannada. The lawyer's is written by hand, once his view is on file.
"""

import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from app.modules.forms.labels import labels_of
from app.modules.forms.models import Consent
from app.modules.forms.validate import CheckedForm, hash_of

# At the same places beside server/ in the repository and in the image (ops/image/Dockerfile).
_ROOT = Path(__file__).resolve().parents[4]
FORMS = _ROOT / "data/reference/forms"
_READ_IN_KANNADA = _ROOT / "apps/mobile/src/i18n/review.json"
_READ_BY_THE_LAWYER = FORMS / "legal-review.json"

# The name of the form files in tools/i18n/sources.yaml.
_SOURCE = "form"


@dataclass(frozen=True, slots=True)
class Review:
    """Each mark is the hash of the very text that was read, so a changed text has none."""

    # By the name of the text: the hash of its Kannada.
    kannada: Mapping[str, str]
    # By the number of the notice: its hash.
    legal: Mapping[str, str]

    def has_read(self, key: str, kannada: str) -> bool:
        return self.kannada.get(f"{_SOURCE}:{key}") == hash_of(kannada)


def committed_review() -> Review:
    """As it was when this code was committed."""
    return Review(
        json.loads(_READ_IN_KANNADA.read_text("utf-8")),
        json.loads(_READ_BY_THE_LAWYER.read_text("utf-8")),
    )


def notice_hash(consent: Consent) -> str:
    """Of both texts, with a zero byte between them. The database checks it."""
    return hash_of(f"{consent.text.kn}\0{consent.text.en}")


def notice_marks(consent: Consent, review: Review) -> tuple[bool, bool]:
    """Whether a native speaker has read the notice, and whether the lawyer has."""
    number = consent.notice_version
    return (
        review.has_read(f"notice.{number}", consent.text.kn),
        review.legal.get(str(number)) == notice_hash(consent),
    )


def not_for_live(checked: CheckedForm, review: Review) -> dict[str, int]:
    """Why nobody may collect on this version on live, and how often. Empty when they may."""
    form = checked.form
    options = [option for question in form.questions for option in question.options or ()]
    counts = {
        "placeholder": sum(one.placeholder for one in [*options, *form.lists.sub_community]),
        "notice_not_reviewed": 2 - sum(notice_marks(form.consent, review)),
        "label_not_reviewed": sum(
            not review.has_read(label.key, label.kn)
            for label in labels_of(json.loads(checked.text))
            if not label.key.startswith("notice.")
        ),
    }
    return {reason: count for reason, count in counts.items() if count}
