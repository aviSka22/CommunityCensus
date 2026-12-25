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

# The number of the app on this phone, and what the phone notes when Google's part of it asks for an
# app: the emulator of Android 17 in the words of GitHub's run 51570995313.
NUMBER = 10237
GOOGLE = "10215/com.google.android.gms[fused_location_provider]/C6936F02"
NOTE = (
    "{by} provider +registration {who} -> Request[@+1s0ms HIGH_ACCURACY, minUpdateInterval=0, "
    "hiddenFromAppOps, WorkSource{{{of}}}]"
)
OF_THIS_IMAGE = NOTE.format(by="gps", who=GOOGLE, of="10215 com.google.android.gms chains=")
# Everything else that such a phone says, as far as it could be taken for a request of the app.
OTHERS = [
    NOTE.format(by="passive", who=GOOGLE, of="10215 com.google.android.gms"),
    NOTE.format(by="network", who="10153/com.google.android.as/09D66B58", of="110237 com.other"),
    f"gps provider -registration {GOOGLE}",
    f"gps provider -registration {NUMBER}/{APP}/2F4A19C0",
    f"fused provider delivered location[1] to {NUMBER}/{APP}/2F4A19C0",
    "gps provider added mock provider override",
    # Google's part for one of its own programs, in the words of run 51715876626.
    (
        f"gps provider +registration {GOOGLE} -> Request[@0 HIGH_ACCURACY, hiddenFromAppOps, "
        "WorkSource{10229 com.google.android.gms "
        "chains=WorkChain{(10229, com.google.android.gms.crisisalerts)}}]"
    ),
]
ADB = r"""
echo "adb: $*" >>"$TOLD"
# A phone ends its lines like this.
case "$*" in
  "shell dumpsys ${NO_ANSWER:-nothing}"*) exit 1 ;;
  "shell dumpsys location")
    printf 'Location Providers:\r\n  last location=Location[gps 10.000000,70.000000 hAcc=1]\r\n'
    # It works out the time of each note at each look, here 0 to 4 ms later than at the first one,
    # and by as much as its clock was set since.
    echo x >>"$ASKED.looks"; looks="$(wc -l <"$ASKED.looks")"
    printf 'Event Log:\r\n' && awk -v later=$((looks * 3 % 5 + looks * ${CLOCK_SET:-0})) '{
      split($2, at, /[:.]/)
      ms = ((at[1] * 60 + at[2]) * 60 + at[3]) * 1000 + at[4] + later
      $1 = $2 = ""
      printf "    12-24 %02d:%02d:%02d.%03d:%s\r\n", ms / 3600000, ms / 60000 % 60, ms / 1000 % 60,
        ms % 1000, substr($0, 2)
    }' "$ASKED" ;;
  "shell pm list packages dev.mobile.maestro") printf 'package:%s\r\n' dev.mobile.maestro{,.test} ;;
  "shell pm list packages -U $APP") printf 'package:%s uid:%s\r\n' "$APP" "$NUMBER" ;;
  "shell dumpsys appops --package $APP --op "*)
    # How long ago it was is another time at each look.
    printf '  %s (allow):\r\n    null=[\r\n' "${*: -1}"
    sed "s/.*/      Access: [top-s] & (-$RANDOM ms)\r/" "$ASKED.${*: -1}" 2>/dev/null || true ;;
esac
"""
# Around every run of Maestro (tools/phone/maestro): the phone has its helper, which is stopped in
# the end, and the app may read the location. What a flow says of that itself counts more.
HELPER = (
    "adb: shell pm list packages dev.mobile.maestro",
    f"adb: shell pm grant {APP} android.permission.ACCESS_FINE_LOCATION",
    f"adb: shell pm grant {APP} android.permission.ACCESS_COARSE_LOCATION",
    "adb: shell am force-stop dev.mobile.maestro",
)
# The phone notes it when the app looks for its place, in the last moment of a second.
MAESTRO = r"""
echo "phone: $*" >>"$TOLD"
[[ "$*" != *"/try.yaml" ]] || echo '2026-12-24 03:39:59.900' >"$ASKED.FINE_LOCATION"
for flow in $LOOKS; do
  [[ "$*" != *"/$flow.yaml" ]] || { note "$ASKS"; use; }
done
"""
WRITES_DOWN = r"""
use() {
  local one
  for one in $USES; do echo "2026-12-24 03:40:$(date +%S.%N | cut -c1-6)" >"$ASKED.$one"; done
}
note() {
  [[ -n "$1" ]] || return 0
  echo x >>"$ASKED.count"
  printf '12-24 03:40:%02d.998: %s\n' "$(wc -l <"$ASKED.count")" "$1" >>"$ASKED"
  # It has room for so many, and the first ones go.
  tail -n "$ROOM" "$ASKED" >"$ASKED.rest" && mv "$ASKED.rest" "$ASKED"
}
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
    folder: Path,
    *,
    looks: str = "location/asks",
    asks: str = OF_THIS_IMAGE,
    uses: str = "FINE_LOCATION",
    fails_at: str = "nowhere",
    **others: str,
) -> Done:
    """The app asks where it is in the flows `looks`. One service of the phone notes that as `asks`,
    the other by the time at which each of the permissions `uses` was used."""
    maestro = WRITES_DOWN + MAESTRO
    for name, does in (("adb", ADB), ("maestro", maestro), ("job-server", JOB_SERVER)):
        program = folder / name
        program.write_text(f'#!/usr/bin/env bash\n{does}\n[[ "$*" != *{fails_at}* ]]\n')
        program.chmod(0o755)
    notes = [f"12-24 03:39:{at:02}.998: {one}" for at, one in enumerate(OTHERS)]
    (folder / "asked").write_text("\n".join(notes) + "\n")
    server = folder / "server"
    server.mkdir()
    (server / "members").write_text("0100000001\n0100000002\n0100000003\n")
    done = subprocess.run(
        [FLOWS, APP, server, folder / "out"],
        env=os.environ
        | {"JOB_SERVER": str(folder / "job-server"), "MAESTRO": str(folder / "maestro")}
        | {"PATH": f"{folder}:{os.environ['PATH']}", "GITHUB_STEP_SUMMARY": str(folder / "summary")}
        | {name.upper(): str(folder / name) for name in ("told", "asked", "rules")}
        | {"APP": APP, "NUMBER": f"{NUMBER}", "LOOKS": looks, "ASKS": asks}
        | {"USES": uses, "ROOM": f"{len(OTHERS) + 2}"}
        | {"LOCATION_IDLE_SECONDS": "0"}
        | others,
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
    dumped = "adb: shell dumpsys "
    # What is looked up between two flows is told of below.
    assert [line for line in done.told if not line.startswith(dumped)] == [
        "server: start",
        "adb: reverse tcp:8443 tcp:8443",
        "adb: shell cmd location set-location-enabled true",
        f"adb: shell pm list packages -U {APP}",
        "parts/server-answers.yaml",
        "sync/fresh.yaml",
        "parts/ask-for-code.yaml MOBILE=0100000001",
        "server: code 1",
        "parts/enter-code.yaml CODE=100001",
        "location/refused.yaml",
        "location/try.yaml FAMILY=5 COUNT=4",
        "location/asks.yaml FAMILY=13 COUNT=5",
        "adb: shell cmd location set-location-enabled false",
        "location/try-nothing.yaml FAMILY=7 COUNT=6",
        apply,
        "location/rule-change.yaml RULES=required 1, try 1",
        "location/required.yaml FAMILY=8 COUNT=7",
        "location/other-district.yaml FAMILY=9 COUNT=8",
        "adb: shell cmd location set-location-enabled true",
        "location/elsewhere.yaml FAMILY=3 COUNT=9",
        apply,
        "location/rule-change.yaml RULES=off 2",
        "location/off.yaml FAMILY=10 COUNT=10",
        "duplicates/on-phone.yaml FAMILY=0 HELD=10 COUNT=11 LOCATION=rule_off",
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


def failure(done: Done) -> str:
    assert done.code != 0
    assert done.told[-1] == "server: stop"
    [failed] = [line for line in done.summary.splitlines() if "FAILED" in line]
    return failed


# Each of them alone says that the app asked: (what the location service notes, permissions used).
SIGNS = [
    (OF_THIS_IMAGE, ""),
    # Another phone names the app behind Google's part, or its number alone.
    (NOTE.format(by="fused", who=GOOGLE, of=f"{NUMBER} {APP}"), ""),
    (NOTE.format(by="network", who=GOOGLE, of=NUMBER), ""),
    (NOTE.format(by="network", who=GOOGLE, of=f"10215 com.google.android.gms, {NUMBER} {APP}"), ""),
    # In a chain, as one asks for another.
    (
        NOTE.format(
            by="gps",
            who=GOOGLE,
            of=f"10215 com.google.android.gms chains=WorkChain{{({NUMBER}, {APP})}}",
        ),
        "",
    ),
    # Without Google's part between them.
    (NOTE.format(by="network", who=f"{NUMBER}/{APP}/2F4A19C0", of=f"{NUMBER} {APP}"), ""),
    ("", "FINE_LOCATION"),
    ("", "MONITOR_LOCATION"),
]


@pytest.mark.parametrize("what", ["location-elsewhere", "location-off"])
@pytest.mark.parametrize("sign", SIGNS)
def test_a_request_that_must_not_be_there_ends_it(
    tmp_path: Path, what: str, sign: tuple[str, str]
) -> None:
    asks, uses = sign
    done = run(tmp_path, looks=f"location/asks {what.replace('-', '/')}", asks=asks, uses=uses)
    assert f"{what}: the app asked the phone where it is" in failure(done)
    # The log has the line itself, the first time as the one that had to be there.
    line = asks or f"{uses} Access: [top-s] 2026-12-24 03:40:"
    assert done.said.count(line) == 2


@pytest.mark.parametrize("sign", SIGNS)
def test_a_request_for_the_app_is_seen_by_either_service(
    tmp_path: Path, sign: tuple[str, str]
) -> None:
    done = run(tmp_path, asks=sign[0], uses=sign[1])
    assert done.code == 0, done.said


@pytest.mark.parametrize("asks", ["", *OTHERS])
def test_it_ends_where_the_phone_does_not_say_that_the_app_asked(tmp_path: Path, asks: str) -> None:
    """Nothing would say then that it does not ask. The job's log tells what the phone did note."""
    done = run(tmp_path, asks=asks, uses="")
    assert "a form: the phone does not say that the app asked where it is" in failure(done)
    _, notes, told = re.split(r"\n== What the phone notes .*\n|\n== When it told .*\n", done.said)
    noted = [line.strip() for line in notes.splitlines()]
    for other in OTHERS:
        assert any(other in line for line in noted) == ("delivered" not in other)
    fine, *others = told.splitlines()[:4]
    assert fine.startswith("FINE_LOCATION Access: [top-s] 2026-12-24 03:39:59.900 (-")
    kinds = ("COARSE_LOCATION", "MONITOR_LOCATION", "MONITOR_HIGH_POWER_LOCATION")
    assert others == [f"{one} never" for one in kinds]
    # Where the phone is stands in no log.
    assert "10.000000" not in done.said


