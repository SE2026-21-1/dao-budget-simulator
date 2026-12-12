#!/usr/bin/env python3
"""Small independent environment samples; never import or exercise SC10 code.

Usage: python3 independent-system-observations.py OUTPUT.json
Public fixed read-only RPC methods only; no credentials, retries, signing or
wallet/retained-state access. Short samples do not establish production bounds.
"""
import datetime
import hashlib
import http.client
import json
import math
import os
import pathlib
import platform
import ssl
import statistics
import sys
import tempfile
import time

HOST = "ethereum-sepolia-rpc.publicnode.com"
ENDPOINT = "https://" + HOST


def utc():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def stats(values):
    ordered = sorted(values)
    if not ordered:
        return {"n": 0}
    return {
        "n": len(ordered), "meanMs": statistics.mean(ordered),
        "medianMs": statistics.median(ordered),
        "p95Ms": ordered[math.ceil(.95 * len(ordered)) - 1],
        "p99Ms": ordered[math.ceil(.99 * len(ordered)) - 1],
        "maxMs": ordered[-1], "quantile": "nearest-rank; small-sample descriptive only",
    }


def snapshot():
    wanted = {"MemTotal", "MemAvailable", "SwapTotal", "SwapFree", "Dirty", "Writeback"}
    mem = {}
    for line in pathlib.Path("/proc/meminfo").read_text().splitlines():
        key, value = line.split(":", 1)
        if key in wanted:
            mem[key + "KiB"] = int(value.split()[0])
    vm = {}
    for line in pathlib.Path("/proc/vmstat").read_text().splitlines():
        key, value = line.split()
        if key in {"pswpin", "pswpout", "pgmajfault", "oom_kill", "pgpgin", "pgpgout"}:
            vm[key] = int(value)
    pressure = {kind: pathlib.Path("/proc/pressure/" + kind).read_text().splitlines()
                for kind in ("cpu", "memory", "io")}
    return {"utc": utc(), "monotonicNs": time.monotonic_ns(), "memory": mem,
            "vmCounters": vm, "pressure": pressure, "loadAvg": os.getloadavg(),
            "cpuCounters": pathlib.Path("/proc/stat").read_text().splitlines()[0]}


