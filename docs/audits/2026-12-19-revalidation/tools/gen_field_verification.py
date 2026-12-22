"""Builds docs/FIELD-VERIFICATION.md from the [F] and [X] criteria of the 70 stage files.

Run from the repository root, only when all 70 stage files exist:
    python3 docs/audits/2026-12-19-revalidation/tools/gen_field_verification.py
It overwrites docs/FIELD-VERIFICATION.md, so it is run only while no result has been recorded.
Once a result exists, rows are edited by hand.

Placement rule (ROADMAP "Release gates", PA-23): a row sits under the gate its criterion names
("Gate Gn", the last one if several; otherwise a closing "Gn)"), else under its phase's gate:
G1 for S01 to S31, G2 for S32 to S54, G3 for S55 to S57, G4 for S58 to S70 (PA-40). The pilot's own results (S32) form
their own block under G2. Row numbers follow the order of a stage's [F] and [X] criteria, so a
new criterion is appended at the end of its stage's list and no existing row ID changes.
"""
import re, sys, os
root = "."
rm = open("docs/ROADMAP.md", encoding="utf-8").read()
names = {m.group(1): m.group(2) for m in re.finditer(r"^\| \[(S\d\d)\]\(stages/([^)]+)\)", rm, re.M)}
assert len(names) == 70
def gate(n): return "G1" if n <= 31 else ("G2" if n <= 54 else ("G3" if n <= 57 else "G4"))
# Row IDs are never reused. Where criteria were reclassified from [A] to [X]
# after their stage's rows were numbered, the rows numbered first keep their
# numbers (these criterion ordinals, in row order) and the new rows follow
# (third audit AUD3-R4-15, AUD3-R3-02).
PINNED = {"S48": [15, 16], "S49": [18, 19, 20], "S51": [16, 17, 18, 19]}
# Criteria that were [X] and became [A] on 2026-12-22 (PA-46: no over-the-air updates).
# Their row numbers stay reserved and produce no row, so no other row ID changes.
RETIRED = {"S29": [24, 25], "S53": [20]}
rows = {"G1": [], "G2": [], "G3": [], "G4": []}; pilot = []; counts = {"F": 0, "X": 0}
for sid in sorted(names):
    p = os.path.join(root, "docs/stages", names[sid]); s = open(p, encoding="utf-8").read()
    m = re.search(r"^## Acceptance criteria\n(.*?)(?=^## )", s, re.M | re.S)
    found = []; ordinal = 0
    for l in m.group(1).split("\n"):
        mm = re.match(r"\s*(?:[-*]|\d+\.)\s*\[(A|F|X)\]\s*(.+)", l)
        if not mm: continue
        ordinal += 1
        if mm.group(1) == "A": continue
        counts[mm.group(1)] += 1
        found.append((ordinal, mm.group(1), mm.group(2).strip().replace("|", "/")))
    number = {}
    for o in PINNED.get(sid, []):
        number[o] = len(number) + 1
    for o in sorted([f[0] for f in found] + RETIRED.get(sid, [])):
        if o not in number: number[o] = len(number) + 1
    assert set(number) == {o for o, _, _ in found} | set(RETIRED.get(sid, [])), sid
    assert not set(RETIRED.get(sid, [])) & {o for o, _, _ in found}, sid
    for o, cls, text in sorted(found, key=lambda f: number[f[0]]):
        named = re.findall(r"\b[Gg]ate (G[1-4])\b", text)
        closing = re.findall(r"\b(G[1-4])\)", text)
        before = re.findall(r"\bbefore (G[1-4])\b", text)
        g = named[-1] if named else (closing[-1] if closing else (before[-1] if before else gate(int(sid[1:]))))
        row = (f"FV-{sid}-{number[o]:02d}", f"[{sid}](stages/{names[sid]})", cls, text)
        if sid == "S32": pilot.append(row)
        else: rows[g].append(row)
