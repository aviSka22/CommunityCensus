"""Every error code the server can answer with.

The phone words an error from its own language files. The two sentences here are the
fallback it shows for a code that it does not know (PA-26).

Every Kannada sentence here awaits review by a native reader (OQ-16). A reviewed sentence
gets ``kn_reviewed=True`` in the commit that records the review.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from types import MappingProxyType


@dataclass(frozen=True, slots=True)
class ErrorEntry:
    """One code, its HTTP status and its fallback sentence in both languages."""

    code: str
    status: int
    kn: str
    en: str
    kn_reviewed: bool = False


_ENTRIES = (
    ErrorEntry(
        code="not_found",
        status=404,
        kn="ಇದು ಸಿಗಲಿಲ್ಲ.",
        en="This was not found.",
    ),
    ErrorEntry(
        code="method_not_allowed",
        status=405,
        kn="ಇದನ್ನು ಇಲ್ಲಿ ಮಾಡಲು ಸಾಧ್ಯವಿಲ್ಲ.",
        en="This cannot be done here.",
    ),
    ErrorEntry(
        code="too_large",
        status=413,
        kn="ಇದು ಕಳುಹಿಸಲು ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ.",
        en="This is too large to send.",
    ),
    ErrorEntry(
        code="invalid_request",
        status=422,
        kn="ಕಳುಹಿಸಿದ ಕೆಲವು ವಿವರಗಳು ಸರಿಯಾಗಿಲ್ಲ.",
        en="Some of the details sent are not correct.",
    ),
    ErrorEntry(
        code="internal_error",
        status=500,
        kn="ಸರ್ವರ್‌ನಲ್ಲಿ ತೊಂದರೆಯಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="Something went wrong on the server. Please try again.",
    ),
    ErrorEntry(
        code="not_ready",
        status=503,
        kn="ಸರ್ವರ್ ಈಗ ಸಿದ್ಧವಾಗಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="The server is not ready now. Please try again after some time.",
    ),
)

CATALOGUE: Mapping[str, ErrorEntry] = MappingProxyType({entry.code: entry for entry in _ENTRIES})
