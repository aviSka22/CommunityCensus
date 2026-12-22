"""The API on the team's own key, and the scripts that look after that key."""

import asyncio
import base64
import hashlib
import http.client
import os
import shutil
import socket
import ssl
import subprocess
import sys
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

import pytest

from app.tls import ServerCertificate, UnusableCertificateError
from tests.conftest import STARTING_ENVIRONMENT, LogCapture
from tests.databases import CensusDatabase

SERVER_FOLDER = Path(__file__).resolve().parents[2]
SCRIPTS = SERVER_FOLDER.parent / "ops" / "tls"
NAME = "api.example.org"


def run(*command: str | Path, given: str | None = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(  # noqa: S603  # The words are written in this file.
        [str(word) for word in command],
        input=given,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


def sign(folder: Path, key: str, certificate: str, *, days: int = 90, name: str = NAME) -> Path:
    """A certificate over a held key. Signed by the key itself: no authority is needed here."""
    made = run(
        *("openssl", "req", "-x509", "-new", "-key", folder / key, "-days", str(days)),
        *("-subj", f"/CN={name}", "-addext", f"subjectAltName=DNS:{name}"),
        *("-out", folder / certificate),
    )
    assert made.returncode == 0, made.stderr
    return folder / certificate


def sign_past(folder: Path, key: str, certificate: str) -> None:
    """A certificate that has ended. Only this command takes both dates."""
    (folder / "index").touch()
    (folder / "ca.conf").write_text(
        f"[ca]\ndefault_ca=a\n[a]\ndatabase={folder}/index\nnew_certs_dir={folder}\n"
        "default_md=sha256\npolicy=p\nx509_extensions=e\nrand_serial=yes\n[p]\n"
        f"commonName=supplied\n[e]\nsubjectAltName=DNS:{NAME}\n",
        "utf-8",
    )
    request = run(
        *("openssl", "req", "-new", "-key", folder / key, "-subj", f"/CN={NAME}"),
        *("-out", folder / "past.csr"),
    )
    assert request.returncode == 0, request.stderr
    made = run(
        *("openssl", "ca", "-batch", "-selfsign", "-notext", "-config", folder / "ca.conf"),
        *("-keyfile", folder / key, "-in", folder / "past.csr", "-out", folder / certificate),
        *("-startdate", "20200101000000Z", "-enddate", "20200201000000Z"),
    )
    assert made.returncode == 0, made.stderr


@pytest.fixture(scope="module")
def held(tmp_path_factory: pytest.TempPathFactory) -> tuple[Path, dict[str, str]]:
    """What ``make-keys`` made, and the two hashes it printed."""
    folder = tmp_path_factory.mktemp("tls")
    made = run(SCRIPTS / "make-keys", folder)
    assert made.returncode == 0, made.stderr
    hashes = dict(line.split() for line in made.stdout.splitlines())
    sign(folder, "key.pem", "first.pem")
    sign(folder, "key.pem", "renewed.pem", days=91)
    sign(folder, "spare-key.pem", "other-key.pem")
    return folder, hashes


def served(port: int, trusted: Path) -> tuple[bytes, str]:
    """The certificate that the server shows, and the hash of its public key."""
    context = ssl.create_default_context(cafile=trusted)
    with (
        socket.create_connection(("127.0.0.1", port), timeout=5) as plain,
        context.wrap_socket(plain, server_hostname=NAME) as connection,
    ):
        shown = connection.getpeercert(binary_form=True)
    assert shown is not None
    pem = ssl.DER_cert_to_PEM_cert(shown)
    public = run("openssl", "x509", "-noout", "-pubkey", given=pem).stdout
    raw = base64.b64decode("".join(public.splitlines()[1:-1]))
    return shown, base64.b64encode(hashlib.sha256(raw).digest()).decode()


def test_the_keys_are_two_and_are_never_replaced(held: tuple[Path, dict[str, str]]) -> None:
    folder, hashes = held
    assert set(hashes) == {"key", "spare-key"}
    assert len(set(hashes.values())) == 2
    assert all(len(base64.b64decode(value)) == 32 for value in hashes.values())
    for name in ("key.pem", "spare-key.pem"):
        assert (folder / name).stat().st_mode & 0o077 == 0
    before = (folder / "key.pem").read_bytes()
    assert run(SCRIPTS / "make-keys", folder).returncode == 1
    assert (folder / "key.pem").read_bytes() == before


def test_a_renewed_certificate_keeps_the_hash(held: tuple[Path, dict[str, str]]) -> None:
    folder, hashes = held
    for certificate in ("first.pem", "renewed.pem"):
        checked = run(SCRIPTS / "renew-check", folder / "key.pem", folder / certificate, NAME)
        assert checked.returncode == 0, checked.stderr
        assert checked.stdout.strip() == f"same key {hashes['key']}"


def test_a_wrong_certificate_is_refused(held: tuple[Path, dict[str, str]]) -> None:
    folder, _ = held
    sign(folder, "key.pem", "other-name.pem", name="elsewhere.example.org")
    sign_past(folder, "key.pem", "ended.pem")
    for certificate, reason in (
        ("other-key.pem", "over another key"),
        ("other-name.pem", "does not name"),
        ("ended.pem", "not valid today"),
    ):
        checked = run(SCRIPTS / "renew-check", folder / "key.pem", folder / certificate, NAME)
        assert checked.returncode == 1
        assert reason in checked.stderr


@contextmanager
def api(database: CensusDatabase, folder: Path) -> Iterator[int]:
    """The real program over TLS."""
    with socket.socket() as chosen:
        chosen.bind(("127.0.0.1", 0))
        port: int = chosen.getsockname()[1]
    environ = {
        **{name: os.environ[name] for name in ("PATH", "HOME") if name in os.environ},
        **STARTING_ENVIRONMENT,
        "DATABASE_URL_APP": database.app,
        "API_PORT": str(port),
        "TLS_KEY_FILE": str(folder / "key.pem"),
        "TLS_CERT_FILE": str(folder / "first.pem"),
    }
    with subprocess.Popen(
        [sys.executable, "-m", "app"], cwd=SERVER_FOLDER, env=environ, stdout=subprocess.PIPE
    ) as program:
        try:
            for _ in range(200):
                with socket.socket() as probe:
                    if probe.connect_ex(("127.0.0.1", port)) == 0:
                        break
                time.sleep(0.05)
            yield port
        finally:
            program.terminate()
            program.communicate(timeout=10)


def test_the_api_serves_tls_on_the_key_and_nothing_plain(
    database: CensusDatabase, held: tuple[Path, dict[str, str]]
) -> None:
    folder, hashes = held
    with api(database, folder) as port:
        assert served(port, folder / "first.pem")[1] == hashes["key"]
        plain = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        plain.request("GET", "/v1/health/live")
        with pytest.raises((http.client.HTTPException, ConnectionError)):
            plain.getresponse()
        plain.close()


@pytest.mark.parametrize("environment", ["test", "live"])
def test_the_api_does_not_start_without_a_key(database: CensusDatabase, environment: str) -> None:
    stopped = subprocess.run(
        [sys.executable, "-m", "app"],
        cwd=SERVER_FOLDER,
        env={
            **STARTING_ENVIRONMENT,
            "ENVIRONMENT": environment,
            "DATABASE_URL_APP": database.app,
        },
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    # A test database answers before it has stored, which live refuses before it looks further.
    reason = "synchronous_commit" if environment == "live" else "TLS_KEY_FILE is missing"
    assert stopped.returncode == 2
    assert reason in stopped.stderr


def test_two_files_that_do_not_belong_together_are_refused(
    held: tuple[Path, dict[str, str]],
) -> None:
    folder, _ = held
    for certificate in ("other-key.pem", "not-there.pem"):
        with pytest.raises(UnusableCertificateError):
            ServerCertificate(folder / "key.pem", folder / certificate)


def test_a_renewed_certificate_is_taken_up_and_a_bad_one_is_not(
    held: tuple[Path, dict[str, str]], tmp_path: Path, log_capture: LogCapture
) -> None:
    folder, hashes = held
    in_use = tmp_path / "certificate.pem"
    shutil.copy(folder / "first.pem", in_use)
    certificate = ServerCertificate(folder / "key.pem", in_use)

    async def scenario() -> None:
        async def answer(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
            writer.close()

        server = await asyncio.start_server(answer, "127.0.0.1", 0, ssl=certificate.context)
        following = asyncio.create_task(certificate.follow(every=0.02))
        port = server.sockets[0].getsockname()[1]

        async def shown(trusted: str) -> bytes:
            seen, key_hash = await asyncio.to_thread(served, port, folder / trusted)
            assert key_hash == hashes["key"]
            return seen

        async def put(name: str, event: str) -> None:
            """As a renewal does it: write beside, then rename."""
            before = log_capture.text.count(event)
            shutil.copy(folder / name, tmp_path / "new")
            (tmp_path / "new").rename(in_use)
            for _ in range(1000):
                if log_capture.text.count(event) > before:
                    return
                await asyncio.sleep(0.01)
            pytest.fail(f"{event} did not happen")

        first = await shown("first.pem")
        await put("renewed.pem", "certificate_taken_up")
        renewed = await shown("renewed.pem")
        assert renewed != first
        await put("other-key.pem", "certificate_not_usable")
        assert await shown("renewed.pem") == renewed
        in_use.unlink()
        await asyncio.sleep(0.1)
        assert await shown("renewed.pem") == renewed
        following.cancel()
        server.close()

    asyncio.run(scenario())
