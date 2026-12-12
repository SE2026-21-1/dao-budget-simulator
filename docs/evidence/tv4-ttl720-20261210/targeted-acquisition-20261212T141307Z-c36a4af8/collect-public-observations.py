"""Public metadata/known-anchor observations only; no SC10 imports or transactions."""
import datetime
import json
import math
import os
from pathlib import Path
import platform
import stat
import subprocess
import time
import urllib.request

ROOT = Path(__file__).resolve().parent
CONFIG = json.loads((ROOT / "test-config.json").read_text())
INPUTS = json.loads((ROOT / "inputs.json").read_text())
START = time.monotonic()
START_UTC = datetime.datetime.now(datetime.timezone.utc).isoformat()
OBSERVATIONS = []


def utc():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def save(name, value):
    with (ROOT / name).open("w") as stream:
        json.dump(value, stream, indent=2)
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())


def record(value):
    OBSERVATIONS.append(value)
    save("raw-samples.json", {"startedAt": START_UTC, "observations": OBSERVATIONS})


def metadata(path, label):
    info = path.stat()
    fs = subprocess.run(
        ["stat", "-f", "-c", "%T|%t|%S", str(path)],
        check=True, capture_output=True, text=True, timeout=3,
    ).stdout.strip().split("|")
    return {"kind": "filesystem-metadata", "label": label, "utc": utc(),
            "device": info.st_dev, "uid": info.st_uid, "gid": info.st_gid,
            "mode": oct(stat.S_IMODE(info.st_mode)), "bytes": info.st_size,
            "filesystemType": fs[0], "filesystemMagic": fs[1],
            "filesystemBlockSize": int(fs[2]),
            "productionStoreInspected": False, "cacheControlled": False}


# Ignore proxy environment configuration; no credentials or environment dump.
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def rpc(method, params):
    if method not in ("eth_chainId", "eth_getBlockByNumber"):
        raise ValueError("METHOD_NOT_ALLOWED")
    request_id = 1 + sum(x.get("kind") == "rpc" for x in OBSERVATIONS)
    payload = {"jsonrpc": "2.0", "id": request_id, "method": method, "params": params}
    entry = {"kind": "rpc", "request": payload, "startedAt": utc(),
             "endpoint": CONFIG["endpoint"], "retry": False}
    begin = time.monotonic()
    try:
        request = urllib.request.Request(
            CONFIG["endpoint"], data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"}, method="POST",
        )
        with OPENER.open(request, timeout=CONFIG["socketTimeoutSeconds"]) as response:
            raw = response.read(CONFIG["responseMaxBytes"] + 1)
            entry["httpStatus"] = response.status
        if len(raw) > CONFIG["responseMaxBytes"]:
            entry["responseComplete"] = False
            raise ValueError("RESPONSE_LIMIT")
        decoded = json.loads(raw)
        entry["response"] = decoded
        entry["responseComplete"] = True
        if decoded.get("id") != request_id or "error" in decoded or decoded.get("result") is None:
            raise ValueError("RPC_RESPONSE_NOT_ACCEPTED")
        entry["status"] = "OK"
        return decoded["result"]
    except Exception as error:
        entry["status"] = "ERROR"
        entry["errorClass"] = type(error).__name__
        raise
    finally:
        entry["completedAt"] = utc()
        entry["elapsedMs"] = (time.monotonic() - begin) * 1000
        record(entry)


