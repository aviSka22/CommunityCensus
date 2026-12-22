"""From a blank server to a running system by one script (PA-50). In order, on one machine."""

import http.client
import socket
import ssl
import threading
import time
from pathlib import Path

import psycopg
import pytest

from tests.blank.conftest import (
    CERTIFICATE_DAYS,
    DATABASE,
    NAME,
    PORT,
    Server,
    as_seen_there,
    run,
)
from tests.stack_settings import FOLDER, from_host

pytestmark = pytest.mark.xdist_group("blank")

PROVISION = ("/opt/communitycensus/ops/deploy/provision", "test")


def admin_address() -> str:
    return as_seen_there((FOLDER / "admin.env").read_text().strip().split("=", 1)[1])


def smoke(authority: Path) -> str:
    return run("ops/smoke/run", NAME, "--connect", f"127.0.0.1:{PORT}",
               "--authority", str(authority / "root.crt"))  # fmt: skip


def fingerprint(server: Server) -> str:
    """Every file, container, image, package and unit that a second run could change."""
    return server.shell("""
        find /etc /opt/communitycensus /var/lib/communitycensus -type f ! -name mtab \
          -printf '%p %m %u %g %T@\\n' | sort
        find /etc /opt/communitycensus /var/lib/communitycensus -type f ! -name mtab -print0 \
          | sort -z | xargs -0 sha256sum
        docker ps --all --no-trunc --format '{{.ID}} {{.Image}} {{.Names}} {{.CreatedAt}}' | sort
        docker images --all --no-trunc --format '{{.ID}} {{.Repository}}:{{.Tag}}' | sort
        dpkg-query --show; systemctl list-unit-files --no-legend 'communitycensus*'
    """)


def test_one_run_takes_a_blank_server_to_a_running_system(server: Server, authority: Path) -> None:
    said = server.run(*PROVISION, DATABASE_URL_ADMIN=admin_address())
    assert "deploy: in service" in said
    assert "ok    connections" in said
    assert "ok    plain" in smoke(authority)
    with psycopg.connect(from_host()["DATABASE_URL_ADMIN"], dbname=DATABASE) as admin:
        assert admin.execute("SELECT count(*) FROM ledger_head").fetchone() == (1,)
    names = server.run("docker", "ps", "--format", "{{.Names}}").split()
    assert sorted(names) == ["communitycensus-api-1", "communitycensus-worker-1"]
    assert "communitycensus-renew.timer" in server.run("systemctl", "list-timers", "--no-pager")
    # The admin account was used and is nowhere: not in a file, and not in a container.
    word = admin_address().split("@")[0].rsplit(":", 1)[1]
    kept = 'grep -rlF -- "$WORD" /etc /opt/communitycensus/ops /var/lib/communitycensus || true'
    assert server.run("bash", "-c", kept, WORD=word) == ""
    assert word not in server.run("docker", "inspect", *names)


def test_a_second_run_changes_nothing(server: Server, authority: Path) -> None:
    before = fingerprint(server)
    said = server.run(*PROVISION)
    assert "provision: done, 0 changes" in said
    assert "ok    connections" in said
    assert fingerprint(server) == before
    smoke(authority)


@pytest.mark.parametrize(
    ("file", "name"),
    [("server.env", "IDENTIFIER_HASH_KEY"), ("release.env", "DATABASE_URL_RELEASE"),
     ("host.env", "ACME_CONTACT")],
)  # fmt: skip
def test_a_missing_name_stops_it_before_the_migration(
    server: Server, authority: Path, file: str, name: str
) -> None:
    path = f"/etc/communitycensus/{file}"
    server.shell(f"cp -p {path} /root/kept && sed -i 's/^{name}=.*/{name}=/' {path}")
    try:
        said = server.run(*PROVISION, fails=True)
        assert "provision: STOPPED" in said
        assert f"{name} is missing" in said
        assert "The database is at revision" not in said
    finally:
        server.shell(f"mv /root/kept {path}")
    smoke(authority)


def test_a_missing_file_is_made_from_the_example_and_its_names_are_asked_for(
    server: Server, authority: Path
) -> None:
    server.shell("mv /etc/communitycensus/host.env /root/kept")
    try:
        said = server.run(*PROVISION, fails=True)
        for name in ("PUBLIC_NAME", "ACME_DIRECTORY", "ACME_CONTACT"):
            assert f"{name} is missing in host.env" in said
        made = server.shell("cd /etc/communitycensus && stat -c '%a %U' host.env && cat host.env")
        assert made.startswith("600 root\n")
        assert [line for line in made.splitlines()[1:] if line and not line.startswith("#")] == [
            "PUBLIC_NAME=", "ACME_DIRECTORY=", "ACME_CONTACT=",
        ]  # fmt: skip
    finally:
        server.shell("mv /root/kept /etc/communitycensus/host.env")
    smoke(authority)


class Caller(threading.Thread):
    """Asks without a pause, each time over a new connection, as many phones would."""

    def __init__(self, authority: Path) -> None:
        super().__init__()
        self._trust = ssl.create_default_context(cafile=str(authority / "root.crt"))
        self.stop = threading.Event()
        self.serials: list[str] = []
        self.failures: list[str] = []

    def run(self) -> None:
        while not self.stop.is_set():
            try:
                self.serials.append(self._ask())
            except (OSError, http.client.HTTPException) as error:
                self.failures.append(repr(error))
            self.stop.wait(0.02)

    def _ask(self) -> str:
        with (
            socket.create_connection(("127.0.0.1", PORT), timeout=5) as plain,
            self._trust.wrap_socket(plain, server_hostname=NAME) as secure,
        ):
            certificate = secure.getpeercert()
            assert certificate is not None
            connection = http.client.HTTPConnection(NAME)
            connection.sock = secure
            connection.request("GET", "/v1/health/live", headers={"Connection": "close"})
            answer = connection.getresponse()
            answer.read()
            if answer.status != http.HTTPStatus.OK:
                raise http.client.HTTPException(answer.status)
            return str(certificate["serialNumber"])


def test_the_timer_renews_on_the_same_key_and_no_request_fails(
    server: Server, authority: Path, tmp_path: Path
) -> None:
    def served_key() -> str:
        served = tmp_path / "served.pem"
        served.write_text(ssl.get_server_certificate(("127.0.0.1", PORT)))
        return run("ops/tls/key-hash", str(served)).strip()

    left = ["openssl", "x509", "-in", "/etc/communitycensus/tls/certificate.pem", "-checkend"]
    server.run(*left, str((CERTIFICATE_DAYS - 1) * 24 * 3600))
    server.run(*left, str((CERTIFICATE_DAYS + 1) * 24 * 3600), fails=True)

    before = served_key()
    caller = Caller(authority)
    caller.start()
    try:
        server.run("systemctl", "start", "communitycensus-renew.service")
        until = time.monotonic() + 30
        while len(set(caller.serials)) < 2 and time.monotonic() < until:
            time.sleep(0.2)
        time.sleep(1)
    finally:
        caller.stop.set()
        caller.join(10)
    assert len(set(caller.serials)) == 2, "the server still serves the old certificate"
    assert caller.failures == []
    assert len(caller.serials) > 100
    assert served_key() == before
    held = (FOLDER / "tls-hashes").read_text().split()
    assert before == held[1]
    # Nothing listens on port 80 any more.
    assert ":80 " not in server.shell("ss --listening --tcp --numeric || true")
    smoke(authority)
