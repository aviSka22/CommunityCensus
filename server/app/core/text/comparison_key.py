"""The comparison key, version 1: two texts with the same key are the same name, typed differently.

The phone makes the same key (`apps/mobile/src/services/text/comparison-key.ts`), and both are held
to `data/reference/text/comparison-key-v1.json`. A key is only compared, never shown. Another rule
is another version, beside this one.
"""

import unicodedata

# The zero-width non-joiner, the zero-width joiner and the full stop.
_LEFT_OUT = str.maketrans("", "", "\u200c\u200d.")


def comparison_key(text: str) -> str:
    """The key of a text. Kannada and Latin letters never give the same one."""
    small = unicodedata.normalize("NFC", text).translate(_LEFT_OUT).lower()
    # What stood on both sides of a joiner can now be one letter.
    return unicodedata.normalize("NFC", small)
