#!/usr/bin/env python3
"""Build section 1 of docs/TRACEABILITY.md: the 67 requirement codes of
master plan Part 3, the stages that deliver each, and the [A] criteria
that prove it.

Usage (REPO_ROOT defaults to the current directory, the repository root):
    python3 build_codes.py [REPO_ROOT] [--dump-criteria FILE]
    python3 build_codes.py [REPO_ROOT] --ids     (section 8 instead)

What it does:
1. Reads the 67 codes of master plan Part 3 (lines "- EN1. text (C)").
2. Reads every docs/stages/SNN-*.md file, its "Requirement codes delivered
   here" line, and its numbered Acceptance criteria list (criterion number
   = position in that list, counting [A], [F] and [X] bullets alike).
3. Works out, for each code, the delivering stages. Codes after "supports",
   "data for", "completes", "it also provides" or "was delivered in" do not
   count as delivered. "In part" still counts. Stages where the code is not
   marked "in part" are listed first, then the rest, each in stage order;
   MAIN overrides the order where the parse cannot tell the main deliverer.
4. Checks every criterion cited in PROOF: the stage exists, the criterion
   number exists in its list, and it is an [A] criterion.
5. Prints problems to stderr: any code with no stage, any cited criterion
   that does not exist or is not [A]. Prints the markdown table to stdout.

Exit status 1 if any code has no stage or any citation is wrong.
"""
import re
import sys
from pathlib import Path

CODE_RE = r"(?:EN|CO|SY|PE|MA|QL|AN|FM|OP|LA)\d{1,2}"

# Short texts for the table (the plan's own wording is in Part 3).
SHORT = {
    "EN1": "Welcome screen, logo and name, language first",
    "EN2": "OTP sign-in only for invited or member numbers",
    "EN3": "Invitations: one number, role and area; expire; revocable; shareable link",
    "EN4": "Onboarding in four steps",
    "EN5": "Offline unlock by PIN or fingerprint",
    "EN6": "One active phone per member; a second phone needs OTP and tells the leader",
    "EN7": "Demonstration sign-in for store reviewers, sample data only",
    "EN8": "Home shows name, photo, role, assigned area",
    "CO1": "Every active member can enrol households",
    "CO2": "Entries outside own area allowed and flagged",
    "CO3": "Form in short steps: consent, place, household, members, review",
    "CO4": "Members added one at a time, editable running list",
    "CO5": "Draft saved at every step, reopens after a crash",
    "CO6": "Questions can depend on earlier answers",
    "CO7": "Plain-word mistakes beside the question; review before Save",
    "CO8": "Location attempted under the data team's rule",
    "CO9": "On-phone duplicate warning; online \"already counted?\"",
    "CO10": "Household reference and Add next household with place kept",
    "CO11": "Change own record until synced; afterwards a correction request",
    "SY1": "Collection works with no network",
    "SY2": "Saved record goes straight into encrypted storage",
    "SY3": "Never delete, overwrite or discard an unsent record",
    "SY4": "Sync on open with network, on tap, and in the background when allowed",
    "SY5": "Synced only on a verified, signed receipt",
    "SY6": "Sending the same record twice is harmless",
    "SY7": "Member sees waiting count, last sync, state of each record",
    "SY8": "Every released app and form version can upload for the whole census",
    "SY9": "Nudge at 24 hours without sync, warning at 48",
    "PE1": "Seven roles",
    "PE2": "Several people per level; assignment is role plus area; several per person",
    "PE3": "Each level invites and manages the levels below, inside its area",
    "PE4": "An organisation can be an admin, with a named lead",
    "PE5": "Deactivate, reactivate, replace, move, new number, lost phone",
    "PE6": "Admin switches data viewing on or off for members below",
    "PE7": "Server enforces role and area on every request",
    "PE8": "Owners' and super admins' numbers never sent to lower levels",
    "PE9": "Profile and short activity history per member",
    "MA1": "Map of districts and taluks with staffing and activity views",
    "MA2": "Assign people from a district or taluk on the map",
    "MA3": "Basic counts within the viewer's area",
    "MA4": "Server-held counts apart from phones' waiting, an area total only; no list of phones not seen; activity from households (PA-29)",
    "MA5": "Expected households per taluk for rough coverage",
    "QL1": "No role can delete; every change adds a version",
    "QL2": "Duplicate marked by one person, confirmed by a second",
    "QL3": "Made-up record withdrawn with a reason, by two people",
    "QL4": "Family's details erased at its request, by two people",
    "QL5": "Corrections applied by the data team on an approved request",
    "QL6": "Server suggests likely duplicates; a leader reviews in the app",
    "QL7": "Quality checks for every collector; \"needs a look\" marker",
    "QL8": "Leaders verify a random sample by phone call from the app",
    "QL9": "Audit trail of every important action; owner alerts and daily digest",
    "AN1": "Text announcements to an area, role or member, downward",
    "AN2": "Every announcement lands in an inbox; push is the alert only",
    "AN3": "Important announcements pinned until opened; nothing about reading reported back (PA-30)",
    "AN4": "Members can mute ordinary alerts, not important or security ones",
    "FM1": "Data team adds questions and options, sets mandatory, in a Forms area",
    "FM2": "A change is published by two people, test group first, with a start date",
    "FM3": "Records on older form versions always accepted",
    "FM4": "Data team sets where location is required",
    "OP1": "Continuous backup, nightly write-once copy, monthly offline copy, monthly drill",
    "OP2": "Status card for owners and one named super admin",
    "OP3": "Controlled route for data requests; weekly totals sheet",
    "OP4": "Monitoring and alerts; production deployment in India",
    "LA1": "Kannada and English on every screen, switchable",
    "LA2": "Light and dark, adjustable text size, accessibility settings",
    "LA3": "One adaptive layout from small phones to tablets",
    "LA4": "Written speed limits met on a low-cost reference phone",
}

