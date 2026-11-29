#!/usr/bin/env python3
"""Validate the immutable Issue40 lifecycle packet offline; never probes services."""
import base64
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from datetime import datetime

root = Path(__file__).resolve().parent
load = lambda name: json.loads((root / name).read_text())
sha = lambda data: hashlib.sha256(data).hexdigest()
result = load("lifecycle-result.json")
records = load("commands-and-results.json")
by_label = {row["label"]: row for row in records}
configuration = json.loads((root.parent / "tv3-issue40-lifecycle-20261129/verified-configuration.json").read_text())
preregistration = json.loads((root.parent / "tv3-issue40-lifecycle-20261129/preregistration.json").read_text())
manifest = load("manifest.json")
runtime = load("runtime.json")
identity = load("run-identity.json")
canonical = (json.dumps(configuration["configuration"], sort_keys=True, ensure_ascii=True, separators=(",", ":")) + "\n").encode()
assert sha(canonical) == result["configuration_sha256"] == preregistration["windows_control_approved_configuration_sha256"]
assert sha(bytes.fromhex(configuration["actual_environment_bytes_hex"])) == result["environment_sha256"]
assert result["approved_source_sha"] == "7526e045753707599e98d08d69f1b64380027291"
assert result["approved_source_tree"] == "0c2e643f4b73fb72023f9a733973343deb83a40e"
assert runtime["sourceCommit"] == manifest["sourceCommit"] == identity["sourceCommit"] == result["approved_source_sha"]
assert identity["sourceTree"] == result["approved_source_tree"]
assert load("source-provenance.json")["sourceCommit"] == result["approved_source_sha"]
assert load("governance-seed.json")["sourceCommit"] == result["approved_source_sha"]
assert runtime["runId"] == identity["runId"] == result["actual_run_id"] != result["attempt_label"]
assert runtime["deploymentName"] == result["actual_deployment_name"]
assert runtime["deploymentId"] == result["actual_deployment_id"]
assert sha((root / "manifest.json").read_bytes()) == result["manifest_sha256"]
assert runtime["chainId"] == manifest["chainId"] == "31337"
assert load("indexer-config.json")["confirmations"] == result["confirmations"] == 2
assert result["canonical_run_directory"] == runtime["runtimeDir"]
assert result["actual_pgdata"] == runtime["runtimeDir"] + "/postgres/data"
assert result["actual_socket"] == "/tmp/dao-be09-" + runtime["runId"] + "-pg"
for row in load("critical-hashes.json"):
    assert row["match"] and row["sha256"] == row["expected"]
for row in load("receiver-file-provenance.json"):
    data = (root / row["payload"]).read_bytes()
    assert sha(data) == row["sha256"] and len(data) == row["bytes"]
for label in ("frontend", "api", "worker", "postgres", "anvil"):
    process = load(label + ".identity.json")
    snapshot = load("owned-live-process-snapshot.json")[label]
    assert process["runId"] == runtime["runId"] and process["runDir"] == runtime["runtimeDir"]
    assert process["pid"] == snapshot["pid"] and process["argv"] == snapshot["argv"]
    assert process["bootId"] == snapshot["boot_id"] and process["executable"] == snapshot["exe"]
assert not any(row["proc_exists"] or row["live_same_identity"] for row in load("owned-postcleanup-processes.json"))
for cid, login in ((7250380705, "LangXiTrum2005"), (7250396617, "LangXiTrum2005"), (7250559400, "daongocuong")):
    comment = load("github-comment-" + str(cid) + ".json")
    assert comment["id"] == cid and comment["user"]["login"] == login
    assert result["approved_source_sha"] in comment["body"]
    assert result["configuration_sha256"] in comment["body"]
    assert result["environment_sha256"] in comment["body"]
    assert datetime.fromisoformat(comment["created_at"].replace("Z", "+00:00")) < datetime.fromisoformat(result["final_critical_recheck_utc"])
start = datetime.fromisoformat(result["window"]["utc_start"].replace("Z", "+00:00"))
end = datetime.fromisoformat(result["window"]["utc_end"].replace("Z", "+00:00"))
for row in records:
    for key in ("utc", "utc_start", "utc_end", "utc_signal", "utc_wait_return", "utc_wait_recorded"):
        if key in row:
            assert start <= datetime.fromisoformat(row[key]) <= end
    if "utc_start" in row and "utc_end" in row:
        assert row["utc_start"] <= row["utc_end"]
    if " -EncodedCommand " in row.get("command", ""):
        decoded = base64.b64decode(row["command"].split(" -EncodedCommand ", 1)[1]).decode("utf-16-le")
        assert decoded == row["decoded_powershell"]
