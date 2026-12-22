"""The four commands of this folder. Each has a file of its name, which says what it does."""

import argparse
import sys
from pathlib import Path

from tools.i18n import review
from tools.i18n.texts import problems, read_texts


def check(_: argparse.Namespace) -> int:
    """Fail when a text is wrong."""
    wrong = problems()
    print("\n".join(wrong) or f"{len(read_texts())} texts, nothing wrong", file=sys.stderr)
    return 1 if wrong else 0


def export_review(options: argparse.Namespace) -> int:
    """Write the sheet for the native reader."""
    texts = read_texts()
    pictures = review.pictures_by_key(options.pictures)
    review.write_sheet(options.sheet, texts, review.read_review(), pictures)
    print(f"{len(texts)} rows in {options.sheet}", file=sys.stderr)
    return 0


def mark_reviewed(options: argparse.Namespace) -> int:
    """Take over what the reader set to "reviewed"."""
    texts = read_texts()
    taken, refused = review.reviewed_rows(options.sheet, texts)
    review.write_review({**review.read_review(), **taken}, texts)
    print("\n".join([f"{len(taken)} marked, {len(refused)} refused", *refused]), file=sys.stderr)
    return 1 if refused else 0


def report(_: argparse.Namespace) -> int:
    """Print how much awaits review."""
    print(review.report(read_texts(), review.read_review()))
    return 0


def main() -> int:
    """Run the command that is named first."""
    options = argparse.ArgumentParser(prog="tools/i18n")
    commands = options.add_subparsers(required=True)
    commands.add_parser("check").set_defaults(run=check)
    commands.add_parser("report").set_defaults(run=report)
    export = commands.add_parser("export-review")
    export.add_argument("sheet", type=Path)
    export.add_argument("--pictures", type=Path, help="the keys.json of the screenshot harness")
    export.set_defaults(run=export_review)
    mark = commands.add_parser("mark-reviewed")
    mark.add_argument("sheet", type=Path)
    mark.set_defaults(run=mark_reviewed)
    chosen = options.parse_args()
    code: int = chosen.run(chosen)
    return code


if __name__ == "__main__":
    sys.exit(main())