# Where the parse cannot tell which stage is the main deliverer, this
# order wins. Stages not listed here follow in the parsed order.
MAIN = {
    "CO1": ["S23", "S12"],
    "CO3": ["S12", "S07", "S11", "S13", "S14"],
    "CO6": ["S11", "S10"],
    "CO7": ["S11", "S12"],
    "CO9": ["S15", "S37"],
    "CO11": ["S38"],
    "EN4": ["S25", "S19"],
    "EN8": ["S25", "S18", "S28"],
    "LA1": ["S04", "S18"],
    "LA2": ["S04", "S18"],
    "LA3": ["S21", "S04"],
    "SY2": ["S06", "S07"],
    "SY3": ["S16", "S06", "S17"],
    "SY4": ["S16", "S09"],
    "SY5": ["S09", "S08"],
    "SY6": ["S08", "S09", "S16"],
    "SY8": ["S21", "S16", "S17"],
    "PE3": ["S24", "S27"],
    "PE7": ["S23", "S22"],
    "PE9": ["S27", "S25", "S28"],
    "MA1": ["S36", "S35"],
    "MA2": ["S36", "S35"],
    "QL1": ["S43", "S02", "S08"],
    "QL9": ["S33", "S41"],
    "AN2": ["S55", "S26", "S41"],
    "FM4": ["S56", "S15"],
    "OP1": ["S44", "S03"],
    "OP2": ["S42", "S43"],
    "OP4": ["S54", "S03", "S30", "S45", "S46"],
}

