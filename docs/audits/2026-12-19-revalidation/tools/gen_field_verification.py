"""Builds docs/FIELD-VERIFICATION.md from the [F] and [X] criteria of the 57 stage files.

Run from the repository root, only when all 57 stage files exist:
    python3 docs/audits/2026-12-19-revalidation/tools/gen_field_verification.py
It overwrites docs/FIELD-VERIFICATION.md. Run it once, before any result is recorded.
"""
import re, sys, os, json
root = "."
rm = open("docs/ROADMAP.md", encoding="utf-8").read()
names = {m.group(1): m.group(2) for m in re.finditer(r"^\| \[(S\d\d)\]\(stages/([^)]+)\)", rm, re.M)}
assert len(names) == 57
def gate(n): return "G1" if n<=32 else ("G2" if n<=54 else "G3")
rows = {"G1":[], "G2":[], "G3":[]}; counts={"F":0,"X":0}
for sid in sorted(names):
    p = os.path.join(root,"docs/stages",names[sid]); s = open(p,encoding="utf-8").read()
    m = re.search(r"^## Acceptance criteria\n(.*?)(?=^## )", s, re.M|re.S)
    k = 0
    for l in m.group(1).split("\n"):
        mm = re.match(r"\s*(?:[-*]|\d+\.)\s*\[(F|X)\]\s*(.+)", l)
        if not mm: continue
        k += 1; counts[mm.group(1)] += 1
        text = mm.group(2).strip().replace("|","/")
        explicit = [a or b for a, b in re.findall(r"(?:[Gg]ate (G[123])\b|\b(G[123])\))", text)]
        g = explicit[-1] if explicit else gate(int(sid[1:]))  # a row that names its gate goes under that gate
        rows[g].append((f"FV-{sid}-{k:02d}", f"[{sid}](stages/{names[sid]})", mm.group(1), text))
out = []
out.append("""# Field verification

The register of every check that a development session and CI cannot make: those that need a person, a physical phone, real members or an outside firm ([F]), and those that need a real account, credential or hosted service ([X]). It also holds the checklists for the three release gates. Why this exists: plan amendment PA-01 and `docs/decisions/0018`.

**How it is used**

- A stage is TESTED without these rows. It is ACCEPTED only when every one of its rows here has a recorded result.
- A gate opens only when every row under it has passed and the owner has signed it off.
- The person who makes a check fills in Result (pass or fail, with the measured value), Who and Date. Nobody records a result for a check they did not make.
- A failed check opens a fix, rated by the severity table in `.claude/rules/tests-ci.md`. Severity 1 and 2 fixes come before any new stage.
- A session that changes a stage's [F] or [X] criteria changes its rows here in the same commit. Row IDs are never reused.
- Test builds carry a self-check screen (from S09) that runs the timings and scripted flows and shows the numbers, so most [F] rows take minutes.

**State of this register:** no check has been made. Every Result below is empty. Nothing has been deployed, uploaded to a store or run on a real phone.

Rows were first drawn from the stage files on 2026-12-20. [F] rows: %d. [X] rows: %d.
""" % (counts["F"], counts["X"]))
inputs = {
"G1": ["The registered body confirmed; its developer accounts exist (D2)", "The lawyer's written view on consent, children and the notice (D3)", "The final form content, the 26 names and the ration card wording (D4)", "Official hobli, village and ward lists loaded (D5)", "A native reader has checked the Kannada wording of the collection flow and the place names (OQ-16, D5)", "Named owners, super admins and data team; the no-misuse rule signed (D6)", "Hosting chosen; test and live environments provisioned by `ops/runbooks/first-deploy.md` (D14)", "SMS sender and OTP template registered; the second OTP route working", "The permanent application ID decided (OQ-22)", "A reference phone in hand", "Pilot taluks, leaders and trainers named; slips or stickers printed"],
"G2": ["The outside security test done, with no serious finding open (D14)", "The app's name, logo, colours and store wording (D17)", "Boundary files: terms of use, who prepared them, and a yes to 240 taluks (OQ-14)", "A native reader has checked all Kannada wording", "A device set of at least eight phones in hand", "A second technical person has run a restore alone", "Trainers and support lines ready", "The order of waves agreed; a provisional closing date set (D15)", "The go-live checklist of master plan Part 19 signed"],
"G3": ["An Apple developer account in the organisation's name; unlisted or public listing chosen (OQ-24)", "The announcement rule signed by senders", "Retention and the closing date decided (D15)"],
}
titles = {"G1":"Gate G1. The pilot: real members in two taluks", "G2":"Gate G2. The Android opening: first districts", "G3":"Gate G3. The complete first release: the whole state, Android and iPhone"}
for g in ("G1","G2","G3"):
    out.append(f"## {titles[g]}\n")
    out.append("### Inputs people supply\n")
    out.append("| ID | Input | Result | Who | Date |\n| --- | --- | --- | --- | --- |")
    for i,t in enumerate(inputs[g],1): out.append(f"| IN-{g}-{i:02d} | {t} |  |  |  |")
    out.append("\n### Checks from the stage files\n")
    out.append("| ID | Stage | Class | Check | Result | Who | Date |\n| --- | --- | --- | --- | --- | --- | --- |")
    for r in rows[g]: out.append(f"| {r[0]} | {r[1]} | {r[2]} | {r[3]} |  |  |  |")
    out.append("\n### Sign-off\n")
    out.append("| Signed by the owner | Date | Notes |\n| --- | --- | --- |\n|  |  |  |\n")
open(os.path.join(root,"docs/FIELD-VERIFICATION.md"),"w",encoding="utf-8").write("\n".join(out))
print("F rows",counts["F"],"X rows",counts["X"], {g:len(v) for g,v in rows.items()})
