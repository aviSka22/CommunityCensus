"""The providers: what MSG91 is asked, and the stand-in with its reader."""

import json
import re
import subprocess
import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import pytest
from pydantic import SecretStr

from app.core.config import ConfigurationError, load_settings
from app.modules.signin.sms import SmsNotSentError, make_sms_provider, otp_message
from app.modules.signin.sms.msg91 import Msg91
from app.modules.signin.sms.standin import Standin
from tests.conftest import STARTING_ENVIRONMENT, LogCapture, system_environment

MOBILE, CODE = "0912345678", "739164"
ROOT = Path(__file__).resolve().parents[3]
AUTH_KEY = "synthetic-auth-key"


class FakeMsg91(BaseHTTPRequestHandler):
    asked: list[dict[str, Any]]
    answer: tuple[int, bytes]
    holds_back = False
    waits: threading.Event

    def do_POST(self) -> None:
        body = self.rfile.read(int(self.headers["Content-Length"]))
        self.asked.append(
            {
                "path": self.path,
                "authkey": self.headers["authkey"],
                "type": self.headers["Content-Type"],
                "body": json.loads(body),
            }
        )
        if self.holds_back:
            self.waits.wait()
            return
        status, said = self.answer
        self.send_response(status)
        self.send_header("Content-Length", str(len(said)))
        self.end_headers()
        self.wfile.write(said)

    def log_message(self, *_said: object) -> None:
        pass


@pytest.fixture
def fake() -> Iterator[type[FakeMsg91]]:
    class Fake(FakeMsg91):
        asked: list[dict[str, Any]] = []  # noqa: RUF012
        answer = (200, b'{"type": "success", "message": "synthetic-request-id"}')
        waits = threading.Event()

    server = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    Fake.server_address = f"http://127.0.0.1:{server.server_port}/api/v5/flow"  # type: ignore[attr-defined]
    yield Fake
    Fake.waits.set()
    server.shutdown()
    server.server_close()


def provider(fake: type[FakeMsg91], **rest: float) -> Msg91:
    templates = {"kn": "template-kn", "en": "template-en"}
    address = fake.server_address  # type: ignore[attr-defined]
    return Msg91(SecretStr(AUTH_KEY), templates, address, **rest)  # type: ignore[arg-type]


@pytest.mark.parametrize("language", ["kn", "en"])
def test_what_msg91_is_asked(fake: type[FakeMsg91], language: Any) -> None:  # noqa: ANN401
    given = provider(fake).send(MOBILE, otp_message(language, CODE, None))
    assert given == "synthetic-request-id"
    assert fake.asked == [
        {
            # Neither the number nor the key stands in the address.
            "path": "/api/v5/flow",
            "authkey": AUTH_KEY,
            "type": "application/json",
            "body": {
                "template_id": f"template-{language}",
                "short_url": "0",
                "recipients": [{"mobiles": f"91{MOBILE}", "code": CODE}],
            },
        }
    ]


@pytest.mark.parametrize(
    "answer",
    [
        (200, b'{"type": "error", "message": "0912345678 is not valid"}'),
        (401, b'{"type": "error", "message": "Invalid authkey"}'),
        (500, b"down"),
        (200, b"not json"),
        (200, b"[]"),
        (302, b""),
    ],
)
def test_msg91_refuses(
    fake: type[FakeMsg91], log_capture: LogCapture, answer: tuple[int, bytes]
) -> None:
    fake.answer = answer
    with pytest.raises(SmsNotSentError) as refused:
        provider(fake).send(MOBILE, otp_message("en", CODE, None))
    assert refused.value.reason == "provider_refused"
    assert len(fake.asked) == 1
    for hidden in (MOBILE, CODE, AUTH_KEY):
        assert hidden not in log_capture.text
        assert hidden not in str(refused.value)


def test_msg91_does_not_answer_in_time(fake: type[FakeMsg91]) -> None:
    fake.holds_back = True
    with pytest.raises(SmsNotSentError) as refused:
        provider(fake, seconds=0.2).send(MOBILE, otp_message("en", CODE, None))
    assert refused.value.reason == "provider_out_of_reach"
    assert len(fake.asked) == 1


def test_msg91_is_not_there() -> None:
    nowhere = Msg91(SecretStr(AUTH_KEY), {"kn": "a", "en": "b"}, "http://127.0.0.1:1/api/v5/flow")
    with pytest.raises(SmsNotSentError) as refused:
        nowhere.send(MOBILE, otp_message("en", CODE, None))
    assert refused.value.reason == "provider_out_of_reach"