# The [A] criteria that prove each code: list of (stage, criterion number).
# Filled in by hand from the stage files; checked by this script.
PROOF = {
    "EN1": [("S05", 11), ("S05", 15)],
    "EN2": [("S05", 1), ("S05", 2), ("S24", 5)],
    "EN3": [("S24", 3), ("S24", 4), ("S24", 5), ("S24", 10)],
    "EN4": [("S25", 1), ("S25", 2), ("S19", 1)],
    "EN5": [("S19", 2), ("S19", 4)],
    "EN6": [("S26", 1), ("S26", 2)],
    "EN7": [("S31", 1), ("S31", 2), ("S31", 3)],
    "EN8": [("S25", 1)],
    "CO1": [("S23", 11), ("S12", 12)],
    "CO2": [("S28", 4)],
    "CO3": [("S12", 1), ("S13", 4), ("S14", 11)],
    "CO4": [("S12", 3)],
    "CO5": [("S13", 1), ("S13", 2), ("S13", 3)],
    "CO6": [("S11", 4), ("S11", 5)],
    "CO7": [("S11", 2), ("S12", 5), ("S12", 6)],
    "CO8": [("S15", 1), ("S15", 2)],
    "CO9": [("S15", 8), ("S15", 9), ("S37", 1)],
    "CO10": [("S12", 8)],
    "CO11": [("S18", 6), ("S38", 3)],
    "SY1": [("S07", 1), ("S21", 14)],
    "SY2": [("S06", 2), ("S06", 8), ("S07", 1)],
    "SY3": [("S06", 3), ("S06", 11), ("S16", 3), ("S17", 4), ("S17", 6)],
    "SY4": [("S09", 13), ("S16", 4), ("S16", 16)],
    "SY5": [("S08", 1), ("S09", 10)],
    "SY6": [("S08", 2), ("S08", 7), ("S16", 3)],
    "SY7": [("S18", 1), ("S18", 5)],
    "SY8": [("S21", 4), ("S16", 9), ("S29", 9), ("S53", 8)],
    "SY9": [("S19", 12), ("S19", 13)],
    "PE1": [("S22", 1), ("S22", 10)],
    "PE2": [("S22", 5)],
    "PE3": [("S24", 2), ("S27", 7)],
    "PE4": [("S28", 6)],
    "PE5": [("S27", 1), ("S27", 3), ("S27", 5), ("S27", 14), ("S27", 15)],
    "PE6": [("S28", 2)],
    "PE7": [("S22", 4), ("S23", 2)],
    "PE8": [("S23", 9), ("S23", 10)],
    "PE9": [("S25", 1), ("S27", 8)],
    "MA1": [("S36", 1), ("S36", 5), ("S35", 2), ("S35", 9)],
    "MA2": [("S36", 4)],
    "MA3": [("S34", 1), ("S34", 10)],
    "MA4": [("S34", 4), ("S34", 13)],
    "MA5": [("S34", 12)],
    "QL1": [("S43", 12), ("S02", 2)],
    "QL2": [("S37", 4), ("S37", 6)],
    "QL3": [("S39", 7)],
    "QL4": [("S39", 1), ("S33", 3)],
    "QL5": [("S38", 3), ("S38", 4)],
    "QL6": [("S37", 1), ("S37", 2), ("S37", 7)],
    "QL7": [("S40", 1), ("S40", 6)],
    "QL8": [("S40", 3), ("S40", 5)],
    "QL9": [("S33", 10), ("S41", 1), ("S41", 5)],
    "AN1": [("S55", 1), ("S55", 2)],
    "AN2": [("S55", 1), ("S41", 9), ("S57", 4)],
    "AN3": [("S55", 6), ("S57", 5)],
    "AN4": [("S55", 7), ("S41", 8)],
    "FM1": [("S56", 1), ("S56", 2)],
    "FM2": [("S56", 1), ("S56", 4), ("S56", 5), ("S56", 6)],
    "FM3": [("S10", 8), ("S21", 4)],
    "FM4": [("S56", 8), ("S15", 6)],
    "OP1": [("S44", 1), ("S44", 3), ("S44", 10), ("S03", 7)],
    "OP2": [("S42", 1), ("S42", 2), ("S43", 7)],
    "OP3": [("S47", 1), ("S47", 2), ("S47", 7)],
    "OP4": [("S45", 1), ("S45", 3), ("S03", 2), ("S46", 1), ("S54", 9)],
    "LA1": [("S04", 6), ("S04", 12), ("S18", 12)],
    "LA2": [("S04", 3), ("S18", 12)],
    "LA3": [("S21", 10), ("S04", 11)],
    "LA4": [("S21", 6), ("S21", 7), ("S21", 8)],
}

