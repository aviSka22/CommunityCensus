"""The parts of an Android phone's screen, each with its bounds.

The phone lists more than one sees. React Native lets its views draw over their edges, and Android
then takes everything for visible: what is scrolled out of sight, and what a bar covers. Only the
bounds tell. They are cut to the box of all that a part stands in. So a part that is out of sight
has no height left, or less than none, and one that is cut ends at the very edge of its page.
"""

import html
import re
import subprocess
import time
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import NamedTuple

LIST = "/data/local/tmp/window.xml"
LOOKS = 3
TAG = re.compile(r"<(/?)(?:hierarchy|node)\b([^>]*?)(/?)>")
GIVEN = re.compile(r'([\w-]+)="([^"]*)"')
BOUNDS = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")


class Box(NamedTuple):
    left: int
    top: int
    right: int
    bottom: int

    def __str__(self) -> str:
        return f"[{self.left},{self.top}][{self.right},{self.bottom}]"


@dataclass(frozen=True)
class Part:
    given: dict[str, str] = field(default_factory=dict)
    parts: list["Part"] = field(default_factory=list)

    @property
    def name(self) -> str:
        return self.given.get("resource-id", "")

    @property
    def box(self) -> Box:
        found = BOUNDS.fullmatch(self.given.get("bounds", ""))
        return Box(*map(int, found.groups())) if found else Box(0, 0, 0, 0)

    def all(self) -> Iterator["Part"]:
        """This one and what stands in it, from the top down."""
        yield self
        for part in self.parts:
            yield from part.all()


def parts_in(listed: str) -> Part:
    """What `uiautomator dump` has written, also where the end of it is missing."""
    screen = Part()
    around = [screen]
    for is_end, given, is_whole in TAG.findall(listed):
        if is_end:
            around = around[:-1] or [screen]
            continue
        part = Part({name: html.unescape(value) for name, value in GIVEN.findall(given)})
        around[-1].parts.append(part)
        if not is_whole:
            around.append(part)
    return screen


def on_the_phone() -> Part:
    """What stands on the screen now. A phone that gives no list is asked again."""
    for look in range(LOOKS):
        time.sleep(look)
        told = ""
        for command in (["rm", "-f", LIST], ["uiautomator", "dump", LIST], ["cat", LIST]):
            told = subprocess.run(
                ["adb", "shell", *command],
                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, check=False,
            ).stdout  # fmt: skip
        screen = parts_in(told)
        if screen.parts:
            return screen
    return Part()
