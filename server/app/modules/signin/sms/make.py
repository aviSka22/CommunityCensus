"""The provider that the settings name."""

from app.core.config import Settings
from app.modules.signin.sms.interface import SmsProvider
from app.modules.signin.sms.msg91 import Msg91
from app.modules.signin.sms.standin import Standin


def make_sms_provider(settings: Settings) -> SmsProvider:
    if settings.otp_provider == "standin":
        outbox = settings.otp_standin_outbox_dir
        if outbox is None:
            raise ValueError("the settings check lets no stand-in through without its folder")
        return Standin(outbox, settings.identifier_hash_key)
    return Msg91(
        settings.msg91_auth_key,
        {"kn": settings.msg91_template_kn, "en": settings.msg91_template_en},
    )