# A note printed after the citations, where [A] alone does not prove it.
NOTE = {
    "LA4": "the [A] rows are trends; S21 [F]21 on the reference phone decides",
}

# Codes whose delivering stage file does not exist yet but is named in
# the lead's stage-corrections notes: code -> stage.
PENDING = {}


def load_codes(plan: Path):
    text = plan.read_text(encoding="utf-8")
    start = text.index("### 3. Functional requirements")
    end = text.index("### 4. User types")
    codes = []
    for m in re.finditer(r"^- (" + CODE_RE + r")\. (.+?) \((?:C|R)[^)]*\)\s*$",
                         text[start:end], re.M):
        codes.append((m.group(1), m.group(2)))
    return codes


def strip_parens(s: str) -> str:
    prev = None
    while prev != s:
        prev = s
        s = re.sub(r"\([^()]*\)", "", s)
    return s


def expand(s: str):
    """Codes in s, with 'X1 to X6' ranges expanded."""
    out = []
    for m in re.finditer(r"(" + CODE_RE + r")(?:\s+to\s+(" + CODE_RE + r"))?", s):
        a, b = m.group(1), m.group(2)
        if b and a[:2] == b[:2]:
            for n in range(int(a[2:]), int(b[2:]) + 1):
                out.append(f"{a[:2]}{n}")
        else:
            out.append(a)
    return out


NOT_DELIVERY = re.compile(
    r"^(?:none|supports?|completes|it also provides|data for)\b|"
    r"was delivered in|\bsupports?\b|\bdata for\b", re.I)
SUPPORT = re.compile(r"\bsupports?\b|\bdata for\b|\bprovides\b", re.I)


def parse_delivery(line: str):
    """Return ({code: partial?} delivered here, {codes} supported here).

    Parenthesised remarks are dropped first. Then each sentence and each
    ';' clause is read: a clause that says "supports", "data for" or
    "provides" gives support only; "completes ... as an acceptance record"
    and "was delivered in" give nothing; anything else delivers, and
    "in part" marks a partial delivery."""
    body = strip_parens(line.split(":", 1)[1])
    delivered, supported = {}, set()
    for sentence in re.split(r"\.\s+|\.$", body):
        sentence = sentence.strip()
        if not sentence:
            continue
        if re.search(r"^completes\b|was delivered in", sentence, re.I):
            continue
        for clause in sentence.split(";"):
            clause = clause.strip()
            if not clause:
                continue
            if SUPPORT.search(clause):
                supported.update(expand(clause))
                continue
            if NOT_DELIVERY.search(clause):
                continue
            for part in re.split(r",|\band\b", clause):
                for c in expand(part):
                    delivered[c] = delivered.get(c, False) or ("in part" in part)
            for c in expand(clause):
                delivered.setdefault(c, "in part" in clause)
    return delivered, supported - set(delivered)


def load_stages(root: Path):
    stages = {}
    for f in sorted((root / "docs" / "stages").glob("S[0-9][0-9]-*.md")):
        sid = f.name[:3]
        text = f.read_text(encoding="utf-8")
        m = re.search(r"^Requirement codes delivered here:.*$", text, re.M)
        line = m.group(0) if m else ""
        acc = re.search(r"^## Acceptance criteria\n(.*?)^## ", text, re.M | re.S)
        crit = []
        if acc:
            for cm in re.finditer(r"^- \[([AFX])\] (.*)$", acc.group(1), re.M):
                crit.append((cm.group(1), cm.group(2)))
        d, sup = parse_delivery(line) if line else ({}, set())
        stages[sid] = {"file": f.name, "line": line, "crit": crit,
                       "delivers": d, "supports": sup}
    return stages


