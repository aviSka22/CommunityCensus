"""Prints the newest code that the stand-in holds for a number: ``tools/ops/otp-peek``."""

import argparse
import os
import re
import sys

from app.core.config import ConfigurationError, StandinSettings, load
from app.modules.signin.sms.standin import Standin

_CODE = re.compile(r"\b[0-9]{6}\b")
_FAILED = 1
_REFUSED = 2


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/ops/otp-peek")
    options.add_argument("--mobile", required=True, help="the ten digits of the number")
    asked = options.parse_args()
    try:
        settings = load(StandinSettings, os.environ)
    except ConfigurationError as error:
        sys.stderr.write(f"{error}\n")
        return _REFUSED
    message = Standin(settings.otp_standin_outbox_dir, settings.identifier_hash_key).newest(
        asked.mobile
    )
    code = _CODE.search(message or "")
    if code is None:
        sys.stderr.write("No code was sent to this number.\n")
        return _FAILED
    sys.stdout.write(f"{code[0]}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