def test_the_words_of_the_sms() -> None:
    assert otp_message("en", CODE, None).text == (
        f"{CODE} is your Community Census sign-in code. Do not share it."
    )
    in_kannada = otp_message("kn", CODE, "Ab3+/xyz123").text.splitlines()
    assert CODE in in_kannada[0]
    assert re.search("[\u0c80-\u0cff]", in_kannada[0])
    assert in_kannada[1:] == ["Ab3+/xyz123"]
    assert CODE not in repr(otp_message("kn", CODE, None))


def test_the_settings_choose_the_provider(tmp_path: Path) -> None:
    assert make_sms_provider(load_settings(STARTING_ENVIRONMENT)).name == "msg91"
    standin = {"OTP_PROVIDER": "standin", "OTP_STANDIN_OUTBOX_DIR": str(tmp_path)}
    made = make_sms_provider(load_settings({**STARTING_ENVIRONMENT, **standin}))
    assert made.name == "standin"


@pytest.mark.parametrize(
    ("given", "problem"),
    [
        ({"OTP_PROVIDER": "standin"}, "OTP_PROVIDER may not be standin on live"),
        ({"OTP_STANDIN_OUTBOX_DIR": "/outbox"}, "OTP_STANDIN_OUTBOX_DIR is not for live"),
    ],
)
def test_live_starts_with_no_stand_in(given: dict[str, str], problem: str) -> None:
    live = {**STARTING_ENVIRONMENT, "ENVIRONMENT": "live"}
    load_settings(live)
    with pytest.raises(ConfigurationError, match=problem):
        load_settings({**live, **given})


def test_each_provider_needs_its_settings() -> None:
    for name in ("MSG91_AUTH_KEY", "MSG91_TEMPLATE_KN", "MSG91_TEMPLATE_EN"):
        with pytest.raises(ConfigurationError, match=f"{name} is missing"):
            load_settings({**STARTING_ENVIRONMENT, name: ""})
    with pytest.raises(ConfigurationError, match="OTP_STANDIN_OUTBOX_DIR is missing"):
        load_settings({**STARTING_ENVIRONMENT, "OTP_PROVIDER": "standin"})


def peek(outbox: Path, mobile: str, environment: str = "test") -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [ROOT / "tools/ops/otp-peek", "--mobile", mobile],
        env={
            **system_environment(),
            "ENVIRONMENT": environment,
            "IDENTIFIER_HASH_KEY": STARTING_ENVIRONMENT["IDENTIFIER_HASH_KEY"],
            "OTP_STANDIN_OUTBOX_DIR": str(outbox),
        },
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )


def test_the_stand_in_and_its_reader(tmp_path: Path) -> None:
    standin = Standin(tmp_path, SecretStr(STARTING_ENVIRONMENT["IDENTIFIER_HASH_KEY"]))
    standin.send(MOBILE, otp_message("kn", "111111", None))
    standin.send(MOBILE, otp_message("en", CODE, None))
    standin.send("0987654321", otp_message("en", "222222", None))
    # Its folder names nobody.
    assert not any(MOBILE in path.name for path in tmp_path.iterdir())
    assert len(list(tmp_path.iterdir())) == 2
    read = peek(tmp_path, MOBILE)
    # The code alone, because a script takes what stands there.
    assert (read.returncode, read.stdout, read.stderr) == (0, f"{CODE}\n", "")
    nobody = peek(tmp_path, "0900000000")
    assert (nobody.returncode, nobody.stdout) == (1, "")


def test_the_reader_refuses_on_live(tmp_path: Path) -> None:
    Standin(tmp_path, SecretStr(STARTING_ENVIRONMENT["IDENTIFIER_HASH_KEY"])).send(
        MOBILE, otp_message("en", CODE, None)
    )
    refused = peek(tmp_path, MOBILE, "live")
    assert (refused.returncode, refused.stdout) == (2, "")
    assert "OTP_STANDIN_OUTBOX_DIR is not for live" in refused.stderr


def test_a_stand_in_without_its_folder(tmp_path: Path) -> None:
    gone = Standin(tmp_path / "gone", SecretStr("x" * 32))
    with pytest.raises(SmsNotSentError):
        gone.send(MOBILE, otp_message("en", CODE, None))
