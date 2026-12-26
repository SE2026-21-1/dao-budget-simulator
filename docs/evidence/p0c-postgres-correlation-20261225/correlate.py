#!/usr/bin/env python3
"""Count PostgreSQL conflicts and failures inside a UTC window, without printing users, addresses or query values.

Usage: docker logs -t <postgres container> 2>&1 | correlate.py 2026-12-25T22:40:45Z 2026-12-25T22:42:16Z [LONGEST_REQUEST_MS]
"""
import json
import re
import sys
from collections import Counter
from datetime import datetime, timedelta

LINE = re.compile(r"^(?:\S+Z )?(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d+) UTC \[(\d+)\] ([A-Z]+):\s+(.*)$")
# log_error_verbosity=default prints no SQLSTATE; each of these server messages belongs to exactly one code or class.
MESSAGES = [
    ("40001", r"could not serialize access due to"),
    ("23505", r"duplicate key value violates unique constraint"),
    ("40P01", r"deadlock detected"),
    ("53300", r"sorry, too many clients already|remaining connection slots are reserved"),
    ("57014", r"canceling statement due to"),
    ("55P03", r"could not obtain lock"),
    ("08xxx/57P0x connection", r"unexpected EOF|connection to client lost|could not (?:receive|send) data|terminating connection|the database system is"),
    ("53xxx resources", r"out of (?:shared )?memory|No space left"),
]
RETRIED, ATTEMPTS = ("40001", "23505"), 6  # getSnapshot: one attempt plus five retries, shared by both codes


def code_of(text):
    printed = re.match(r"([0-9A-Z]{5}): ", text)  # present when log_error_verbosity=verbose
    return printed[1] if printed else next((code for code, pattern in MESSAGES if re.search(pattern, text)), None)


def parse(lines):
    events, first, last = [], None, None
    for line in lines:
        match = LINE.match(line.rstrip("\n"))
        if not match:
            continue
        at, pid, level, text = datetime.fromisoformat(match[1]), match[2], match[3], match[4]
        first, last = first or at, at
        code = code_of(text)
        if level in ("ERROR", "FATAL", "PANIC", "WARNING") or (level == "LOG" and code):
            events.append({"at": at, "pid": pid, "level": level, "code": code or "other", "statement": None, "block": None})
        elif events and events[-1]["pid"] == pid and level == "STATEMENT":
            events[-1]["statement"] = " ".join(text.split()[:3])
        elif events and events[-1]["pid"] == pid and level == "DETAIL" and (block := re.search(r"\)=\(\d+, (\d+), 0x", text)):
            events[-1]["block"] = block[1]
    return events, first, last


def main():
    utc = lambda value: datetime.fromisoformat(value.removesuffix("Z"))
    start, end, longest = utc(sys.argv[1]), utc(sys.argv[2]), float(sys.argv[3]) if len(sys.argv) > 3 else None
    events, first, last = parse(sys.stdin)
    inside = [event for event in events if start <= event["at"] <= end]
    sessions = {pid: f"S{n}" for n, pid in enumerate(dict.fromkeys(event["pid"] for event in inside), 1)}
    counts = Counter(event["code"] for event in inside)
    conflicts = [event["at"] for event in inside if event["code"] in RETRIED]
    result = {
        "windowUtc": [sys.argv[1], sys.argv[2]],
        "logCoverageUtc": [first.isoformat() + "Z", last.isoformat() + "Z"],
        "windowFullyCovered": first <= start and last >= end,
        "counts": {code: counts.get(code, 0) for code in [code for code, _ in MESSAGES] + ["other"]},
        "levels": dict(Counter(event["level"] for event in inside)),
        "events": [{"at": event["at"].isoformat(timespec="milliseconds") + "Z", "session": sessions[event["pid"]], "sqlstate": event["code"], "statement": event["statement"], "block": event["block"]} for event in inside],
    }
    if longest:
        span = timedelta(milliseconds=longest)
        most = max((sum(1 for other in conflicts if at <= other <= at + span) for at in conflicts), default=0)
        result["retryBudget"] = {"attemptsBefore503": ATTEMPTS, "longestRequestMs": longest, "mostConflictsWithinOneRequest": most, "couldAnyRequestHaveExhaustedIt": most >= ATTEMPTS}
    json.dump(result, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
