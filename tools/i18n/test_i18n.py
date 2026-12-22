"""The language tool: the real texts pass, each kind of fault is found, a review is kept."""

import csv
import json
import shutil
import subprocess
import unicodedata
from pathlib import Path

import pytest
from fontTools.pens.areaPen import AreaPen
from fontTools.ttLib import TTFont

from tools.i18n import review
from tools.i18n.semibold import characters
from tools.i18n.texts import APP, GLOSSARY, ROOT, Text, problems, read_texts

FIXTURES = Path(__file__).with_name("fixtures")


@pytest.fixture
def app(tmp_path: Path) -> Path:
    """An app with no code and no fonts, so that only the texts can be wrong."""
    for folder in ("app", "src"):
        (tmp_path / "app-folder" / folder).mkdir(parents=True)
    return tmp_path / "app-folder"


def wrong(fixture: str, app: Path) -> list[str]:
    folder = FIXTURES / fixture
    return problems(folder / "sources.yaml", folder, app)


def test_the_real_texts_pass() -> None:
    done = subprocess.run([ROOT / "tools/i18n/check"], capture_output=True, text=True, check=False)
    assert (done.returncode, done.stderr.count("\n")) == (0, 1), done.stderr


@pytest.mark.parametrize(
    ("fixture", "found"),
    [
        ("right", []),
        ("missing-key", ["app:common.back: missing in kn"]),
        ("empty-text", ["app:common.back: empty in kn"]),
        (
            "placeholder-mismatch",
            ["app:step.progress: placeholders differ: en ['step', 'total'], kn ['step']"],
        ),
    ],
)
def test_each_fixture_gives_its_own_fault(fixture: str, found: list[str], app: Path) -> None:
    assert wrong(fixture, app) == found


def test_a_key_that_only_the_kannada_file_holds_is_found(tmp_path: Path, app: Path) -> None:
    folder = shutil.copytree(FIXTURES / "right", tmp_path / "texts")
    texts = json.loads((folder / "kn.json").read_text("utf-8"))
    (folder / "kn.json").write_text(json.dumps({**texts, "common.extra": "ಹೆಚ್ಚು"}), "utf-8")
    assert problems(folder / "sources.yaml", folder, app) == ["app:common.extra: missing in en"]


def test_a_key_written_twice_is_refused(tmp_path: Path, app: Path) -> None:
    folder = shutil.copytree(FIXTURES / "right", tmp_path / "texts")
    (folder / "en.json").write_text('{"common.back": "Back", "common.back": "Go back"}', "utf-8")
    with pytest.raises(ValueError, match=r"written twice: common\.back"):
        problems(folder / "sources.yaml", folder, app)


def test_a_plural_needs_both_of_its_forms(tmp_path: Path, app: Path) -> None:
    folder = shutil.copytree(FIXTURES / "right", tmp_path / "texts")
    for language in ("en", "kn"):
        path = folder / f"{language}.json"
        texts = json.loads(path.read_text("utf-8"))
        path.write_text(json.dumps({**texts, "home.waiting_one": "{{count}}"}), "utf-8")
    assert problems(folder / "sources.yaml", folder, app) == [
        "app:home.waiting_one: has no _other beside it"
    ]


def test_a_key_that_the_code_names_must_exist(app: Path) -> None:
    (app / "src/Screen.tsx").write_text(
        """<AppText words="common.back" /> <AppText words={{ key: 'common.gone' }} />"""
    )
    (app / "src/Screen.test.tsx").write_text("say('common.not_there_on_purpose')")
    assert wrong("right", app) == ["src/Screen.tsx: no text for common.gone"]


