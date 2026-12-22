"""A blank Ubuntu server beside the stack, and a certificate authority of our own.

The stack's database and store stand in for the provider's (PA-50).
"""

import json
import re
import ssl
import subprocess
import time
import urllib.request
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import psycopg
import pytest

from tests.stack_settings import FOLDER, container, from_host

ROOT = Path(__file__).parents[3]
NAME = "api.example.org"
NETWORK = "census-stack_default"
PORT = 55445
DATABASE = "blank"
# Under the 30 days at which the timer renews, so that every certificate is due at once.
CERTIFICATE_DAYS = 10


def run(*words: str, fails: bool = False) -> str:
    done = subprocess.run(
        words, check=False, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
    )
    # Not the whole result: its arguments can hold a throwaway secret, and this goes to a log.
    failed = done.returncode != 0
    assert failed == fails, done.stdout
    return done.stdout


@dataclass(frozen=True)
class Server:
    """A machine that only its container's name stands for."""

    name: str

    def run(self, *words: str, fails: bool = False, **environment: str) -> str:
        given = [word for pair in environment.items() for word in ("--env", "=".join(pair))]
        return run("docker", "exec", *given, self.name, *words, fails=fails)

    def shell(self, line: str) -> str:
        return self.run("bash", "-euo", "pipefail", "-c", line)

    def copy_in(self, file: Path, to: str) -> None:
        run("docker", "cp", "--quiet", str(file), f"{self.name}:{to}")


@pytest.fixture(scope="module")
def authority(tmp_path_factory: pytest.TempPathFactory) -> Iterator[Path]:
    """Pebble, the test server of the ACME protocol. Gives the folder with what to trust."""
    folder = tmp_path_factory.mktemp("authority")
    run(
        "openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
        "-nodes", "-days", "2", "-subj", "/CN=acme", "-addext", "subjectAltName=DNS:acme",
        "-keyout", str(folder / "acme.key"), "-out", str(folder / "acme.crt"),
    )  # fmt: skip
    (folder / "acme.key").chmod(0o644)
    settings = {
        "listenAddress": "0.0.0.0:14000", "managementListenAddress": "0.0.0.0:15000",
        "certificate": "/authority/acme.crt", "privateKey": "/authority/acme.key",
        "httpPort": 80, "tlsPort": 443,
        "profiles": {
            "default": {
                "description": "synthetic", "validityPeriod": CERTIFICATE_DAYS * 24 * 3600,
            },
        },
    }  # fmt: skip
    (folder / "pebble.json").write_text(json.dumps({"pebble": settings}))
    program = run("tools/dev/fetch-tool", "pebble").strip()
    base = re.findall(
        r"^FROM (\S+)", (Path(__file__).parent / "Dockerfile").read_text(), re.MULTILINE
    )[0]
    run(
        "docker", "run", "--detach", "--name", "census-acme", "--network", NETWORK,
        "--network-alias", "acme", "--publish", "127.0.0.1::15000",
        "--env", "PEBBLE_VA_NOSLEEP=1", "--env", "PEBBLE_WFE_NONCEREJECT=0",
        "--volume", f"{program}:/pebble:ro", "--volume", f"{folder}:/authority:ro",
        base, "/pebble", "-config", "/authority/pebble.json",
    )  # fmt: skip
    try:
        port = run("docker", "port", "census-acme", "15000").rsplit(":", 1)[1].strip()
        (folder / "root.crt").write_bytes(root_certificate(folder / "acme.crt", port))
        yield folder
    finally:
        run("docker", "rm", "--force", "census-acme")


def root_certificate(trusted: Path, port: str) -> bytes:
    context = ssl.create_default_context(cafile=str(trusted))
    context.check_hostname = False  # It is asked by its address here, and by its name there.
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=context)
    )
    for _ in range(50):
        try:
            with opener.open(f"https://127.0.0.1:{port}/roots/0") as answer:
                certificate: bytes = answer.read()
                return certificate
        except OSError:
            time.sleep(0.2)
    pytest.fail("the certificate authority does not answer")


@pytest.fixture(scope="module")
def blank_database() -> Iterator[None]:
    """Empty, on the stack's server, as a provider hands it over."""
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"], autocommit=True) as admin:
        admin.execute(f"CREATE DATABASE {DATABASE}")
        yield
        admin.execute(f"DROP DATABASE {DATABASE} WITH (FORCE)")


@pytest.fixture(scope="module")
def server(
    authority: Path, blank_database: None, tmp_path_factory: pytest.TempPathFactory
) -> Iterator[Server]:
    """Blank, with the package unpacked and the settings filled in, as the checklist says."""
    folder = tmp_path_factory.mktemp("server")
    package = folder / "package.tar"
    run("ops/image/build", "--package", str(package))
    run("docker", "build", "--quiet", "--provenance=false", "--tag", "census-blank",
        "server/tests/blank")  # fmt: skip
    machine = Server("census-blank")
    run(
        "docker", "run", "--detach", "--name", machine.name, "--privileged",
        "--cgroupns", "private", "--tmpfs", "/run", "--tmpfs", "/run/lock",
        "--network", NETWORK, "--network-alias", NAME, "--publish", f"127.0.0.1:{PORT}:443",
        "census-blank",
    )  # fmt: skip
    try:
        wait_until_booted(machine)
        for name in ("acme.crt", "root.crt"):
            machine.copy_in(authority / name, f"/usr/local/share/ca-certificates/{name}")
        machine.run("update-ca-certificates")
        machine.copy_in(package, "/root/package.tar")
        machine.shell(
            "mkdir -p /opt/communitycensus /etc/communitycensus/tls"
            " && tar -xf /root/package.tar -C /opt/communitycensus"
        )
        fill_in(machine, folder)
        yield machine
    finally:
        run("docker", "rm", "--force", "--volumes", machine.name)


def wait_until_booted(machine: Server) -> None:
    """Parts of the blank system have no place in a container, so it may end up "degraded"."""
    asked = ["docker", "exec", machine.name, "systemctl", "is-system-running", "--wait"]
    said = ""
    for _ in range(100):
        said = subprocess.run(asked, check=False, capture_output=True, text=True).stdout.strip()
        if said in {"running", "degraded"}:
            return
        time.sleep(0.2)
    pytest.fail(f"the blank server did not start: {said}")


def as_seen_there(settings: str) -> str:
    """The stack's settings for another database, by address: its names end at its network."""
    path = f'{{{{(index .NetworkSettings.Networks "{NETWORK}").IPAddress}}}}'
    for service, port in (("db", 5432), ("store", 7070)):
        address = run("docker", "inspect", "--format", path, container(service)).strip()
        settings = settings.replace(f"{service}:{port}", f"{address}:{port}")
    return settings.replace(":5432/census", f":5432/{DATABASE}")


def fill_in(machine: Server, folder: Path) -> None:
    for name in ("server.env", "release.env"):
        (folder / name).write_text(as_seen_there((FOLDER / name).read_text()))
    (folder / "host.env").write_text(
        f"PUBLIC_NAME={NAME}\nACME_DIRECTORY=https://acme:14000/dir\n"
        "ACME_CONTACT=synthetic@example.org\n"
    )
    for name in ("server.env", "release.env", "host.env"):
        machine.copy_in(folder / name, f"/etc/communitycensus/{name}")
    machine.copy_in(FOLDER / "tls/key.pem", "/etc/communitycensus/tls/key.pem")
