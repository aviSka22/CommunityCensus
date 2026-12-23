"""Every error code the server can answer with.

The phone words an error from its own language files. The two sentences here are the
fallback it shows for a code that it does not know (PA-26).

Every Kannada sentence here awaits review by a native reader (OQ-16). `tools/i18n` holds
which of them were checked, as it does for all Kannada.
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


_ENTRIES = (
    ErrorEntry(
        code="repeat_key_required",
        status=400,
        kn="ಈ ವಿನಂತಿ ಪೂರ್ಣವಾಗಿಲ್ಲ. ದಯವಿಟ್ಟು ಆಪ್ ಅನ್ನು ನವೀಕರಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="This request is not complete. Please update the app and try again.",
    ),
    ErrorEntry(
        code="bad_marker",
        status=400,
        kn="ಇದನ್ನು ನವೀಕರಿಸಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="This could not be updated. Please try again.",
    ),
    ErrorEntry(
        code="bad_number",
        status=400,
        kn="ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯಲ್ಲಿ ಹತ್ತು ಅಂಕಿಗಳು ಇರಬೇಕು.",
        en="A mobile number has ten digits.",
    ),
    ErrorEntry(
        code="sign_in_required",
        status=401,
        kn="ದಯವಿಟ್ಟು ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        en="Please sign in.",
    ),
    ErrorEntry(
        code="session_expired",
        status=401,
        kn="ಮಾಹಿತಿ ಕಳುಹಿಸಲು ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        en="Sign in again to send.",
    ),
    ErrorEntry(
        code="not_invited",
        status=403,
        kn="ಈ ಸಂಖ್ಯೆಗೆ ಆಹ್ವಾನ ಇಲ್ಲ. ಆಹ್ವಾನಕ್ಕಾಗಿ ನಿಮ್ಮ ನಾಯಕರನ್ನು ಕೇಳಿ. ಸಂಚಾಲಕರು ನಿಮ್ಮನ್ನು "
        "ಸೇರಿಸಿದ್ದರೆ, ನಾಯಕರ ಅನುಮೋದನೆಗಾಗಿ ಕಾಯಿರಿ.",
        en="This number is not invited. Ask your leader for an invitation, or wait for a "
        "leader's approval if a sanchalaka added you.",
    ),
    ErrorEntry(
        code="member_switched_off",
        status=403,
        kn="ನಿಮ್ಮ ಪ್ರವೇಶವನ್ನು ತಡೆಹಿಡಿಯಲಾಗಿದೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ನಾಯಕರೊಂದಿಗೆ ಮಾತನಾಡಿ.",
        en="Your access is paused. Please talk to your leader.",
    ),
    ErrorEntry(
        code="frozen",
        status=403,
        kn="ಈ ಖಾತೆಯನ್ನು ಲಾಕ್ ಮಾಡಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಇನ್ನೊಬ್ಬ ಮಾಲೀಕರೊಂದಿಗೆ ಮಾತನಾಡಿ.",
        en="This account is locked. Please talk to another owner.",
    ),
    ErrorEntry(
        code="phone_replaced",
        status=403,
        kn="ನೀವು ಬೇರೆ ಫೋನ್‌ನಲ್ಲಿ ಸೈನ್ ಇನ್ ಆಗಿದ್ದೀರಿ. ಈ ಫೋನ್ ಬಳಸಲು ಇಲ್ಲಿ ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        en="You signed in on another phone. To use this phone, sign in here again.",
    ),
    ErrorEntry(
        code="phone_lost",
        status=403,
        kn="ಈ ಫೋನ್ ಕಳೆದುಹೋಗಿದೆ ಎಂದು ತಿಳಿಸಲಾಗಿದೆ. ಈ ಫೋನ್ ಬಳಸಲು ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        en="This phone was reported as lost. To use it, sign in again.",
    ),
    ErrorEntry(
        code="not_allowed",
        status=403,
        kn="ಇದನ್ನು ಮಾಡಲು ನಿಮಗೆ ಅನುಮತಿ ಇಲ್ಲ.",
        en="You are not allowed to do this.",
    ),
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
        code="list_mismatch",
        status=409,
        kn="ಈ ಫೋನ್‌ನಲ್ಲಿ ಮತ್ತು ಸರ್ವರ್‌ನಲ್ಲಿ ಇರುವ ಸ್ಥಳಗಳ ಪಟ್ಟಿಗಳು ಬೇರೆ ಬೇರೆ. ನೀವು ಕೆಲಸ ಮುಂದುವರಿಸಬಹುದು.",
        en="This phone and the server have different lists of places. You can go on working.",
    ),
    ErrorEntry(
        code="repeat_key_reused",
        status=409,
        kn="ಈ ವಿನಂತಿಯನ್ನು ಈಗಾಗಲೇ ಬೇರೆ ವಿವರಗಳೊಂದಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.",
        en="This request was already sent with other details.",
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
        code="bad_cursor",
        status=422,
        kn="ಪಟ್ಟಿಯನ್ನು ಮುಂದುವರಿಸಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಅದನ್ನು ಮತ್ತೆ ತೆರೆಯಿರಿ.",
        en="The list could not go on. Please open it again.",
    ),
    ErrorEntry(
        code="bad_limit",
        status=422,
        kn="ಈ ಪಟ್ಟಿಯನ್ನು ತೋರಿಸಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="This list could not be shown. Please try again.",
    ),
    ErrorEntry(
        code="bad_language",
        status=422,
        kn="ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್ ಆಯ್ಕೆಮಾಡಿ.",
        en="Choose Kannada or English.",
    ),
    ErrorEntry(
        code="code_wrong",
        status=422,
        kn="ಈ ಕೋಡ್ ಸರಿಯಾಗಿಲ್ಲ. ಎಸ್ಎಂಎಸ್ ನೋಡಿ ಮತ್ತೆ ಬರೆಯಿರಿ.",
        en="This code is not right. Look at the SMS and type it again.",
    ),
    ErrorEntry(
        code="code_expired",
        status=422,
        kn="ಈ ಕೋಡ್‌ನ ಸಮಯ ಮುಗಿದಿದೆ. ಹೊಸ ಕೋಡ್ ಪಡೆಯಿರಿ.",
        en="This code is too old. Ask for a new one.",
    ),
    ErrorEntry(
        code="code_exhausted",
        status=422,
        kn="ಐದು ಬಾರಿ ತಪ್ಪಾದ ಕೋಡ್ ಬರೆಯಲಾಗಿದೆ. ಹೊಸ ಕೋಡ್ ಪಡೆಯಿರಿ.",
        en="A wrong code was typed five times. Ask for a new one.",
    ),
    ErrorEntry(
        code="code_used",
        status=422,
        kn="ಈ ಕೋಡ್ ಅನ್ನು ಈಗಾಗಲೇ ಬಳಸಲಾಗಿದೆ. ಹೊಸ ಕೋಡ್ ಪಡೆಯಿರಿ.",
        en="This code was used already. Ask for a new one.",
    ),
    ErrorEntry(
        code="otp_wait",
        status=429,
        kn="ಸ್ವಲ್ಪ ಸಮಯ ಕಾಯಿರಿ, ನಂತರ ಹೊಸ ಕೋಡ್ ಪಡೆಯಿರಿ.",
        en="Wait a little, then ask for a new code.",
    ),
    ErrorEntry(
        code="otp_number_limit",
        status=429,
        kn="ಈ ಸಂಖ್ಯೆಗೆ ಹಲವು ಕೋಡ್‌ಗಳನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="Too many codes were sent to this number. Please try again after some time.",
    ),
    ErrorEntry(
        code="otp_phone_limit",
        status=429,
        kn="ಈ ಫೋನ್‌ನಿಂದ ಹಲವು ಕೋಡ್‌ಗಳನ್ನು ಕೇಳಲಾಗಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="Too many codes were asked for on this phone. Please try again after some time.",
    ),
    ErrorEntry(
        code="otp_address_limit",
        status=429,
        kn="ಈ ನೆಟ್‌ವರ್ಕ್‌ನಿಂದ ಹಲವು ಕೋಡ್‌ಗಳನ್ನು ಕೇಳಲಾಗಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="Too many codes were asked for from this network. Please try again after some time.",
    ),
    ErrorEntry(
        code="limit_reached",
        status=429,
        kn="ಇಂದು ಇನ್ನು ಸಂಖ್ಯೆಗಳನ್ನು ಪರಿಶೀಲಿಸಲು ಆಗುವುದಿಲ್ಲ. ನೀವು ಕೆಲಸ ಮುಂದುವರಿಸಬಹುದು.",
        en="No more numbers can be checked today. You can go on working.",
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
    ErrorEntry(
        code="try_later",
        status=503,
        kn="ಈಗ ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="This is not possible now. Please try again after some time.",
    ),
    ErrorEntry(
        code="step_up_required",
        status=403,
        kn="ಇದು ನೀವೇ ಎಂದು ದೃಢೀಕರಿಸಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="Confirm that it is you, then try again.",
    ),
    ErrorEntry(
        code="step_up_invalid",
        status=403,
        kn="ಇದು ನೀವೇ ಎಂದು ದೃಢೀಕರಿಸಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="We could not confirm that it is you. Please try again.",
    ),
    ErrorEntry(
        code="step_up_expired",
        status=403,
        kn="ದೃಢೀಕರಿಸುವ ಸಮಯ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ದೃಢೀಕರಿಸಿ.",
        en="The time to confirm is over. Please confirm again.",
    ),
    ErrorEntry(
        code="step_up_replayed",
        status=403,
        kn="ಈ ದೃಢೀಕರಣವನ್ನು ಈಗಾಗಲೇ ಬಳಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ದೃಢೀಕರಿಸಿ.",
        en="This confirmation was used already. Please confirm again.",
    ),
    ErrorEntry(
        code="step_up_not_registered",
        status=409,
        kn="ಈ ಫೋನ್ ದೃಢೀಕರಣಕ್ಕೆ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ. ಕೋಡ್ ಬಳಸಿ ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        en="This phone is not ready to confirm yet. Please sign in again with a code.",
    ),
    ErrorEntry(
        code="step_up_reregister_refused",
        status=409,
        kn="ಇದನ್ನು ಸಿದ್ಧಪಡಿಸಲು ಕೋಡ್ ಬಳಸಿ ಮತ್ತೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
        en="To set this up, please sign in again with a code.",
    ),
    ErrorEntry(
        code="bad_secret",
        status=422,
        kn="ದೃಢೀಕರಣಕ್ಕಾಗಿ ಈ ಫೋನ್ ಅನ್ನು ಸಿದ್ಧಪಡಿಸಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಆಪ್ ಅನ್ನು ನವೀಕರಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="This phone could not be made ready to confirm. Please update the app and try again.",
    ),
    ErrorEntry(
        code="too_many_challenges",
        status=429,
        kn="ಹಲವು ಬಾರಿ ದೃಢೀಕರಣ ಕೇಳಲಾಗಿದೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
        en="You were asked to confirm too many times. Please try again after some time.",
    ),
)

CATALOGUE: Mapping[str, ErrorEntry] = MappingProxyType({entry.code: entry for entry in _ENTRIES})
