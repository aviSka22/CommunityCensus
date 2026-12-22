"""What every SMS provider does."""

from dataclasses import dataclass, field
from typing import Literal, Protocol

type Language = Literal["kn", "en"]


@dataclass(frozen=True, slots=True)
class OtpMessage:
    """One provider sends the text; another holds the registered text and wants only the code."""

    language: Language
    code: str = field(repr=False)
    text: str = field(repr=False)


class SmsNotSentError(Exception):
    """The provider refused or did not answer in time. The reason is a code for the audit trail."""

    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)


class SmsProvider(Protocol):
    @property
    def name(self) -> str:
        """As the row of the code and the audit trail keep it."""
        ...

    def send(self, mobile: str, message: OtpMessage) -> str:
        """Gives the provider's own ID of the message, or raises ``SmsNotSentError``.

        It tries once. Whether to try again is the member's own decision.
        """
        ...
