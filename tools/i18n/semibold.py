"""Give the app's semibold font semibold Latin letters.

The font project draws the Latin letters of Noto Sans Kannada in one weight only, so its semibold
file holds the regular ones (release 2.006) and an English heading would look like plain text. This
takes the letters that are the same in both weights from Noto Sans SemiBold, which the same project
draws at the same scale. Both fonts are under the SIL Open Font License, with no reserved name.

    python -m tools.i18n.semibold <NotoSansKannada-SemiBold.ttf> <NotoSans-SemiBold.ttf>

The first is the file as released; the result replaces the one in `apps/mobile/assets/fonts`.
"""

import sys
import unicodedata
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

FONTS = Path(__file__).parents[2] / "apps/mobile/assets/fonts"
NOTE = "Latin letters from Noto Sans SemiBold, Copyright 2022 The Noto Project Authors"
COPYRIGHT = 0


def is_letter_or_sign(character: str) -> bool:
    """Not the marks, whose place on a letter the font holds elsewhere, nor the joiners."""
    return unicodedata.category(character)[0] in "LPS" and unicodedata.category(character) != "Lm"


def characters(font: TTFont) -> dict[int, str]:
    """The glyph of each character."""
    return font.getBestCmap() or {}


def copy_letters(regular: TTFont, semibold: TTFont, latin: TTFont) -> int:
    """Replace every letter that `semibold` has from `regular`. Returns how many."""
    taken = 0
    plain_ones, theirs, outlines = characters(regular), characters(latin), latin.getGlyphSet()
    for code, name in characters(semibold).items():
        plain = regular["glyf"][plain_ones[code]]
        if not is_letter_or_sign(chr(code)) or code not in theirs:
            continue
        if plain.numberOfContours == 0 or plain != semibold["glyf"][name]:
            continue
        # Without its parts: a part would point to a letter of the other file.
        drawn, pen = DecomposingRecordingPen(outlines), TTGlyphPen(None)
        outlines[theirs[code]].draw(drawn)
        drawn.replay(pen)
        glyph = pen.glyph()
        semibold["glyf"][name] = glyph
        glyph.recalcBounds(semibold["glyf"])
        semibold["hmtx"][name] = (latin["hmtx"][theirs[code]][0], glyph.xMin)
        taken += 1
    return taken


def main() -> int:
    """Write the app's semibold font from the two released files."""
    released, latin_file = (Path(argument) for argument in sys.argv[1:])
    with (
        TTFont(FONTS / "NotoSansKannada-Regular.ttf") as regular,
        TTFont(released, recalcTimestamp=False) as semibold,
        TTFont(latin_file) as latin,
    ):
        taken = copy_letters(regular, semibold, latin)
        for record in semibold["name"].names:
            if record.nameID == COPYRIGHT:
                record.string = f"{record.toUnicode()}. {NOTE}"
        semibold.save(FONTS / "NotoSansKannada-SemiBold.ttf")
    print(f"{taken} letters and signs taken", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
