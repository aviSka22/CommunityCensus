"""Read every text of every source, and say what is wrong with them."""

import hashlib
import importlib.util
import json
import re
import string
import sys
from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any

import yaml
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
SOURCES = Path(__file__).with_name("sources.yaml")
APP = ROOT / "apps/mobile"
GLOSSARY = APP / "src/i18n/glossary.json"
# It gives the wordings of a form their names, for this tool and for the server alike.
FORM_LABELS = ROOT / "server/app/modules/forms/labels.py"
LANGUAGES = ("en", "kn")

PLACEHOLDER = re.compile(r"\{+\s*(\w+)\s*\}+")
PLURAL_FORMS = ("_one", "_other")
# Digits, punctuation and signs that a member may type or that a format writes.
ALWAYS_DRAWN = string.printable.strip() + "₹–—‘’“”•…\u200c\u200d"  # noqa: RUF001


@dataclass(frozen=True, slots=True)
class Text:
    """One text in both languages. ``None`` is a language that does not hold it."""

    source: str
    key: str
    en: str | None
    kn: str | None
    drawn_by_app: bool = False

    @property
    def id(self) -> str:
        return f"{self.source}:{self.key}"

    @property
    def prefix(self) -> str:
        """The part of the app that it belongs to."""
        return self.key.split(".")[0] if "." in self.key else self.source

    @property
    def kn_hash(self) -> str:
        """What a review is tied to: another Kannada text has another hash."""
        return hashlib.sha256((self.kn or "").encode()).hexdigest()


def _flat(value: object, at: str = "") -> Iterator[tuple[str, str]]:
    if isinstance(value, dict):
        for name, inner in value.items():
            yield from _flat(inner, f"{at}.{name}" if at else str(name))
    elif isinstance(value, list):
        for number, inner in enumerate(value):
            yield from _flat(inner, f"{at}.{number}")
    else:
        yield at, str(value)


def _pairs(value: object, at: str = "") -> Iterator[tuple[str, Mapping[str, Any]]]:
    """Every object that holds a text in one of the languages, at any depth."""
    if isinstance(value, dict):
        if any(isinstance(value.get(language), str) for language in LANGUAGES):
            yield at, value
        for name, inner in value.items():
            yield from _pairs(inner, f"{at}.{name}" if at else str(name))
    elif isinstance(value, list):
        for number, inner in enumerate(value):
            yield from _pairs(inner, f"{at}.{number}")


def _once(pairs: list[tuple[str, object]]) -> dict[str, object]:
    """An object of a JSON file. Of a key that stands twice, a reader silently drops one."""
    found = dict(pairs)
    if len(found) != len(pairs):
        names = [name for name, _ in pairs]
        twice = sorted({name for name in names if names.count(name) > 1})
        raise ValueError(f"written twice: {', '.join(twice)}")
    return found


def _load(path: Path) -> object:
    content = path.read_text("utf-8")
    if path.suffix == ".json":
        return json.loads(content, object_pairs_hook=_once)
    loaded: object = yaml.safe_load(content)
    return loaded


