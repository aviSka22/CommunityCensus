"""The flows of the location and of the two warnings, with a phone and a server that are played."""

import csv
import io
import json
import os
import re
import subprocess
from pathlib import Path

import pytest

from tools.synthetic.place_list import ROOT, place_list

FLOWS = Path(__file__).with_name("location-flows")
E2E = ROOT / "apps/mobile/e2e"
APP = "org.example.app"
CALL = re.compile(
    rf"phone: test .*--debug-output \S+ --env APP_ID={re.escape(APP)}(.*) \S+/e2e/(\S+)"
)

ADB = r"""
echo "adb: $*" >>"$TOLD"
case "$*" in
  "shell dumpsys location")
    # A phone ends its lines like this, and says more than what one app has asked for.
    printf 'gps provider\r\n  1000/com.other +registration\r\n' && sed 's/$/\r/' "$ASKED" ;;
  "shell pm list packages dev.mobile.maestro") printf 'package:%s\r\n' dev.mobile.maestro{,.test} ;;
esac
"""
# Around every run of Maestro (tools/phone/maestro): the phone has its helper, and it is stopped.
HELPER = (
    "adb: shell pm list packages dev.mobile.maestro",
    "adb: shell am force-stop dev.mobile.maestro",
)
# What the phone writes down while the app looks for its place.
MAESTRO = r"""
echo "phone: $*" >>"$TOLD"
line="$(wc -l <"$ASKED") 1002/com.google WorkSource{10190 org.example.app}"
for flow in $LOOKS; do [[ "$*" != *"/$flow.yaml" ]] || echo "$line" >>"$ASKED"; done
"""
JOB_SERVER = r"""
echo "server: $1 ${*:3}" >>"$TOLD"
case "$1" in
  forms) cat "${*: -1}" >>"$RULES" ;;
  code) echo "10000$3" ;;
esac
"""


class Done:
    """How the tool ended, and what the phone and the server were told, in their order."""

    def __init__(self, folder: Path, done: subprocess.CompletedProcess[str]) -> None:
        self.code = done.returncode
        self.said = done.stderr
        told = [short(line.strip()) for line in (folder / "told").read_text().splitlines()]
        self.told = [line for line in told if line not in HELPER]
        rules = folder / "rules"
        self.rules = rules.read_text().splitlines() if rules.exists() else []
        summary = folder / "summary"
        self.summary = summary.read_text() if summary.exists() else ""


def short(line: str) -> str:
    """Of a call of Maestro: the flow, and the values that it was given."""
    call = CALL.fullmatch(line)
    return f"{call[2]}{call[1].replace(' --env ', ' ')}" if call else line


def run(
    folder: Path, *, looks: str = "location/try", fails_at: str = "nowhere", idle: str = "0"
) -> Done:
    """The flows `looks` are those in which the app asks this phone where it is."""
    for name, does in (("adb", ADB), ("maestro", MAESTRO), ("job-server", JOB_SERVER)):
        program = folder / name
        program.write_text(f'#!/usr/bin/env bash\n{does}\n[[ "$*" != *{fails_at}* ]]\n')
        program.chmod(0o755)
    server = folder / "server"
    server.mkdir()
    (server / "members").write_text("0100000001\n0100000002\n0100000003\n")
    (folder / "asked").touch()
    done = subprocess.run(
        [FLOWS, APP, server, folder / "out"],
        env=os.environ
        | {"JOB_SERVER": str(folder / "job-server"), "MAESTRO": str(folder / "maestro")}
        | {"PATH": f"{folder}:{os.environ['PATH']}", "GITHUB_STEP_SUMMARY": str(folder / "summary")}
        | {name.upper(): str(folder / name) for name in ("told", "asked", "rules")}
        | {"LOOKS": looks, "LOCATION_IDLE_SECONDS": idle},
        capture_output=True,
        text=True,
        check=False,
    )
    return Done(folder, done)


def test_every_flow_of_the_stage_runs_in_the_order_of_the_rules(tmp_path: Path) -> None:
    done = run(tmp_path)
    assert done.code == 0, done.said
    server = tmp_path / "server"
    apply = f"server: forms location-rules apply {server}/location-rules.json"
    dumped = "adb: shell dumpsys location"
    # What is looked up between two flows is told of below.
    assert [line for line in done.told if line != dumped] == [
        "server: start",
        "adb: reverse tcp:8443 tcp:8443",
        "adb: shell cmd location set-location-enabled true",
        "parts/server-answers.yaml",
        "sync/fresh.yaml",
        "parts/ask-for-code.yaml MOBILE=0100000001",
        "server: code 1",
        "parts/enter-code.yaml CODE=100001",
        "location/refused.yaml",
        "location/try.yaml FAMILY=5 COUNT=4",
        "adb: shell cmd location set-location-enabled false",
        "location/try-nothing.yaml FAMILY=7 COUNT=5",
        apply,
        "location/rule-change.yaml RULES=required 1, try 1",
        "location/required.yaml FAMILY=8 COUNT=6",
        "location/other-district.yaml FAMILY=9 COUNT=7",
        "adb: shell cmd location set-location-enabled true",
        "location/elsewhere.yaml FAMILY=3 COUNT=8",
        apply,
        "location/rule-change.yaml RULES=off 2",
        "location/off.yaml FAMILY=10 COUNT=9",
        "duplicates/on-phone.yaml FAMILY=0 HELD=9 COUNT=10 LOCATION=rule_off",
        "duplicates/sent.yaml",
        "parts/sign-in-again.yaml",
        "parts/ask-for-code.yaml MOBILE=0100000002",
        "server: code 2",
        "parts/enter-code.yaml CODE=100002",
        "duplicates/already-counted.yaml FAMILY=0",
        "adb: shell cmd location set-location-enabled true",
        "server: stop",
    ]
    lines = [line for line in done.summary.splitlines() if line.startswith("- ")]
    assert len(lines) == 9
    assert "FAILED" not in done.summary


