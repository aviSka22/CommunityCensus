"""MSG91, through its route for registered texts (``/api/v5/flow``).

Its own one-time-code route is not used: that one takes the number, the key and the code in the
address, and no personal data may stand in an address.

Its answer has the status 200 also when it refuses: ``{"type": "error", "message": ...}``. On
success ``message`` is its ID of the request.
"""

from collections.abc import Mapping

import urllib3
from pydantic import SecretStr
from urllib3.exceptions import HTTPError

from app.modules.signin.sms.interface import Language, OtpMessage, SmsNotSentError

_ADDRESS = "https://control.msg91.com/api/v5/flow"
_SECONDS = 5.0
_INDIA = "91"
_OK = 200


class Msg91:
    name = "msg91"

    def __init__(
        self,
        auth_key: SecretStr,
        templates: Mapping[Language, str],
        address: str = _ADDRESS,
        *,
        seconds: float = _SECONDS,
    ) -> None:
        """Opens no connection. ``address`` and ``seconds`` are for tests only."""
        self._auth_key = auth_key
        self._templates = dict(templates)
        self._address = address
        self._http = urllib3.PoolManager(timeout=urllib3.Timeout(total=seconds), retries=False)

    def send(self, mobile: str, message: OtpMessage) -> str:
        body = {
            "template_id": self._templates[message.language],
            "short_url": "0",
            "recipients": [{"mobiles": f"{_INDIA}{mobile}", "code": message.code}],
        }
        try:
            answer = self._http.request(
                "POST",
                self._address,
                json=body,
                headers={
                    "authkey": self._auth_key.get_secret_value(),
                    "accept": "application/json",
                    "content-type": "application/json",
                },
            )
            said = answer.json() if answer.status == _OK else None
        except HTTPError:
            raise SmsNotSentError("provider_out_of_reach") from None
        except ValueError:
            said = None
        # Its own words can hold the number, so only our code goes on.
        if not isinstance(said, dict) or said.get("type") != "success":
            raise SmsNotSentError("provider_refused")
        return str(said.get("message", ""))
