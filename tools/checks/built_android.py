"""What a built Android app says, read with the aapt2 that the pinned bundletool carries."""

import re
import stat
import subprocess
import sys
import tempfile
import zipfile
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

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


def _output(*command: str | Path) -> str:
    return subprocess.run(command, check=True, stdout=subprocess.PIPE, encoding="utf-8").stdout


@contextmanager
def dumping(app: Path) -> Iterator[Callable[..., str]]:
    """Gives what runs `aapt2 dump` on this app and returns what it prints."""
    bundletool = _output(ROOT / "tools/dev/fetch-tool", "bundletool").strip()
    with tempfile.TemporaryDirectory() as folder, zipfile.ZipFile(bundletool) as archive:
        system = "macos" if sys.platform == "darwin" else "linux"
        aapt2 = Path(archive.extract(f"{system}/aapt2", folder))
        aapt2.chmod(stat.S_IRWXU)
        yield lambda what, *more: _output(aapt2, "dump", what, *more, app)
