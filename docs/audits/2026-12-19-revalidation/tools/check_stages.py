"""Checks every stage file against the template and the roadmap.

Run from the repository root:  python3 docs/audits/2026-12-19-revalidation/tools/check_stages.py
Reports missing files, wrong headings, a dependency list that differs from the roadmap,
criteria without an [A]/[F]/[X] class, files over 300 lines, broken links and unknown decision IDs.
"""
import re, os
root = "."
HEADS = ["Status","Goal and why it is needed","Scope","Dependencies and inputs","Read first","Implementation activities","Files and modules","Database changes","API changes","UI and UX","Security and privacy","Tests","Failure scenarios","Acceptance criteria","Completion conditions","Documentation updates","Handoff","Open decisions","Master plan sections implemented","Progress notes"]
rm = open("docs/ROADMAP.md", encoding="utf-8").read()
road = {}
for m in re.finditer(r"^\| \[(S\d\d)\]\(stages/([^)]+)\) \| (.+?) \| (\w[\w ]*?) \| (.+?) \|$", rm, re.M):
    sid, fn, title, status, deps = m.groups()
    road[sid] = dict(fn=fn, deps=set(re.findall(r"S\d\d", deps)))
assert len(road) == 70, len(road)  # 57 first-release stages and 13 desktop stages (PA-40)
oq = open("docs/OPEN-QUESTIONS.md", encoding="utf-8").read()
# an ID is known when OPEN-QUESTIONS has a table row for it (Part B for D-numbers, Part C for OQ-numbers)
allowed = set(re.findall(r"^\| (D\d{1,2}|OQ-\d\d) \|", oq, re.M))
assert {"D1", "D17", "OQ-01", "OQ-28"} <= allowed, sorted(allowed)
bad = 0; tot = {"A": 0, "F": 0, "X": 0}; present = 0
for sid in sorted(road):
    p = os.path.join("docs/stages", road[sid]["fn"])
    if not os.path.exists(p):
        print("MISSING", sid, road[sid]["fn"]); bad += 1; continue
    present += 1
    s = open(p, encoding="utf-8").read(); lines = s.split("\n")
    if not lines[0].startswith(f"# {sid}. "): print(sid, "bad title line"); bad += 1
    heads = re.findall(r"^## (.+)$", s, re.M)
    if heads != HEADS:
        print(sid, "headings differ; missing:", [h for h in HEADS if h not in heads], "extra:", [h for h in heads if h not in HEADS]); bad += 1
    def sec(h):
        m = re.search(r"^## " + re.escape(h) + r"\n(.*?)(?=^## |\Z)", s, re.M | re.S); return m.group(1) if m else ""
    if not re.search(r"\*\*PLANNED\.?\*\*", sec("Status")): print(sid, "status is not PLANNED"); bad += 1
    dep = sec("Dependencies and inputs")
    em = re.search(r"\*\*Earlier stages\.?\*\*(.*?)(?=\*\*Inputs and stand-ins|\Z)", dep, re.S)
    got = set(re.findall(r"^\s*[-*]\s*\[(S\d\d)\]", em.group(1), re.M)) if em else None
    if got is None: print(sid, "no 'Earlier stages' block"); bad += 1
    elif got != road[sid]["deps"]: print(sid, "linked dependencies", sorted(got), "differ from roadmap", sorted(road[sid]["deps"])); bad += 1
    ac = [l for l in sec("Acceptance criteria").split("\n") if re.match(r"\s*(?:[-*]|\d+\.)\s", l)]
    nocls = [l for l in ac if not re.match(r"\s*(?:[-*]|\d+\.)\s*\[(A|F|X)\]", l)]
    if nocls: print(sid, "criteria without class:", len(nocls)); bad += 1
    for l in ac:
        m = re.match(r"\s*(?:[-*]|\d+\.)\s*\[(A|F|X)\]", l)
        if m: tot[m.group(1)] += 1
    if len(ac) < 4: print(sid, "fewer than 4 criteria"); bad += 1
    if len(lines) > 300: print(sid, "over 300 lines:", len(lines)); bad += 1
    for l in re.findall(r"\]\(([^)#\s]+)", s):
        if not l.startswith("http") and not os.path.exists(os.path.normpath(os.path.join(os.path.dirname(p), l))):
            print(sid, "broken link:", l); bad += 1
    for i in set(re.findall(r"\b(D\d{1,2}|OQ-\d\d)\b", sec("Open decisions"))):
        if i not in allowed: print(sid, "unknown decision ID", i); bad += 1
for sid, r in road.items():
    for d in r["deps"]:
        if int(d[1:]) >= int(sid[1:]): print("FORWARD DEPENDENCY", sid, d); bad += 1
print(f"stage files present: {present} of 70; criteria A/F/X: {tot}; problems: {bad}")
