"""Whether a built Android app keeps everything out of backups and phone-to-phone transfers."""

import re
from collections.abc import Callable, Iterator

# Every place an app can keep files in, as Android's own reader of these rules knows them.
PLACES = {
    "root",
    "file",
    "database",
    "sharedpref",
    "external",
    "device_root",
    "device_file",
    "device_database",
    "device_sharedpref",
}
# The attribute of the manifest, and the parts that its file must have. A part that is missing
# takes everything.
RULES = {
    "fullBackupContent": ("full-backup-content",),
    "dataExtractionRules": ("cloud-backup", "device-transfer"),
}

ELEMENT = re.compile(r"^( *)E: (\S+) \(line=\d+\)$")
ATTRIBUTE = re.compile(r'^ *A: (?:\S*[:/])?(\w+)(?:\(0x[0-9a-f]+\))?=(?:"([^"]*)"|(\S+))')


def elements(tree: str) -> Iterator[tuple[tuple[str, ...], dict[str, str]]]:
    """Each element of what `aapt2 dump xmltree` prints: the names down to it, and what it says."""
    above: list[tuple[int, str]] = []
    says: dict[str, str] | None = None
    for line in tree.splitlines():
        if found := ELEMENT.match(line):
            if says is not None:
                yield tuple(name for _, name in above), says
            depth = len(found[1])
            above = [(d, name) for d, name in above if d < depth] + [(depth, found[2])]
            says = {}
        elif says is not None and (found := ATTRIBUTE.match(line)):
            says[found[1]] = found[2] if found[2] is not None else found[3]
    if says is not None:
        yield tuple(name for _, name in above), says


def problems(dump: Callable[..., str]) -> list[str]:
    """What is wrong. `dump` runs `aapt2 dump` on the built app and gives what it prints."""
    applications = [
        says
        for names, says in elements(dump("xmltree", "--file", "AndroidManifest.xml"))
        if names == ("manifest", "application")
    ]
    if len(applications) != 1:
        return [f"the manifest has {len(applications)} applications"]
    application = applications[0]
    found = []
    if application.get("allowBackup") != "false":
        found.append("allowBackup is not false")
    files = dict(
        re.findall(r"resource (0x[0-9a-f]+) \S+\n +\(\) \(file\) (\S+)", dump("resources"))
    )
    for attribute, parts in RULES.items():
        file = files.get(application.get(attribute, "").removeprefix("@"))
        if file is None:
            found.append(f"{attribute} names no file")
            continue
        rules = list(elements(dump("xmltree", "--file", file)))
        for part in parts:
            inside = [(names[-1], says) for names, says in rules if part in names[:-1]]
            kept_out = {
                says.get("domain")
                for name, says in inside
                if name == "exclude" and says.get("path") == "."
            }
            if missing := PLACES - kept_out:
                found.append(f"{attribute}, {part}: not excluded: {', '.join(sorted(missing))}")
            if any(name == "include" for name, _ in inside):
                found.append(f"{attribute}, {part}: something is included")
    return found
