"""The wording of the SMS. It stands in until the text is registered with the sender (D17)."""

import json
from pathlib import Path

from app.modules.signin.sms.interface import Language, OtpMessage

_TEXTS: dict[str, dict[Language, str]] = json.loads(
    (Path(__file__).parent / "texts.json").read_text("utf-8")
)


def otp_message(language: Language, code: str, app_hash: str | None) -> OtpMessage:
    """With the app's hash on a line of its own, an Android phone offers the code by itself."""
    text = _TEXTS["sign_in_code"][language].replace("{{code}}", code)
    return OtpMessage(language, code, f"{text}\n{app_hash}" if app_hash else text)
