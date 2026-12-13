#!/usr/bin/env python3
"""TV4 offline cross-check of sealed #40 capture; never contacts a receiver."""
import base64
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

packet = Path(sys.argv[1]).resolve()
repo = packet.parents[2]
source = "7526e045753707599e98d08d69f1b64380027291"
sha = lambda data: hashlib.sha256(data).hexdigest()
load = lambda name: json.loads((packet / name).read_text())
git = lambda *args: subprocess.check_output(["git", "-C", str(repo), *args])
entries = [line.split("  ", 1) for line in (packet / "SHA256SUMS").read_text().splitlines()]
assert len(entries) == 41 == len({name for _, name in entries})
assert len(list(packet.iterdir())) == 42
assert {name for _, name in entries} == {p.name for p in packet.iterdir()} - {"SHA256SUMS"}
for expected, name in entries:
    path = packet / name
    assert path.is_file() and not path.is_symlink() and path.parent == packet
    assert sha(path.read_bytes()) == expected, name
json_count = sum(1 for p in packet.glob("*.json") if json.loads(p.read_text()) is not None)
assert json_count == 22
assert sha((packet / "SHA256SUMS").read_bytes()) == "2bbeca9223bdc30ab273aacced681a9a12ce061e9a7c449924067f1e469d0a0f"
assert git("rev-parse", source + "^{tree}").decode().strip() == "0c2e643f4b73fb72023f9a733973343deb83a40e"
assert git("diff", "--name-only", "cecb4c506b015d7f906e4044b858e74c728536c5", "0426eb9fdccee5b5d608e7af8be98da192c2e194", "--", "docs/evidence/tv3-issue40-lifecycle-20261129") == b""
provenance = load("source-provenance.json")
assert len(provenance["sha256"]) == 11
for path, expected in provenance["sha256"].items():
    assert sha(git("show", source + ":" + path)) == expected, path
pre = packet.parent / "tv3-issue40-lifecycle-20261129"
verified = json.loads((pre / "verified-configuration.json").read_text())
config = verified["configuration"]
canonical = (json.dumps(config, sort_keys=True, ensure_ascii=True, separators=(",", ":")) + "\n").encode()
assert sha(canonical) == "c06c8f97e9b7105a992b895f537f71bc13140d36b7250a981e7a99d839533a83"
environment = "".join(f"{key}={value}\n" for key, value in sorted(config["environment"].items())).encode()
assert environment == bytes.fromhex(verified["actual_environment_bytes_hex"])
assert sha(environment) == "c934d30191c4b7c9c4b829189f00f1564a2dfe1da9ff6962d0529efa4e538d5b"
tracked_hashes = 0
for path, expected in config["file_hashes"].items():
    if "/node_modules/" not in path:
        blob = git("show", source + ":" + path)
        assert sha(blob) == expected["wsl_sha256"], path
        assert sha(blob.replace(b"\n", b"\r\n")) == expected["windows_sha256"], path
        tracked_hashes += 1
records = load("commands-and-results.json")
assert len(records) == 35
assert records[2]["decoded_powershell"] == records[28]["decoded_powershell"]
assert records[8]["command"] == json.loads((pre / "preregistration.json").read_text())["wsl_intended_command"]
for cid in (7250380705, 7250396617, 7250559400):
    grant = load(f"github-comment-{cid}.json")
    assert datetime.fromisoformat(grant["created_at"].replace("Z", "+00:00")) < datetime.fromisoformat(records[0]["utc_start"])
    assert source in grant["body"] and sha(canonical) in grant["body"] and sha(environment) in grant["body"]
for index, record in enumerate(records):
    if "decoded_powershell" in record:
        encoded_command = record["command"]
        if index in (2, 28):
            assert encoded_command == config["command"]
            captured_parent = json.loads(records[3 if index == 2 else 29]["stdout"])["Parent"]
            encoded_command = captured_parent["CommandLine"]
        assert base64.b64decode(encoded_command.split(" -EncodedCommand ", 1)[1]).decode("utf-16-le") == record["decoded_powershell"]
    for key, value in record.items():
        if key.startswith("utc"):
            stamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
            assert datetime.fromisoformat("2026-11-29T02:00:00+00:00") < stamp < datetime.fromisoformat("2026-11-29T05:00:00+00:00")
identity = load("run-identity.json")
seal = load("artifact-seal.json")
assert seal["identitySha256"] == sha((packet / "run-identity.json").read_bytes())
for original, payload in {"runtime.json": "runtime.json", "indexer-config.json": "indexer-config.json", "public/manifest.json": "manifest.json", "reports/governance-seed.json": "governance-seed.json", "reports/source-provenance.json": "source-provenance.json"}.items():
    assert seal["sha256"][original] == sha((packet / payload).read_bytes()), original
