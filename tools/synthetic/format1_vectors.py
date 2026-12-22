"""The 40 test vectors of byte format 1: contents, and the bytes that `format1.py` makes of them."""

import hashlib
import json
import re
import unicodedata
import uuid
from collections.abc import Iterator

from tools.synthetic.format1 import Json, record_bytes
from tools.synthetic.generator import make_household

_SEED = 56
_COMPOSED = "ಶ್ರೀ ದೇವಯ್ಯ ಗೌಡ ಕೊಡಗು ಕೋಲಾರ ಮೈಸೂರು"
_READING: dict[str, Json] = {
    "lat_ud": 13932110,
    "lon_ud": 75568300,
    "accuracy_m": 12,
    "at": "2027-03-08T05:41:10Z",
}
_SAFE = 2**53 - 1
_PLAIN = re.compile(r"[ -~\u0c80-\u0cff]*")


def _id(name: str) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_OID, f"format1:{name}"))


def _people(number: int) -> list[Json]:
    return [
        {
            "id": member.person_id,
            "answers": {
                "name": member.name_kn,
                "relation": member.relation,
                "gender": member.gender,
                "birth": {"age": member.age},
                "lives_where": "here",
            },
        }
        for member in make_household(_SEED, number).members
    ]


def _person(number: int, **answers: Json) -> dict[str, Json]:
    return {"id": make_household(_SEED, number).members[0].person_id, "answers": answers}


def _content(number: int = 0, **changes: Json) -> dict[str, Json]:
    """A household as the fixed form of Phase 1 saves it, with some of its parts changed."""
    household = make_household(_SEED, number)
    return {
        "format": 1,
        "record_id": household.household_id,
        "rev": 1,
        "reference": f"K7FM-{number + 1:04}",
        "form_version": 1,
        "member_id": _id("member"),
        "device_id": _id("device"),
        "app": {"build": 42, "version": "0.1.0"},
        "saved_at": "2027-03-08T05:46:03Z",
        "consent": {"at": "2027-03-08T05:40:12Z", "notice_version": 1},
        "place": {f"{level}_id": _id(level) for level in ("district", "taluk", "hobli", "village")},
        "answers": {
            "consent_count": "yes",
            "consent_contact": "no",
            "sub_community": "sc07",
            "head_name": household.members[0].name_kn,
            "mobile": household.mobile,
            "ration_card": "bpl",
        },
        "persons": [],
        "location": {"reason": "rule_off"},
        "flags": [],
        "at_home": "yes",
        **changes,
    }


def _named(name: str) -> dict[str, Json]:
    return _content(answers={"head_name": name})


def _answered(**answers: Json) -> dict[str, Json]:
    return _content(answers=answers)


def _backwards(value: Json) -> Json:
    if isinstance(value, dict):
        return {key: _backwards(one) for key, one in reversed(value.items())}
    return value


def _turned_round() -> dict[str, Json]:
    turned = _backwards(_content())
    assert isinstance(turned, dict)  # noqa: S101 - it was one
    return turned


