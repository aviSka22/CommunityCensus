"""``python -m app.core.ops <command>``."""

import sys

from app.core.ops.cli import main

if __name__ == "__main__":
    sys.exit(main())
