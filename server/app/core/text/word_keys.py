"""The words by which the name of a place is found, version 1.

A typed word finds a name when it begins one of these keys. The phone makes the same ones
(`apps/mobile/src/services/text/word-keys.ts`), and both are held to
`data/reference/text/word-keys-v1.json`. They stand in the app's list of places, so another rule is
another version, beside this one.
"""

import re
import unicodedata

from app.core.text.comparison_key import comparison_key

# Spaces, brackets, hyphens and the like: all of ASCII, Latin-1 and General Punctuation that is no
# letter, digit, full stop or joiner, and the full stops of the Indian scripts. The phone has the
# same list, because the two sides know different versions of Unicode.
_BETWEEN_WORDS = re.compile(
    r"[\u0000-\u002d\u002f\u003a-\u0040\u005b-\u0060\u007b-\u00bf\u00d7\u00f7\u0964\u0965"
    r"\u1680\u2000-\u200b\u200e-\u206f\u3000\ufeff]+"
)
_LATIN_DIGITS = {0x0CE6 + digit: str(digit) for digit in range(10)}


def word_keys(name: str) -> list[str]:
    """Each key once, the word that the name begins with first.

    A word begins after a full stop too, and does not end at one: "K.R.Nagar" is found by
    "KR Nagar" and by "Nagar".
    """
    keys: dict[str, None] = {}
    for word in _BETWEEN_WORDS.split(unicodedata.normalize("NFC", name)):
        parts = word.split(".")
        for first in range(len(parts)):
            keys[comparison_key("".join(parts[first:])).translate(_LATIN_DIGITS)] = None
    keys.pop("", None)
    return list(keys)