out = []
out.append("""# Field verification

The register of every check that a development session and CI cannot make: those that need a person, a physical phone, real members or an outside firm ([F]), and those that need a real account, credential or hosted service ([X]). It also holds the checklists for the four release gates. Why this exists: plan amendment PA-01 and `docs/decisions/0018`. The gate rules are in [ROADMAP](ROADMAP.md), "Release gates" (PA-23).

**How it is used**

- Each row sits under the gate that first needs it: the gate its criterion names (\"Gate Gn\", \"(... Gn)\" or \"before Gn\"), otherwise the gate of its stage's phase (G1 for S01 to S31, G2 for S32 to S54, G3 for S55 to S57, G4 for S58 to S70). So a stage's iPhone check can sit under G3 while its other rows sit under G1.
- A stage is TESTED without these rows. It is ACCEPTED when every one of its rows here has a recorded passing result, which for a stage with a row under a later gate is at that gate.
- A gate opens only when every row under it has passed, the stages it covers are TESTED, the gate before it is signed, and the owner has signed it off.
- The person who makes a check fills in Result (pass or fail, with the measured value), Who and Date. Nobody records a result for a check they did not make.
- A failed check opens a fix, rated by the severity table in `.claude/rules/tests-ci.md`. Severity 1 and 2 fixes come before any new stage.
- A session that changes a stage's [F] or [X] criteria changes its rows here in the same commit. A new criterion is added at the end of its stage's list, so it takes the next free row number. Row IDs are never reused: where a criterion was reclassified to [F] or [X] after its stage's rows were numbered, the earlier rows keep their numbers and the new row takes the next free one.
- Test builds carry a self-check screen (from S09) that runs the timings and scripted flows and shows the numbers, so most [F] rows take minutes.

**State of this register:** no check has been made. Every Result below is empty. Nothing has been deployed, uploaded to a store or run on a real phone.

Rows were first drawn from the stage files on 2026-12-20 and placed again by the rule above after the second and third audits, before any result existed. Rows FV-S29-04, FV-S29-05 and FV-S53-01 were retired on 2026-12-22, when their criteria became checks a session can run (PA-46); their numbers are not reused. [F] rows: %d. [X] rows: %d.
""" % (counts["F"], counts["X"]))
inputs = {
"G1": ["The registered body confirmed; its Google Play developer account exists (D2). The Apple account is asked for too (Part 17), but the pilot needs it only for iPhones, through TestFlight", "The lawyer's written view on the notice, consent and one adult answering for the family, children, erasure by blanking and who may ask for a family, retention, and the hosting contract (D3; Part 9, Part 17 and the plan's Stage 3); the notice names analysis, statistics and exports to authorised officials (PA-43, OQ-37)", "The final form content, the 26 names and the ration card wording (D4), with education including never went to school, in order, and fixed income and land bands (PA-42)", "Official hobli, village and ward lists loaded (D5)", "A native reader has checked the Kannada wording of the collection flow and the place names (OQ-16, D5)", "Named owners, super admins and data team; the no-misuse rule signed (D6)", "Hosting chosen; test and live environments provisioned by `ops/runbooks/first-deploy.md` (D14)", "SMS sender and OTP template registered; the second OTP route working", "The permanent application ID decided (OQ-22)", "A reference phone in hand, and the Android phones and Android tablet of the device set (master plan Part 16, test 7; the plan's Stage 2)", "Pilot taluks, leaders and trainers named; slips or stickers printed; a place to sync named in each pilot taluk, such as a taluk meeting or a sangha office with Wi-Fi (Part 8, \"a sync point\")", "The pilot's dates are clear of the national census field period: no field work from 9 to 28 February 2027 (Part 17)", "The organisation's build service account with two named holders, if a build service is used (CI builds by the local path; no update service is taken: PA-46)", "OQ-28 was answered by the owner on 2026-12-22 (PA-47: a file that cannot be opened is set aside and collection carries on); what the answer needs built in S06, S16 and S17 is TESTED", "CI minutes and a spending limit set for the private repository, and the build branch made the default branch (PA-48)", "The technical person who runs the pilot's morning check is named (S32)"],
"G2": ["The outside security test done, with no serious finding open (D14)", "The app's name, logo, colours and store wording (D17)", "Boundary files: terms of use, who prepared them, and a yes to 240 taluks (OQ-14)", "A native reader has checked all Kannada wording", "The Android phones and Android tablet of the device set in hand for the Stage 5 run (S53)", "A second technical person has run a restore alone", "Trainers and support lines ready", "The order of waves agreed, with no field work from 9 to 28 February 2027 (Part 17); a provisional closing date set (D15)", "The go-live checklist of master plan Part 19 signed", "A place to sync named for each taluk of the first wave, and for each later taluk as it is brought in (Part 8; Part 19)", "OQ-29 was answered by the owner on 2026-12-21 (PA-39: a household that has been sent is finished); the build in use offers no way to change a sent household's village or people from the phone", "A named contact in the organisation receives server-down, certificate and spending alerts, and the SMS provider's low-balance alert is on (PA-50)"],
"G4": ["The outside security test of the desktop application done, with no serious finding open (S70)", "The lawyer's view of desk exports, local copies and saved files (OQ-37)", "A Windows code-signing certificate and the Apple Developer ID for the desktop installers", "Named desk users, with their grants given by owners (OQ-36 answered)", "Assembly and Lok Sabha constituency links for villages (S67)", "A Windows and a Mac computer for desktop testing"],
"G3": ["An Apple developer account in the organisation's name; unlisted or public listing chosen (OQ-24)", "The announcement rule signed by senders", "Retention and the closing date decided (D15)", "The iPhones and the iPad of the device set in hand (Part 16, test 7; the plan's Stage 6)"],
}
titles = {"G1": "Gate G1. The pilot: real members in two taluks", "G2": "Gate G2. The Android opening: first districts", "G3": "Gate G3. The complete first release: the whole state, Android and iPhone", "G4": "Gate G4. The desktop application on live data"}
head = "| ID | Stage | Class | Check | Result | Who | Date |\n| --- | --- | --- | --- | --- | --- | --- |"
for g in ("G1", "G2", "G3", "G4"):
    out.append(f"## {titles[g]}\n")
    out.append("### Inputs people supply\n")
    out.append("| ID | Input | Result | Who | Date |\n| --- | --- | --- | --- | --- |")
    for i, t in enumerate(inputs[g], 1): out.append(f"| IN-{g}-{i:02d} | {t} |  |  |  |")
    if g == "G2":
        out.append("\n### The pilot's results (S32)\n")
        out.append("Recorded during and after the pilot, which starts only when G1 is signed. G2 needs every one passed.\n")
        out.append(head)
        for r in pilot: out.append(f"| {r[0]} | {r[1]} | {r[2]} | {r[3]} |  |  |  |")
    out.append("\n### Checks from the stage files\n")
    out.append(head)
    for r in rows[g]: out.append(f"| {r[0]} | {r[1]} | {r[2]} | {r[3]} |  |  |  |")
    out.append("\n### Sign-off\n")
    out.append("| Signed by the owner | Date | Notes |\n| --- | --- | --- |\n|  |  |  |\n")
open(os.path.join(root, "docs/FIELD-VERIFICATION.md"), "w", encoding="utf-8").write("\n".join(out))
print("F rows", counts["F"], "X rows", counts["X"], {g: len(v) for g, v in rows.items()}, "pilot", len(pilot))