def stats(samples):
    values = sorted(float(row["elapsedMs"]) for row in samples)
    if not values:
        return {"n": 0}
    return {"n": len(values), "meanMs": sum(values) / len(values),
            "medianMs": (values[(len(values)-1)//2] + values[len(values)//2]) / 2,
            "p95Ms": values[math.ceil(len(values)*.95)-1],
            "p99Ms": values[math.ceil(len(values)*.99)-1], "maxMs": values[-1],
            "quantile": "nearest-rank descriptive; not a bound"}


result = {"classification": "INCONCLUSIVE", "qualifiedR": None,
          "timingDisposition": "TIMING_NO_GO", "productionEquivalence": False}
exit_code = 1
try:
    checkout = ROOT.parents[3]
    file_rows = [metadata(checkout, "public-checkout"), metadata(ROOT, "campaign-directory"),
                 metadata(ROOT / "evidence-preflight.json", "durable-evidence-preflight")]
    for row in file_rows:
        record(row)
    fs_pass = (all(row["uid"] == os.getuid() for row in file_rows)
               and file_rows[1]["mode"] == "0o700"
               and file_rows[2]["mode"] == "0o600"
               and len({row["device"] for row in file_rows}) == 1)
    result["FS_METADATA"] = "PASS" if fs_pass else "FAIL"
    # Preserve historical cohorts separately. Missing historical error detail is explicit.
    later = INPUTS["laterRpc"]
    cold = [row for row in later if row["connection"] == "cold" and row["status"] == "OK"]
    reused = [row for row in later if row["connection"] == "reused" and row["status"] == "OK"]
    reused_report = {"historical43": stats(INPUTS["historicalRpc"]["requests"]),
                     "cold": stats(cold), "reused": stats(reused),
                     "laterErrors": [row for row in later if row["status"] != "OK"],
                     "historicalErrorDetail": "Not recorded per request in original dataset; not inferred",
                     "pooledStatistic": None, "newLatencyBenchmark": False}
    save("dataset-separation.json", reused_report)
    result["DATASET_SEPARATION"] = "PASS" if [reused_report[x]["n"] for x in ["historical43", "cold", "reused"]] == [43, 6, 24] else "FAIL"
    chain = rpc("eth_chainId", [])
    anchor = CONFIG["anchor"]
    first = rpc("eth_getBlockByNumber", [anchor["number"], False])
    finalized = rpc("eth_getBlockByNumber", ["finalized", False])
    second = rpc("eth_getBlockByNumber", [anchor["number"], False])
    anchor_pass = (int(chain, 16) == CONFIG["chainId"]
                   and first["hash"] == second["hash"] == anchor["hash"]
                   and first["number"] == second["number"] == anchor["number"]
                   and int(finalized["number"], 16) >= int(anchor["number"], 16))
    result["ANCHOR_OBSERVATION"] = "PASS" if anchor_pass else "FAIL"
    result["anchor"] = {"number": anchor["number"], "hash": anchor["hash"]}
    result["reportedFinalized"] = {"number": finalized["number"], "hash": finalized["hash"]}
    result["receiptObservation"] = "NOT_APPLICABLE_NO_NEW_ADMISSIBLE_RECEIPT_IDENTITY_SELECTED"
    result["inclusionLatency"] = "NOT_MEASURED_NO_SUBMISSION_TIMESTAMP"
    result["independentConsensusProof"] = False
    passed = all(result[k] == "PASS" for k in ["FS_METADATA", "DATASET_SEPARATION", "ANCHOR_OBSERVATION"])
    result["classification"] = "PASS_SUPPORTING_OBSERVATIONS_ONLY" if passed else "FAIL"
    exit_code = 0 if passed else 1
except Exception as error:
    result["errorClass"] = type(error).__name__
    result["classification"] = "PARTIAL" if OBSERVATIONS else "INCONCLUSIVE"
finally:
    result["exitCode"] = exit_code
    result["rawObservationCount"] = len(OBSERVATIONS)
    result["newRpcCalls"] = sum(row.get("kind") == "rpc" for row in OBSERVATIONS)
    result["elapsedSeconds"] = time.monotonic() - START
    result["scopeLimits"] = ["No intended execution path or production store touched",
                             "Single public RPC observation, no independent consensus client proof",
                             "No receipt/inclusion/completion/continuity or finite-tail qualification",
                             "No R/H/U/TTL/margin/allowance change"]
    save("result.json", result)
    save("timestamps.json", {"startedAt": START_UTC, "completedAt": utc(),
                             "elapsedSeconds": result["elapsedSeconds"]})
    print(json.dumps(result))
raise SystemExit(exit_code)