def collect(output):
    started = time.monotonic()
    report = {"schema": 1, "startedAt": utc(), "scope": "INDEPENDENT_ENVIRONMENT_ONLY",
              "endpoint": ENDPOINT, "runtime": platform.python_version(),
              "kernel": platform.release(), "logicalCPUs": os.cpu_count(),
              "before": snapshot(), "cpu": [], "scheduling": [], "persistence": [],
              "rpc": [], "resourceSamples": [], "errors": []}
    payload = bytes(1024 * 1024)
    for i in range(16):
        begin = time.perf_counter_ns()
        hashlib.sha256(payload).digest()
        report["cpu"].append({"sample": i, "workload": "SHA256 fixed 1MiB zeros",
                              "elapsedMs": (time.perf_counter_ns() - begin) / 1e6})
    del payload
    for i in range(100):
        begin = time.monotonic_ns()
        time.sleep(.005)
        elapsed = (time.monotonic_ns() - begin) / 1e6
        report["scheduling"].append({"sample": i, "requestedSleepMs": 5,
                                     "elapsedMs": elapsed, "overshootMs": max(0, elapsed - 5)})
    # New owned directory/files only; never retained journal/production store.
    with tempfile.TemporaryDirectory(prefix="tv4-independent-io-") as temp:
        directory = pathlib.Path(temp)
        fd = os.open(temp, os.O_RDONLY | os.O_DIRECTORY)
        report["filesystem"] = {"tempDevice": os.stat(temp).st_dev,
                                "outputDevice": output.parent.stat().st_dev,
                                "directoryMode": oct(directory.stat().st_mode & 0o777),
                                "fileMode": "0o600", "productionEquivalence": False}
        data = bytes(65536)
        try:
            for i in range(16):
                size = 4096 if i % 2 == 0 else 65536
                source, target = directory / "pending", directory / "published"
                begin = time.perf_counter_ns()
                with source.open("xb", buffering=0) as stream:
                    os.chmod(source, 0o600)
                    offset = 0
                    while offset < size:
                        offset += stream.write(memoryview(data)[offset:size])
                    os.fsync(stream.fileno())
                source.rename(target)
                os.fsync(fd)
                elapsed = (time.perf_counter_ns() - begin) / 1e6
                target.unlink()  # Cleanup outside measured persistence interval.
                report["persistence"].append({"sample": i, "bytes": size, "elapsedMs": elapsed,
                    "interval": "exclusive create/chmod/write/file-fsync/close/rename/directory-fsync"})
        finally:
            os.close(fd)
    # Fixed independent observations, not transaction retry or application transport.
    network_deadline = time.monotonic() + 25
    connection = None
    context = ssl.create_default_context()
    for i in range(30):
        remaining = network_deadline - time.monotonic()
        if remaining <= .1:
            report["errors"].append({"stage": "network_experiment", "code": "EXPERIMENT_DEADLINE"})
            break
        cold = i < 6 or connection is None or connection.sock is None
        row = {"sample": i, "connection": "cold" if cold else "reused",
               "method": "eth_chainId" if i % 2 == 0 else "eth_blockNumber", "utc": utc()}
        begin = time.perf_counter_ns()
        try:
            if cold:
                if connection is not None:
                    connection.close()
                connection = http.client.HTTPSConnection(HOST, timeout=min(2, remaining), context=context)
                connection.connect()
                row["dnsTcpTlsMs"] = (time.perf_counter_ns() - begin) / 1e6
            connection.sock.settimeout(min(2, max(.1, network_deadline - time.monotonic())))
            row["requestOffsetMs"] = (time.perf_counter_ns() - begin) / 1e6
            request = {"jsonrpc": "2.0", "id": i + 1, "method": row["method"], "params": []}
            connection.request("POST", "/", json.dumps(request), {"Content-Type": "application/json"})
            response = connection.getresponse()
            body = response.read(65537)
            row["httpStatus"] = response.status
            if len(body) > 65536:
                raise ValueError("bounded public response exceeded")
            decoded = json.loads(body)
            if decoded.get("id") != i + 1 or decoded.get("error"):
                raise ValueError("public response identity/error")
            result = decoded.get("result")
            if not isinstance(result, str) or not result.startswith("0x"):
                raise ValueError("public response type")
            int(result, 16)
            if row["method"] == "eth_chainId" and int(result, 16) != 11155111:
                raise ValueError("public chain identity")
            if response.status != 200:
                raise ValueError("public HTTP status")
            row.update(status="OK", result=result)
        except (OSError, ValueError, http.client.HTTPException) as exc:
            row.update(status="ERROR", errorClass=type(exc).__name__)
            # No raw exception/stderr/headers or automatic retry.
            if connection is not None:
                connection.close()
            connection = None
        row["elapsedMs"] = (time.perf_counter_ns() - begin) / 1e6
        report["rpc"].append(row)
        report["resourceSamples"].append(snapshot())
    if connection is not None:
        connection.close()
    report["after"] = snapshot()
    report["elapsedSeconds"] = time.monotonic() - started
    report["completedAt"] = utc()
    report["statistics"] = {
        "cpu": stats([r["elapsedMs"] for r in report["cpu"]]),
        "schedulerOvershoot": stats([r["overshootMs"] for r in report["scheduling"]]),
        "persistence4KiB": stats([r["elapsedMs"] for r in report["persistence"] if r["bytes"] == 4096]),
        "persistence64KiB": stats([r["elapsedMs"] for r in report["persistence"] if r["bytes"] == 65536]),
        **{"rpc" + group.title(): stats([r["elapsedMs"] for r in report["rpc"]
              if r["status"] == "OK" and r["connection"] == group]) for group in ("cold", "reused")},
    }
    report["limitations"] = [
        "No SC10 imports, controller, authority, wallet, signing, payload or retained-state access.",
        "Sequential low-load host observations; no production installation equivalence or application R estimate.",
        "RPC elapsed includes connection when cold; dnsTcpTls/requestOffset are nested, never add twice.",
        "2s socket timeout is not a total-call/DNS/physical-termination bound;25s deadline checked between attempts.",
        "Read-only methods only; no automatic retry; errors remain in raw records and not successful-latency quantiles.",
        "Small samples/short window: descriptive quantiles, no tail/correlation/finality/long-term stability qualification.",
        "Persistence includes file and directory fsync, excludes unlink cleanup; generic disposable files only.",
        "CPU work-unit and scheduler overshoot cannot be mapped to controller/startup/abort costs or summed into R.",
    ]
    output.write_text(json.dumps(report, indent=2) + "\n")
    return report


if __name__ == "__main__":
    result = collect(pathlib.Path(sys.argv[1]))
    print(json.dumps({"completedAt": result["completedAt"], "samples": {
        "cpu": len(result["cpu"]), "scheduling": len(result["scheduling"]),
        "persistence": len(result["persistence"]), "rpc": len(result["rpc"])},
        "statistics": result["statistics"], "errors": result["errors"]}, indent=2))