def test_a_word_to_avoid_is_found_in_both_languages(tmp_path: Path, app: Path) -> None:
    folder = shutil.copytree(FIXTURES / "right", tmp_path / "texts")
    glossary = folder / GLOSSARY.relative_to(ROOT)
    glossary.parent.mkdir(parents=True)
    term = {"en": "Sent", "kn": "ಕಳುಹಿಸಲಾಗಿದೆ", "avoid": {"en": ["synced"], "kn": ["ಸಿಂಕ್"]}}
    glossary.write_text(json.dumps({"sent": term}), "utf-8")
    for language, sentence in (("en", "All synced. Unsynced: 0"), ("kn", "ಸಿಂಕ್‌ಆಗಿದೆ")):
        path = folder / f"{language}.json"
        path.write_text(json.dumps({"home.all_sent": sentence}), "utf-8")
    assert problems(folder / "sources.yaml", folder, app) == [
        'app:home.all_sent: says "synced"; the glossary says "Sent"',
        'app:home.all_sent: says "ಸಿಂಕ್"; the glossary says "ಕಳುಹಿಸಲಾಗಿದೆ"',
    ]


def test_a_character_that_a_font_lacks_is_found(tmp_path: Path, app: Path) -> None:
    folder = shutil.copytree(FIXTURES / "right", tmp_path / "texts")
    shutil.copytree(APP / "assets/fonts", app / "assets/fonts")
    sources = folder / "sources.yaml"
    sources.write_text(sources.read_text("utf-8") + "  drawn_by_app: true\n", "utf-8")
    assert problems(sources, folder, app) == []
    (folder / "en.json").write_text(json.dumps({"common.back": "Back ✓"}), "utf-8")
    (folder / "kn.json").write_text(json.dumps({"common.back": "ಹಿಂದೆ"}), "utf-8")
    assert problems(sources, folder, app) == [
        "NotoSansKannada-Regular.ttf: has no '✓' (U+2713)",
        "NotoSansKannada-SemiBold.ttf: has no '✓' (U+2713)",
    ]


def form_file(folder: Path, number: int, word: str, *more: str) -> None:
    label = {"kn": word, "en": "Word"}
    content = {
        "consent": {"notice_version": 1, "text": {"kn": "ಮಾತು", "en": "Words"}},
        "lists": {"sub_community": [{"code": "sc01", **label}]},
        "questions": [{"code": code, "label": label} for code in ("name", *more)],
    }
    (folder / f"form-v{number:04}.json").write_text(json.dumps(content), "utf-8")


def test_of_a_form_the_newest_wording_counts_under_one_name(tmp_path: Path, app: Path) -> None:
    sources = tmp_path / "sources.yaml"
    sources.write_text("- {id: form, kind: forms, path: form-v*.json}\n", "utf-8")
    form_file(tmp_path, 1, "ಹೆಸರು")
    before = {text.id: text.kn_hash for text in read_texts(sources, tmp_path)}
    form_file(tmp_path, 2, "ಪದ", "q001")
    texts = {text.id: text for text in read_texts(sources, tmp_path)}
    assert [(name, text.kn) for name, text in texts.items()] == [
        ("form:notice.1", "ಮಾತು"),
        ("form:question.name", "ಪದ"),
        ("form:sub_community.sc01", "ಪದ"),
        ("form:question.q001", "ಪದ"),
    ]
    # What was read stays read as long as its words stay.
    assert [name for name, text in texts.items() if before.get(name) == text.kn_hash] == [
        "form:notice.1"
    ]
    (tmp_path / "form-v0002.json").unlink()
    form_file(tmp_path, 1, " ")
    assert problems(sources, tmp_path, app) == [
        "form:question.name: empty in kn", "form:sub_community.sc01: empty in kn",
    ]  # fmt: skip


def test_a_list_without_a_form_is_a_mistake(tmp_path: Path) -> None:
    sources = tmp_path / "sources.yaml"
    sources.write_text("- {id: form, kind: forms, path: form-v*.json}\n", "utf-8")
    with pytest.raises(FileNotFoundError, match="no form file"):
        read_texts(sources, tmp_path)


BACK = Text("app", "common.back", "Back", "ಹಿಂದೆ")
NEXT = Text("app", "common.next", "Next", "ಮುಂದೆ")
SENT = Text("glossary", "sent", "Sent", "ಕಳುಹಿಸಲಾಗಿದೆ")