assert seal["sha256"]["run-id"] == sha((identity["runId"] + "\n").encode())
assert identity["workingSource"]["status"] == "" and identity["workingSource"]["diffSha256"] == sha(b"")
snapshots = load("owned-live-process-snapshot.json")
for label, snapshot in snapshots.items():
    process = load(label + ".identity.json")
    stat = snapshot["stat"].rsplit(") ", 1)[1].split()
    assert process["pid"] == snapshot["pid"]
    assert str(process["parentPid"]) == stat[1] and process["startTicks"] == stat[19]
    assert process["bootId"] == snapshot["boot_id"] and process["executable"] == snapshot["exe"]
    assert base64.b64decode(process["argvBytes"]) == ("\0".join(snapshot["argv"]) + "\0").encode()
    assert process["runId"] == identity["runId"] and process["pgdata"] == identity["pgdata"]
    assert process["argv"] == snapshot["argv"]
manifest = load("manifest.json")
assert sha((packet / "manifest.json").read_bytes()) == "c9b06517c04fd1177494ac2103aaabfb5661d11469291464b78d65fb99af240c"
assert manifest["sourceCommit"] == source and manifest["chainId"] == "31337" and manifest["confirmations"] == "2"
for path, expected in manifest["provenance"]["sourceHashes"].items():
    if not path.startswith("lib/"):
        assert sha(git("show", source + ":" + path)) == expected, path

def response(name):
    raw = (packet / name).read_text()
    assert "HTTP/1.1 200 OK" in raw and "CURL_EXIT=0" in raw
    return json.JSONDecoder().raw_decode(raw.split("\n\n", 1)[1])[0]

health = response("windows-wsl-api-health-stdout.txt")
assert health["context"]["asOfBlock"] == "24"
assert health["context"]["asOfBlockHash"] == "0x1eeb284f2f12e295b5bedd9bd739a56a2c85cc181165af6afcba7b669506600c"
assert health["context"]["snapshotRevision"] == "f5732b24-423a-4679-a755-ee0fecbaf78f"
assert health["data"]["status"] == "degraded"
assert health["data"]["rawDecodeIssues"] == {"unknownTopics": 16, "decodeErrors": 0}
assert health["data"]["ignoredAncillaryEvents"] == 16
assert health["data"]["rawDecodeComplete"] is False
assert response("windows-wsl-chainid-stdout.txt")["result"] == "0x7a69"
receipt = response("windows-wsl-governor-receipt-stdout.txt")["result"]
assert receipt["transactionHash"] == manifest["contracts"]["Governor"]["transactionHash"]
assert receipt["contractAddress"].lower() == manifest["contracts"]["Governor"]["address"].lower()
assert receipt["blockNumber"] == "0x5" and receipt["status"] == "0x1"
for phase in ("baseline", "restored"):
    raw = (packet / f"windows-{phase}-http-stdout.txt").read_text()
    assert "OWNERSHIP_REVALIDATED=True" in raw and "HTTP/1.1 200 OK" in raw and "CURL_EXIT=0" in raw
    assert "ACTUAL_NODE_CONTROL_EXIT=-1" in (packet / f"windows-{phase}-stdout.txt").read_text()
for index in (2, 28):
    assert records[index]["powershell_wait_exit"] == 255 and records[index]["actual_node_control_exit"] == -1
assert records[23]["actual_direct_bash_wait_exit"] == 143 and records[23]["exact_pid"] == 3253
assert records[24]["exit_code"] == 1 and records[25]["exit_code"] == 0
assert all(not row["proc_exists"] and not row["live_same_identity"] for row in load("owned-postcleanup-processes.json"))
assert "CANDIDATE_LISTENER_COUNT=0" in records[33]["stdout"] and '"Enabled":  false' in records[33]["stdout"]
for label in ("Vite", "API", "Indexer worker", "Anvil", "PostgreSQL"):
    assert label + ": stopped" in (packet / "wsl-serve-stdout.txt").read_text()
links = sum(len(re.findall(r"\]\(([^)]+)\)", p.read_text())) for p in packet.glob("*.md"))
print(f"TV4_INDEPENDENT_ACTUAL40 PASS: 42 files; 41 checksums; {json_count} JSON; {links} links; 11 Git-object helper hashes; {tracked_hashes} LF/CRLF source bindings; canonical config/environment; preregistration/grants/window; artifact seal; five full process identities; raw H24/hash/revision/receipt and actual exits/restoration. OFFLINE ONLY; no new lifecycle/RPC/SQL/full verify/protected-data audit.")
