"""Make a key pair for receipts: ``tools/keys/receipt-keypair``."""

import argparse
import base64
import json
import os
import sys
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from app.core.receipt_key import key_id_of, public_half

_REFUSED = 2


def write_new_key(file: Path) -> dict[str, str]:
    """The private half into a new file, readable by its owner only. Gives the public half."""
    key = Ed25519PrivateKey.generate()
    with os.fdopen(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as made:
        made.write(base64.b64encode(key.private_bytes_raw()) + b"\n")
    public = public_half(key)
    return {"key_id": key_id_of(public), "public_key": base64.b64encode(public).decode("ascii")}


def main() -> int:
    options = argparse.ArgumentParser(prog="tools/keys/receipt-keypair")
    options.add_argument("file", type=Path, help="where the private half goes; it may not exist")
    file: Path = options.parse_args().file
    try:
        public = write_new_key(file)
    except OSError as error:
        sys.stderr.write(f"No key was made: {file}: {error.strerror}\n")
        return _REFUSED
    sys.stdout.write(f"{json.dumps(public)}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