def _module(path: Path) -> ModuleType:
    """A file of the server that uses nothing else of it."""
    spec = importlib.util.spec_from_file_location(f"server_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise ImportError(path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def _error_entries(path: Path) -> list[tuple[str, str, str]]:
    return [(entry.code, entry.en, entry.kn) for entry in _module(path).CATALOGUE.values()]


def _form_labels(paths: list[Path]) -> list[tuple[str, str, str]]:
    """Of each wording, how the newest version has it. The versions before it are closed."""
    if not paths:
        raise FileNotFoundError("no form file")
    labels = _module(FORM_LABELS)
    newest = {label.key: label for path in paths for label in labels.labels_of(_load(path))}
    return [(label.key, label.en, label.kn) for label in newest.values()]


def read_texts(sources: Path = SOURCES, root: Path = ROOT) -> list[Text]:
    """Every text of every source in the list."""
    found: list[Text] = []
    for source in yaml.safe_load(sources.read_text("utf-8")):
        name, path = source["id"], source["path"]
        drawn = source.get("drawn_by_app", False)
        match source["kind"]:
            case "files":
                en, kn = (
                    dict(_flat(_load(root / path.format(language=language))))
                    for language in LANGUAGES
                )
                keys = [*en, *(key for key in kn if key not in en)]
                found += [Text(name, key, en.get(key), kn.get(key), drawn) for key in keys]
            case "pairs":
                found += [
                    Text(name, key, pair.get("en"), pair.get("kn"), drawn)
                    for key, pair in _pairs(_load(root / path))
                ]
            case "errors":
                found += [
                    Text(name, code, en_text, kn_text, drawn)
                    for code, en_text, kn_text in _error_entries(root / path)
                ]
            case "forms":
                found += [
                    Text(name, key, en_text, kn_text, drawn)
                    for key, en_text, kn_text in _form_labels(sorted(root.glob(path)))
                ]
            case kind:
                raise ValueError(f"{name}: no such kind of source: {kind}")
    return found


def _problems_of(text: Text) -> Iterator[str]:
    shown = {"en": text.en, "kn": text.kn}
    for language, value in shown.items():
        if value is None:
            yield f"{text.id}: missing in {language}"
        elif not value.strip():
            yield f"{text.id}: empty in {language}"
    if text.en and text.kn:
        names = [sorted(PLACEHOLDER.findall(value)) for value in (text.en, text.kn)]
        if names[0] != names[1]:
            yield f"{text.id}: placeholders differ: en {names[0]}, kn {names[1]}"


def _broken_plurals(texts: list[Text]) -> Iterator[str]:
    # The codes of a form are no keys of the app: "sub_community_other" is a question.
    ids = {text.id for text in texts if text.source != "form"}
    for one in sorted(ids):
        for form, other in (PLURAL_FORMS, PLURAL_FORMS[::-1]):
            if one.endswith(form) and one.removesuffix(form) + other not in ids:
                yield f"{one}: has no {other} beside it"


def _avoided_words(texts: list[Text], glossary: Mapping[str, Any]) -> Iterator[str]:
    """English by whole words; Kannada anywhere, because endings are written onto the word."""
    for term in glossary.values():
        for word in term["avoid"]["en"]:
            whole = re.compile(rf"\b{re.escape(word)}\b", re.IGNORECASE)
            for text in texts:
                if whole.search(text.en or ""):
                    yield f'{text.id}: says "{word}"; the glossary says "{term["en"]}"'
        for word in term["avoid"]["kn"]:
            for text in texts:
                if word in (text.kn or ""):
                    yield f'{text.id}: says "{word}"; the glossary says "{term["kn"]}"'


def _unknown_keys(texts: list[Text], app: Path) -> Iterator[str]:
    """Keys that the code names and no file holds. The type check finds them too."""
    known = {
        f"glossary.{text.key}" if text.source == "glossary" else text.key
        for text in texts
        if text.source in {"app", "glossary"}
    }
    known |= {key.removesuffix(form) for key in known for form in PLURAL_FORMS}
    prefixes = sorted({key.split(".")[0] for key in known if "." in key})
    named = re.compile(rf"""['"]((?:{"|".join(prefixes)})\.[a-z0-9_]+)['"]""")
    for folder in ("app", "src"):
        for path in sorted((app / folder).rglob("*.ts*")):
            if ".test." in path.name:
                continue
            for key in named.findall(path.read_text("utf-8")):
                if key not in known:
                    yield f"{path.relative_to(app)}: no text for {key}"


def _undrawable(texts: list[Text], fonts: list[Path]) -> Iterator[str]:
    """Characters that a font of the app does not hold: the phone would draw them in another."""
    needed = set(ALWAYS_DRAWN)
    for text in texts:
        if text.drawn_by_app:
            needed |= set(PLACEHOLDER.sub("", f"{text.en or ''}{text.kn or ''}"))
    for font in fonts:
        with TTFont(font, lazy=True) as opened:
            held = opened.getBestCmap() or {}
        for character in sorted(needed - {"\n"}):
            if ord(character) not in held:
                yield f"{font.name}: has no {character!r} (U+{ord(character):04X})"


def problems(sources: Path = SOURCES, root: Path = ROOT, app: Path = APP) -> list[str]:
    """Everything that is wrong, one line each."""
    texts = read_texts(sources, root)
    glossary_file = root / GLOSSARY.relative_to(ROOT)
    glossary = json.loads(glossary_file.read_text("utf-8")) if glossary_file.exists() else {}
    return [
        *(line for text in texts for line in _problems_of(text)),
        *_broken_plurals(texts),
        *_avoided_words(texts, glossary),
        *_unknown_keys(texts, app),
        *_undrawable(texts, sorted((app / "assets/fonts").glob("*.ttf"))),
    ]
