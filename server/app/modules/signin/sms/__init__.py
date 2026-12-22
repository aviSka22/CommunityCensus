"""Sending the one-time code: one interface, and an adapter for each provider."""

from app.modules.signin.sms.interface import OtpMessage, SmsNotSentError, SmsProvider
from app.modules.signin.sms.make import make_sms_provider
from app.modules.signin.sms.texts import otp_message

__all__ = ["OtpMessage", "SmsNotSentError", "SmsProvider", "make_sms_provider", "otp_message"]
