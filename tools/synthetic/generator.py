"""Households with members, made from a seed. The same seed gives the same bytes every time.

Household number n of a seed is the same however many are asked for, so a large set can be
made in parts. Mobile numbers are ten digits beginning with 0, a form that no Indian mobile
number takes.
"""

import json
import random
import uuid
from collections.abc import Iterator
from dataclasses import asdict, dataclass

from tools.synthetic.names import INITIALS, MEN, WOMEN

_YOUNGEST_HEAD = 24
_OLDEST_HEAD = 85
_ADULT = 18
_MOST_CHILDREN = 5


@dataclass(frozen=True, slots=True)
class Member:
    """One person of a household."""

    person_id: str
    position: int
    relation: str
    gender: str
    name_kn: str
    name_en: str
    age: int


@dataclass(frozen=True, slots=True)
class Household:
    """One household. The first member is the head."""

    household_id: str
    mobile: str
    members: tuple[Member, ...]


class _Chance:
    """Only ``random()`` and ``getrandbits()`` are used: other methods may change with Python."""

    def __init__(self, key: str) -> None:
        self._random = random.Random(key)  # noqa: S311 - test data, not a secret

    def below(self, limit: int) -> int:
        return int(self._random.random() * limit)

    def between(self, low: int, high: int) -> int:
        return low + self.below(high - low + 1)

    def often(self, share: float) -> bool:
        return self._random.random() < share

    def pick[T](self, choices: tuple[T, ...]) -> T:
        return choices[self.below(len(choices))]

    def new_id(self) -> str:
        return str(uuid.UUID(int=self._random.getrandbits(128), version=4))


def make_household(seed: int, number: int) -> Household:
    """Household ``number`` of ``seed``, counted from 0."""
    chance = _Chance(f"household:{seed}:{number}")
    members: list[Member] = []
    family_initial = chance.pick(INITIALS)

    def add(relation: str, gender: str, age: int) -> None:
        name = chance.pick(MEN if gender == "male" else WOMEN)
        members.append(
            Member(
                person_id=chance.new_id(),
                position=len(members) + 1,
                relation=relation,
                gender=gender,
                name_kn=f"{family_initial[0]} {name[0]}",
                name_en=f"{family_initial[1]} {name[1]}",
                age=age,
            )
        )

    household_id = chance.new_id()
    mobile = "0" + "".join(str(chance.below(10)) for _ in range(9))
    head_is_man = chance.often(0.8)
    head_age = chance.between(_YOUNGEST_HEAD, _OLDEST_HEAD)
    add("head", "male" if head_is_man else "female", head_age)
    if chance.often(0.75):
        spouse_age = max(_ADULT, head_age + chance.between(-8, 4))
        add("spouse", "female" if head_is_man else "male", spouse_age)
    oldest_child = head_age - 20
    for _ in range(chance.below(_MOST_CHILDREN + 1) if oldest_child >= 0 else 0):
        gender = "male" if chance.often(0.5) else "female"
        add("child", gender, chance.between(max(0, oldest_child - 15), oldest_child))
    if chance.often(0.2):
        add("mother", "female", head_age + chance.between(18, 30))
    return Household(household_id=household_id, mobile=mobile, members=tuple(members))


def households(seed: int, count: int, start: int = 0) -> Iterator[Household]:
    """``count`` households of ``seed``, from number ``start``."""
    return (make_household(seed, number) for number in range(start, start + count))


def as_line(household: Household) -> bytes:
    """One household as one line of JSON."""
    text = json.dumps(asdict(household), ensure_ascii=False, separators=(",", ":"))
    return text.encode("utf-8") + b"\n"