def test_the_server_gets_rules_that_it_can_take(tmp_path: Path) -> None:
    changed, off = (json.loads(line) for line in run(tmp_path).rules)
    [mysuru] = changed["districts"]
    assert (changed["state"], mysuru["rule"]) == ("try", "required")
    assert off == {"format": 1, "state": "off", "districts": []}
    ids = (ROOT / "data/reference/places/area-ids.csv").read_text("utf-8")
    assert f"district,{mysuru['name_en']},,{mysuru['area_id']},1\n" in ids


@pytest.mark.parametrize(
    ("looks", "what"),
    [
        ("location/try location/elsewhere", "location-elsewhere"),
        ("location/try location/off", "location-off"),
        # Nothing on this phone says that the app looks, so nothing would say that it does not.
        ("", "does not say"),
    ],
)
def test_a_request_that_must_not_be_there_ends_it(tmp_path: Path, looks: str, what: str) -> None:
    done = run(tmp_path, looks=looks)
    assert done.code != 0
    [failed] = [line for line in done.summary.splitlines() if "FAILED" in line]
    assert what in failed
    assert done.told[-1] == "server: stop"


def test_a_request_from_home_ends_it(tmp_path: Path) -> None:
    """The app asks again while nothing is touched."""
    (tmp_path / "sleep").write_text('#!/usr/bin/env bash\necho "$1 org.example.app" >>"$ASKED"\n')
    (tmp_path / "sleep").chmod(0o755)
    done = run(tmp_path, idle="300")
    assert done.code != 0
    assert "on Home: the app asked" in done.summary
    assert "> 300 org.example.app" in done.said
    assert "location/try-nothing.yaml FAMILY=7 COUNT=5" not in done.told


@pytest.mark.parametrize(
    "name",
    ["refused", "try.yaml", "try-nothing", "rule-change", "apply", "required.yaml",
     "other-district", "elsewhere", "off.yaml", "on-phone", "sent", "already-counted"],
)  # fmt: skip
def test_it_ends_at_the_first_flow_that_fails(tmp_path: Path, name: str) -> None:
    done = run(tmp_path, fails_at=name)
    assert done.code != 0
    own = [line for line in done.told if not line.startswith("adb: ") and line != "server: stop"]
    assert name in own[-1]
    assert done.told[-1] == "server: stop"


def household(number: int) -> dict[str, object]:
    text = (ROOT / "tools/synthetic/phase1-households-20.json").read_text("utf-8")
    one: dict[str, object] = json.loads(text)[number]
    return one


def test_the_households_live_and_are_met_where_the_flows_say(tmp_path: Path) -> None:
    given = [
        (line.split("/")[1].split(".")[0], int(found[1]))
        for line in run(tmp_path).told
        if (found := re.search(r"FAMILY=(\d+)", line))
    ]
    refused = (E2E / "location/refused.yaml").read_text("utf-8")
    first = [int(number) for number in re.findall(r"FAMILY: '(\d+)'", refused)]
    assert first == [0, 1, 2]
    for flow, number in [*(("refused", one) for one in first), *given]:
        one = household(number)
        assert (flow, one["at_home"]) == (flow, "no" if flow == "elsewhere" else "yes")
        place = one["place"]
        assert isinstance(place, dict)
        assert place["district_id"] == "53c25e59-f5f2-4956-a4f0-da0a3cbfbb43"
    # But for the two that are about it, no family is met twice.
    once = [number for flow, number in given if flow not in ("on-phone", "already-counted")]
    assert len({*first, *once}) == len(first) + len(once)


def test_the_village_in_another_district_is_one_of_the_list() -> None:
    text = (E2E / "location/other-district.yaml").read_text("utf-8")
    named = dict(re.findall(r"(DISTRICT|TALUK|TYPED|VILLAGE): (\S+)", text))
    rows = {row["area_id"]: row for row in csv.DictReader(io.StringIO(place_list()))}
    village = rows[named["VILLAGE"]]
    assert village["name_en"] == named["TYPED"]
    ids = (ROOT / "data/reference/places/area-ids.csv").read_text("utf-8")
    district, taluk = village["district_name"], village["taluk_name"]
    assert f"district,{district},,{named['DISTRICT']},1\n" in ids
    assert f"taluk,{district},{taluk},{named['TALUK']},1\n" in ids