def order_for(code, found):
    """found: list of (stage, partial)."""
    main = [s for s in MAIN.get(code, []) if s in dict(found)]
    rest_full = [s for s, p in found if not p and s not in main]
    rest_part = [s for s, p in found if p and s not in main]
    return main + rest_full + rest_part


def group(cites):
    """'S24 [A]3, S24 [A]4' -> 'S24 [A]3, [A]4'; other text kept as is."""
    out, last = [], None
    for c in cites:
        m = re.match(r"^(S\d\d) (\[[AFX]\]\d+)$", c)
        if m and m.group(1) == last:
            out[-1] += ", " + m.group(2)
        else:
            out.append(c)
            last = m.group(1) if m else None
    return "; ".join(out)


def ids_table(root: Path):
    """Section 8: decision and question IDs in the stages' Open decisions
    tables, checked against docs/OPEN-QUESTIONS.md."""
    oq = (root / "docs" / "OPEN-QUESTIONS.md").read_text(encoding="utf-8")
    defined = set(re.findall(r"^\| (D\d+|OQ-\d+) \|", oq, re.M))
    cited = {}
    named_points = {}
    for f in sorted((root / "docs" / "stages").glob("S[0-9][0-9]-*.md")):
        sid, text = f.name[:3], f.read_text(encoding="utf-8")
        m = re.search(r"^## Open decisions\n(.*?)^## ", text, re.M | re.S)
        if m:
            for i in re.findall(r"^\| *([A-Z][A-Za-z0-9-]*) *\|", m.group(1), re.M):
                if i != "ID":
                    cited.setdefault(i, []).append(sid)
        for pt in re.findall(r"open point recorded in OPEN-QUESTIONS \(([^)]+)\)", text):
            named_points.setdefault(pt, []).append(sid)
    key = lambda i: (i[0], int(re.sub(r"\D", "", i)))
    print("| ID | Cited by (Open decisions tables) | In OPEN-QUESTIONS |")
    print("| --- | --- | --- |")
    problems = []
    for i in sorted(cited, key=key):
        ok = i in defined
        if not ok:
            problems.append(f"{i} cited by {cited[i]} but not in OPEN-QUESTIONS")
        print(f"| {i} | {', '.join(cited[i])} | {'Yes' if ok else '**No**'} |")
    for pt, sids in named_points.items():
        ok = pt.lower() in oq.lower()
        if not ok:
            problems.append(f"open point '{pt}' named by {sids} but not in OPEN-QUESTIONS")
        print(f"| ({pt}), named in the text | {', '.join(sorted(set(sids)))} | "
              f"{'Yes' if ok else '**No**'} |")
    unused = sorted(defined - set(cited), key=key)
    print(f"\nIn OPEN-QUESTIONS but cited by no stage's Open decisions table: "
          f"{', '.join(unused)}.")
    for p in problems:
        print("PROBLEM: " + p, file=sys.stderr)
    return 1 if problems else 0


