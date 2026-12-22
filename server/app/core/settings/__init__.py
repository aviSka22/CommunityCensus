"""The adjustable numbers of the ``config`` table (OQ-08), read through typed getters."""

from app.core.settings.keys import KEYS, Key
from app.core.settings.reader import ConfigTable

__all__ = ["KEYS", "ConfigTable", "Key"]