def contents() -> Iterator[tuple[str, str, dict[str, Json]]]:
    """Each vector's name, what it shows, and the content."""
    yield "plain", "A household of Phase 1: no members step", _content()
    yield "keys-turned-round", "The same content in another order: the same bytes", _turned_round()
    yield "members", "A household with its members", _content(1, persons=_people(1))
    yield (
        "members-turned-round",
        "The order of the members is kept",
        _content(1, persons=_people(1)[::-1]),
    )
    yield (
        "codes-in-order",
        "Keys stand in the order of their code points",
        _answered(q_1="no", qa="no", q1="no", q10="no", q="no"),
    )
    yield "conjuncts", "Kannada conjuncts, as themselves", _named("ಲಕ್ಷ್ಮಮ್ಮ ಶ್ರೀನಿವಾಸ ಕೃಷ್ಣ")
    yield "vowels-composed", "Kannada vowel signs, composed", _named(_COMPOSED)
    yield (
        "vowels-in-parts",
        "The same text typed in parts: the same bytes",
        _named(unicodedata.normalize("NFD", _COMPOSED)),
    )
    yield "latin-in-parts", "A Latin letter and its accent become one", _named("Jose\u0301")
    yield "marks-in-order", "Two marks are put in Unicode's order", _named("q\u0307\u0323")
    yield "non-joiner", "A zero-width non-joiner is kept", _named("ರಾಜ್\u200cಕುಮಾರ್")
    yield "joiner", "A zero-width joiner is kept", _named("ಅರ್\u200dಚನಾ")
    yield "spaces-at-the-ends", "Spaces at the ends go", _named("  ಮಹೇಶ  ")
    yield "spaces-between", "Several spaces between words become one", _named("ಎನ್.   ಮಹೇಶ")
    yield (
        "other-spaces",
        "Unicode's other spaces count as spaces",
        _named("\u3000ಎನ್.\u00a0\u2003ಮಹೇಶ\u202f\ufeff"),
    )
    yield "lines", "Tabs and line ends are spaces", _named("a\tb\r\nc\u2028d")
    yield "control-characters", "So are control characters", _named("a\u0000b\u001fc\u007fd\u0085e")
    yield "only-spaces", "A text of spaces only is no answer", _named(" \u00a0 ")
    yield "empty-text", "An empty text is no answer", _named("")
    yield "quotes", "JSON's own two signs are escaped", _named('a "b" \\ c')
    yield "no-other-escapes", "Nothing else is", _named("a/b <c> & 'd' é ಕ")
    yield "beyond-16-bits", "Two UTF-16 units, four bytes", _named("a \U0001f33e b")
    yield "half-a-character", "Half a character becomes U+FFFD", _named("a\ud83cb")
    yield "ligature-kept", "Only canonical forms are composed", _named("\ufb01 \u2460")
    yield "kannada-digits-kept", "Digits in a text stay as typed", _named("ಮನೆ ೧೨")
    yield "not-answered", "Asked and not answered: null", _answered(work=None, land="none")
    yield "not-asked", "Not asked: no key", _answered(land="none")
    yield "not-said", "Not said is an option like any other", _answered(ration_card="not_said")
    yield (
        "a-member-not-answered",
        "The same for a member's question",
        _content(persons=[_person(2, work=None)]),
    )
    yield (
        "several-choices",
        "Several choices are written in order",
        _answered(q001=["tractor", "bullock", "a_10", "a1"]),
    )
    yield "no-choices", "None of several is an answer", _answered(q001=[])
    yield "flags", "So are the flags", _content(flags=["large_family", "age_order", "young_head"])
    yield (
        "births",
        "A birth date, or an age in years",
        _content(
            persons=[
                _person(3, birth={"birth_date": "1954-02-28"}),
                _person(4, birth={"age": 0}),
                _person(5, birth={"age": 101}),
            ]
        ),
    )
    yield "numbers", "Whole numbers, with no point", _answered(q1=0, q2=-3, q3=_SAFE, q4=10**6)
    yield "reading", "A place in whole microdegrees", _content(location=_READING)
    yield (
        "negative-reading",
        "South and west of zero",
        _content(location={**_READING, "lat_ud": -1, "lon_ud": -75568300, "accuracy_m": 0}),
    )
    yield (
        "met-elsewhere",
        "Not met at home: no reading, and the reason",
        _content(at_home="no", location={"reason": "met_elsewhere"}),
    )
    yield "later-revision", "A changed household", _content(rev=3, saved_at="2027-12-31T23:59:59Z")
    yield "long-reference", "The counter goes past four digits", _content(reference="Z29T-10000")
    yield (
        "form-version",
        "A later form, and a question that the data team added",
        _content(form_version=12, answers={"consent_count": "yes", "q014": "2027-01-31"}),
    )


def _is_plain(text: str) -> bool:
    return unicodedata.is_normalized("NFC", text) and _PLAIN.fullmatch(text) is not None


def _as_json(value: Json) -> str:
    """Kannada to be read, and escapes for every text that an editor could change unseen."""
    if isinstance(value, dict):
        return "{" + ", ".join(f"{_as_json(k)}: {_as_json(v)}" for k, v in value.items()) + "}"
    if isinstance(value, list):
        return "[" + ", ".join(_as_json(one) for one in value) + "]"
    return json.dumps(value, ensure_ascii=not (isinstance(value, str) and _is_plain(value)))


def as_file() -> str:
    """The file `data/reference/record-format/vectors/format-1.json`."""
    vectors = []
    for name, shows, content in contents():
        made = record_bytes(content)
        fields: dict[str, Json] = {
            "name": name,
            "shows": shows,
            "content": content,
            "bytes": made.decode("utf-8"),
            "hash": hashlib.sha256(made).hexdigest(),
        }
        lines = ",\n".join(f'    "{key}": {_as_json(value)}' for key, value in fields.items())
        vectors.append(f"  {{\n{lines}\n  }}")
    return "[\n" + ",\n".join(vectors) + "\n]\n"