def rows_of(sheet: Path) -> list[dict[str, str]]:
    with sheet.open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))


def give_back(sheet: Path, rows: list[dict[str, str]]) -> None:
    with sheet.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.DictWriter(file, review.COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def test_the_sheet_names_a_picture_or_says_that_there_is_none(tmp_path: Path) -> None:
    pictures = tmp_path / "keys.json"
    pictures.write_text(json.dumps({"a.png": ["common.back"], "b.png": ["glossary.sent"]}))
    sheet = tmp_path / "sheet.csv"
    review.write_sheet(sheet, [BACK, NEXT, SENT], {}, review.pictures_by_key(pictures))
    assert [(row["key"], row["kannada"], row["picture"]) for row in rows_of(sheet)] == [
        ("common.back", "ಹಿಂದೆ", "a.png"),
        ("common.next", "ಮುಂದೆ", "not pictured"),
        ("sent", "ಕಳುಹಿಸಲಾಗಿದೆ", "b.png"),
    ]


def test_only_what_the_reader_marked_and_what_did_not_change_is_reviewed(tmp_path: Path) -> None:
    sheet = tmp_path / "sheet.csv"
    review.write_sheet(sheet, [BACK, NEXT, SENT], {}, {})
    rows = rows_of(sheet)
    rows[0]["status"] = "Reviewed"
    rows[1]["status"] = "reviewed"
    give_back(sheet, rows)

    changed = Text("app", "common.next", "Next", "ಮುಂದಿನದು")
    taken, refused = review.reviewed_rows(sheet, [BACK, changed, SENT])
    assert taken == {"app:common.back": BACK.kn_hash}
    assert refused == ["app:common.next: the Kannada in the sheet is not the one in the file"]


def test_a_changed_text_awaits_review_again(tmp_path: Path) -> None:
    path = tmp_path / "review.json"
    review.write_review({BACK.id: BACK.kn_hash, "app:common.gone": "0"}, [BACK, NEXT], path)
    kept = review.read_review(path)
    assert list(kept) == [BACK.id]
    assert review.status_of(BACK, kept) == "reviewed"
    changed = Text("app", "common.back", "Back", "ಹಿಂದಕ್ಕೆ")
    assert review.status_of(changed, kept) == "awaiting review"


def test_the_report_counts_every_source_and_prefix() -> None:
    assert review.report([BACK, NEXT, SENT], {BACK.id: BACK.kn_hash}).splitlines()[2:] == [
        "| app | common | 2 | 1 |",
        "| glossary | glossary | 1 | 1 |",
        "| all | | 3 | 2 |",
    ]


def test_every_source_in_the_list_is_read() -> None:
    texts = read_texts()
    sources = {"app", "form", "glossary", "phone_prompts", "server_errors", "sms"}
    assert {text.source for text in texts} == sources
    assert len({text.id for text in texts}) == len(texts)
    ids = {text.id for text in texts}
    assert "server_errors:not_found" in ids
    assert {
        "form:notice.1", "form:question.ration_card", "form:option.ration_card.bpl",
        "form:sub_community.sc01",
    } <= ids  # fmt: skip


def test_every_letter_and_digit_is_heavier_in_the_semibold_font() -> None:
    """The released file has its Latin letters in the regular weight; `semibold.py` mends that."""
    ink: list[dict[str, float]] = []
    for weight in ("Regular", "SemiBold"):
        with TTFont(APP / f"assets/fonts/NotoSansKannada-{weight}.ttf") as font:
            glyphs = font.getGlyphSet()
            areas: dict[str, float] = {}
            for code, name in characters(font).items():
                if unicodedata.category(chr(code)) in {"Lu", "Ll", "Lo", "Nd"}:
                    pen = AreaPen(glyphs)
                    glyphs[name].draw(pen)
                    areas[chr(code)] = abs(pen.value)
            ink.append(areas)
    regular, semibold = ink
    assert regular.keys() == semibold.keys()
    assert len(regular) > 250
    assert [letter for letter in regular if semibold[letter] < 1.1 * regular[letter]] == []
