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
CODE = re.compile(r"(?<!\d)\d{6}(?!\d)")
# The last two are the same: as the phone calls it, and as Maestro does.
WORDS = ("text", "content-desc", "accessibilityText")
# What stands in a name before `:id/`. The app's own names have nothing before them.
KEYBOARD, SYSTEM = ".inputmethod.", "com.android.systemui"
MOST_LINES = 80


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
    def words(self) -> list[str]:
        return [self.given[kind] for kind in WORDS if self.given.get(kind)]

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


def kept_by_maestro(node: object) -> Part:
    """The same, from the file that Maestro writes beside a step."""
    if not isinstance(node, dict):
        return Part()
    given = {name: str(value) for name, value in node.get("attributes", {}).items()}
    return Part(given, [kept_by_maestro(child) for child in node.get("children", [])])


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


def page_on_the_phone() -> Part:
    """The page that scrolls. Its box is what one sees of it, above Next and above a keyboard."""
    pages = (part for part in on_the_phone().all() if part.given.get("scrollable") == "true")
    return next(pages, Part())


def without_codes(text: str) -> str:
    """No one-time code may stand in a log: no six digits that stand alone."""
    return CODE.sub("(six digits)", text)


def lines_of(part: Part) -> list[str]:
    """One line for a part that a person or a flow could look for, and none for any other."""
    said = [word for word in (part.name, *part.words) if word]
    if said and part.given.get("bounds"):
        left, top, right, bottom = part.box
        said += [str(part.box)] if left < right and top < bottom else [f"{part.box}, out of sight"]
    return [without_codes(" | ".join(said))] if said else []


def lines_of_window(window: Part, screen_height: int) -> list[str]:
    """Of a keyboard one line, since its keys say nothing of the app, and of a bar none."""
    parts = list(window.all())
    owners = {part.name.rpartition(":id/")[0] for part in parts if part.name} - {"android"}
    if any(KEYBOARD in owner for owner in owners):
        # Its window can be as high as the screen, and lets one see through above the keys.
        keys = [part.box for part in parts if part.words] or [window.box]
        left, top, right, bottom = zip(*keys, strict=True)
        return [f"(the keyboard) | {Box(min(left), min(top), max(right), max(bottom))}"]
    if owners == {SYSTEM} and window.box.bottom - window.box.top < screen_height / 10:
        return []
    return [line for part in parts for line in lines_of(part)]


def lines(screen: Part) -> list[str]:
    """What stands on the screen, from the top down, for a log."""
    # Maestro lists every window, and the phone itself only the one in front.
    while len(screen.parts) == 1 and not lines_of(screen):
        screen = screen.parts[0]
    height = max(part.box.bottom for part in screen.all())
    found = lines_of(screen)
    for window in screen.parts:
        found += lines_of_window(window, height)
    return found[:MOST_LINES]