@pytest.mark.parametrize("silent", ["location", "appops"])
def test_a_phone_that_does_not_answer_ends_it(tmp_path: Path, silent: str) -> None:
    done = run(tmp_path, NO_ANSWER=silent)
    assert done.code != 0
    assert "location/asks.yaml FAMILY=13 COUNT=5" not in done.told
    assert done.told[-1] == "server: stop"


def test_a_request_from_home_ends_it(tmp_path: Path) -> None:
    """The app asks again while nothing is touched."""
    program = tmp_path / "sleep"
    program.write_text(f'#!/usr/bin/env bash\n{WRITES_DOWN}\nnote "$ASKS"\n')
    program.chmod(0o755)
    done = run(tmp_path, LOCATION_IDLE_SECONDS="300")
    assert "on Home: the app asked" in failure(done)
    assert done.said.count(OF_THIS_IMAGE) == 2
    assert "location/try-nothing.yaml FAMILY=7 COUNT=6" not in done.told


def test_a_clock_that_is_set_makes_no_old_note_new(tmp_path: Path) -> None:
    """Every look has the same notes, each at another second."""
    done = run(tmp_path, CLOCK_SET="2500")
    assert done.code == 0, done.said


def test_an_old_note_that_makes_room_is_no_request(tmp_path: Path) -> None:
    """The phone keeps so many and no more. Others ask while the app does not."""
    program = tmp_path / "sleep"
    others = "\n".join(f"note '{one}'" for one in OTHERS)
    program.write_text(f"#!/usr/bin/env bash\n{WRITES_DOWN}\n{others}\n")
    program.chmod(0o755)
    done = run(tmp_path, LOCATION_IDLE_SECONDS="300")
    assert done.code == 0, done.said


def test_no_flow_sets_a_place_where_the_notes_are_looked_at() -> None:
    """While Maestro does, Google's part of the phone asks the phone itself for nothing."""
    lines = FLOWS.read_text("utf-8").splitlines()
    looked_at = {
        found[1] for line in lines if (found := re.search(r"asked_during .* flow (\S+)", line))
    }
    assert looked_at == {f"location/{name}.yaml" for name in ("asks", "elsewhere", "off")}
    seen: set[Path] = set()
    waiting = [(E2E / name).resolve() for name in looked_at]
    while waiting:
        flow = waiting.pop()
        if flow in seen:
            continue
        seen.add(flow)
        text = flow.read_text("utf-8")
        assert "setLocation" not in text, flow
        waiting += [(flow.parent / name).resolve() for name in re.findall(r"\S+\.yaml", text)]
    assert len(seen) > len(looked_at)


@pytest.mark.parametrize(
    "name",
    ["refused", "try.yaml", "asks", "try-nothing", "rule-change", "apply", "required.yaml",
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