def main():
    args = sys.argv[1:]
    if "--ids" in args:
        args.remove("--ids")
        sys.exit(ids_table(Path(args[0]) if args else Path.cwd()))
    dump = None
    if "--dump-criteria" in args:
        i = args.index("--dump-criteria")
        dump = args[i + 1]
        del args[i:i + 2]
    root = Path(args[0]) if args else Path.cwd()
    codes = load_codes(root / "docs" / "master-plan.md")
    stages = load_stages(root)
    roadmap = dict(re.findall(r"\[(S\d\d)\]\(stages/(S\d\d-[^)]+\.md)\)",
                              (root / "docs" / "ROADMAP.md").read_text(encoding="utf-8")))
    problems = []
    for sid, fname in roadmap.items():
        if sid not in stages:
            print(f"NOTE: {sid} ({fname}) is in ROADMAP but its file does not exist yet",
                  file=sys.stderr)

    if dump:
        with open(dump, "w", encoding="utf-8") as fh:
            for sid, st in stages.items():
                fh.write(f"=== {sid} {st['file']}\n")
                for n, (cls, txt) in enumerate(st["crit"], 1):
                    fh.write(f"{sid} [{cls}]{n}: {txt}\n")

    if len(codes) != 67:
        problems.append(f"master plan Part 3: found {len(codes)} codes, expected 67")

    rows = []
    for code, text in codes:
        found = [(sid, st["delivers"][code]) for sid, st in stages.items()
                 if code in st["delivers"]]
        if not found and code not in PENDING:
            problems.append(f"{code}: no stage delivers it")
        order = order_for(code, found)
        if code in PENDING and PENDING[code] not in order:
            order.append(PENDING[code] + "*")
        partial = {s for s, p in found if p}
        supporters = [sid for sid, st in stages.items()
                      if code in st["supports"] and sid not in order]
        cites = []
        for sid, n in PROOF.get(code, []):
            st = stages.get(sid)
            if st is None:
                if sid in PENDING.values():
                    cites.append(f"{sid} (check after it exists)")
                    continue
                problems.append(f"{code}: cites {sid}, which does not exist")
                continue
            if n < 1 or n > len(st["crit"]):
                problems.append(f"{code}: {sid} has no criterion {n}")
                continue
            cls = st["crit"][n - 1][0]
            if cls != "A":
                problems.append(f"{code}: {sid} criterion {n} is [{cls}], not [A]")
            cites.append(f"{sid} [{cls}]{n}")
        if not cites:
            problems.append(f"{code}: no [A] criterion cited")
        if code in NOTE:
            cites.append(NOTE[code])
        rows.append((code, SHORT.get(code, text), order, partial, cites, supporters))

    print("| Code | Requirement (short) | Delivered by | Proven by |")
    print("| --- | --- | --- | --- |")
    for code, text, order, partial, cites, supporters in rows:
        links = []
        for s in order:
            star = s.endswith("*")
            sid = s.rstrip("*")
            st = stages.get(sid)
            target = st["file"] if st else roadmap.get(sid)
            label = f"[{sid}](stages/{target})" if target else sid
            if sid in partial:
                label += " (part)"
            if star:
                label += " (check after it exists)"
            links.append(label)
        for sid in supporters:
            links.append(f"[{sid}](stages/{stages[sid]['file']}) (supports)")
        print(f"| {code} | {text} | {', '.join(links) or '**none**'} | "
              f"{group(cites) or '**none**'} |")

    # Cross-check with S57's evidence table, if it exists: same main
    # deliverer, and every stage it names delivers or supports the code.
    s57 = next((st for sid, st in stages.items() if sid == "S57"), None)
    if s57:
        text = (root / "docs" / "stages" / s57["file"]).read_text(encoding="utf-8")
        for code, delivered in re.findall(r"^\| (" + CODE_RE + r") \| ([^|]+) \|", text, re.M):
            named = list(dict.fromkeys(re.findall(r"S\d\d", delivered)))
            row = next(r for r in rows if r[0] == code)
            if named and row[2] and named[0] != row[2][0]:
                print(f"NOTE: {code}: S57 names {named[0]} first, this table {row[2][0]}",
                      file=sys.stderr)
            for sid in named:
                st = stages.get(sid)
                if st and code not in st["delivers"] and code not in st["supports"]:
                    print(f"NOTE: {code}: S57 names {sid}, whose own line does not "
                          f"deliver or support it", file=sys.stderr)

    for p in problems:
        print("PROBLEM: " + p, file=sys.stderr)
    nostage = [r[0] for r in rows if not r[2]]
    print(f"codes: {len(rows)}; with no stage: {len(nostage)} {nostage}",
          file=sys.stderr)
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
