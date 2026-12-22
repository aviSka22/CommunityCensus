"""Decide which advisories stop a build."""

import datetime as dt
from collections.abc import Iterator
from typing import Any

HIGH = 7.0
_SEVERE_WORDS = {"HIGH", "CRITICAL"}
_MILD_WORDS = {"LOW", "MODERATE", "MEDIUM"}
_ENTRY = {"id", "package", "why", "reason", "expires"}


def _is_severe(group: dict[str, Any], advisories: list[dict[str, Any]]) -> bool:
    """High, critical, or not rated at all: malware reports, for one, carry no rating."""
    if group.get("max_severity"):
        return float(group["max_severity"]) >= HIGH
    words = {str(a.get("database_specific", {}).get("severity", "")).upper() for a in advisories}
    return bool(words & _SEVERE_WORDS) or not words & _MILD_WORDS


def _fixed_in(package: str, advisories: list[dict[str, Any]]) -> set[str]:
    return {
        event["fixed"]
        for advisory in advisories
        for affected in advisory.get("affected", [])
        if affected.get("package", {}).get("name") == package
        for versions in affected.get("ranges", [])
        for event in versions.get("events", [])
        if "fixed" in event
    }


def entry_problems(allowed: list[dict[str, str]], today: dt.date) -> Iterator[str]:
    """What is wrong with the list of exceptions itself."""
    for entry in allowed:
        name = f"allowed advisory {entry.get('id', '?')}"
        if set(entry) != _ENTRY or not all(str(value).strip() for value in entry.values()):
            yield f"{name}: it needs {', '.join(sorted(_ENTRY))}, all filled"
        elif entry["why"] not in {"no-fix", "needs-new-sdk"}:
            yield f"{name}: why is no-fix or needs-new-sdk"
        elif dt.date.fromisoformat(entry["expires"]) < today:
            yield f"{name}: the exception ended on {entry['expires']}"


def judge(report: dict[str, Any], allowed: list[dict[str, str]]) -> tuple[list[str], list[str]]:
    """The advisories that stop the build, and those that are only worth knowing."""
    exceptions = {(entry.get("id"), entry.get("package")): entry for entry in allowed}
    stops: list[str] = []
    notes: list[str] = []
    for source in report.get("results") or []:
        for found in source["packages"]:
            package = found["package"]
            by_id = {advisory["id"]: advisory for advisory in found.get("vulnerabilities", [])}
            for group in found.get("groups", []):
                advisories = [by_id[one] for one in group["ids"] if one in by_id]
                fixed = _fixed_in(package["name"], advisories)
                line = (
                    f"{package['name']} {package['version']}: {', '.join(group['ids'])}, "
                    f"severity {group.get('max_severity') or 'not rated'}, "
                    f"fixed in {', '.join(sorted(fixed)) or 'no version'}"
                )
                if not _is_severe(group, advisories):
                    notes.append(line)
                    continue
                entries = [exceptions.get((one, package["name"])) for one in group["ids"]]
                entry = next((one for one in entries if one), None)
                if entry is None:
                    stops.append(line)
                elif entry["why"] == "no-fix" and fixed:
                    stops.append(f"{line}. It was allowed only while there was no fix")
                else:
                    notes.append(f"{line}. Allowed until {entry['expires']}: {entry['reason']}")
    return stops, notes