assert start < datetime.fromisoformat(result["lifecycle_finished_utc"]) < end
for name in ("windows-baseline-http", "windows-restored-http", "windows-wsl-chainid", "windows-wsl-api-health", "windows-wsl-governor-receipt"):
    text = (root / (name + "-stdout.txt")).read_text()
    assert "HTTP/1.1 200 OK" in text and "CURL_EXIT=0" in text
api, _ = json.JSONDecoder().raw_decode((root / "windows-wsl-api-health-stdout.txt").read_text().split("\n\n", 1)[1])
assert api["data"]["publication"] == "ready" and api["data"]["indexer"] == "synced"
assert api["context"]["deploymentId"] == runtime["deploymentName"]
assert api["context"]["sync"]["confirmations"] == "2"
rpc, _ = json.JSONDecoder().raw_decode((root / "windows-wsl-chainid-stdout.txt").read_text().split("\n\n", 1)[1])
assert rpc["result"] == "0x7a69"
receipt, _ = json.JSONDecoder().raw_decode((root / "windows-wsl-governor-receipt-stdout.txt").read_text().split("\n\n", 1)[1])
assert receipt["result"]["transactionHash"] == manifest["contracts"]["Governor"]["transactionHash"]
assert receipt["result"]["contractAddress"].lower() == manifest["contracts"]["Governor"]["address"].lower()
assert receipt["result"]["status"] == "0x1"
exit_evidence = load("foreground-serve-exit.json")
assert exit_evidence["signal"] == "SIGTERM" and exit_evidence["actual_direct_bash_wait_exit"] == result["actual_foreground_serve_exit"] == 143
assert "Vite: stopped" in (root / "wsl-serve-stdout.txt").read_text()
for service in ("API", "Indexer worker", "Anvil", "PostgreSQL"):
    assert service + ": stopped" in (root / "wsl-serve-stdout.txt").read_text()
assert result["post_shutdown_status_exit"] == 1 and result["narrow_down_exit"] == 0
assert result["baseline_windows_process"]["CommandLine"] == result["restored_windows_process"]["CommandLine"]
assert result["baseline_windows_process"]["ProcessId"] != result["restored_windows_process"]["ProcessId"]
for phase in ("baseline", "restored"):
    assert "ACTUAL_NODE_CONTROL_EXIT=-1" in (root / ("windows-" + phase + "-stdout.txt")).read_text()
final = by_label["Final original Windows state and protected separation"]["stdout"]
assert "CANDIDATE_LISTENER_COUNT=0" in final and '"Enabled":  false' in final
assert "BASELINE_OWNED_PID_PRESENT=False" in final and "RESTORED_OWNED_PID_PRESENT=False" in final
assert result["final_candidate_listener_count"] == 0 and result["final_shared_task_enabled"] is False
inventory = [line.split("  ", 1) for line in (root / "SHA256SUMS").read_text().splitlines()]
assert len(inventory) == len({name for _, name in inventory})
assert {name for _, name in inventory} == {p.name for p in root.iterdir() if p.is_file() and p.name != "SHA256SUMS"}
links = 0
json_files = 0
for path in root.iterdir():
    data = path.read_bytes()
    text = data.decode("utf-8")
    assert not re.search(r"-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|(?:postgres(?:ql)?://[^\s/:]+:)[^\s@]+@|(?:API_CURSOR_SECRET|PRIVATE_KEY|MNEMONIC)=[^\s]+", text), path
    assert not any(line.startswith(("<<<<<<< ", ">>>>>>> ")) for line in text.splitlines()), path
    if path.suffix == ".json":
        json.loads(text)
        json_files += 1
    if path.suffix == ".md":
        assert all(line == line.rstrip() for line in text.splitlines()), path
        for link in re.findall(r"\]\(([^)]+)\)", text):
            if not link.startswith(("https://", "http://")):
                assert (path.parent / link.split("#")[0]).exists(), (path, link)
            links += 1
for digest, name in inventory:
    assert sha((root / name).read_bytes()) == digest, name
check = subprocess.run(["git", "-C", str(root), "diff", "--check"], capture_output=True, text=True)
assert check.returncode == 0, check.stderr
print("TV3_ISSUE40_ACTUAL_LIFECYCLE_EVIDENCE_CHECK PASS: " + str(json_files) + " JSON; " + str(len(inventory)) + " payload checksums; " + str(links) + " Markdown links; source/tree/config/grants/run/chain/deployment/manifest/processes/actual exits/timestamps/original-state bindings; limited sensitive scan; git diff --check exit0. Offline validation only.")
