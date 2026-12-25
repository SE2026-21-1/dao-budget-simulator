"""Isolated failure fixtures, not a substitute for the real GitHub/Nginx deployment."""
import contextlib
import copy
from email.message import Message
import fcntl
import hashlib
import http.server
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import tempfile
import threading
import time
import types
import unittest
from unittest.mock import patch
import urllib.error
import zipfile

spec = importlib.util.spec_from_file_location("frontend_cd_agent", Path(__file__).with_name("agent.py"))
agent = importlib.util.module_from_spec(spec)
spec.loader.exec_module(agent)
SHA = "a" * 40
INDEX = b'''<!doctype html><html><head>
<script type="module" crossorigin src="/assets/index.js"></script>
<link rel="stylesheet" href="/assets/index.css"></head><body>
<div id="root"></div><script src="/runtime-config.js"></script></body></html>'''


def zip_bytes(changes=None, extra=()):
    files = {"frontend/dist/index.html": INDEX,
             "frontend/dist/assets/index.js": b'console.log("fixture");',
             "frontend/dist/assets/index.css": b'body{color:green}',
             "frontend/dist/runtime-config.js": b'// original local Vite placeholder\n',
             "reports/commit.txt": (SHA + "\n").encode(),
             "reports/event-sha.txt": (SHA + "\n").encode()}
    for name, value in (changes or {}).items():
        if value is None:
            files.pop(name, None)
        else:
            files[name] = value
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_STORED) as archive:
        for name, value in files.items():
            archive.writestr(name, value)
        for name, value in extra:
            archive.writestr(name, value)
    return output.getvalue()


def identity(data, number=1):
    return {"sha": SHA, "run_id": 100 + number, "run_number": number, "artifact_id": 200 + number,
            "digest": "sha256:" + hashlib.sha256(data).hexdigest(), "size": len(data)}


def policy(root="/opt/dao-frontend", ident=None):
    ident = ident or identity(zip_bytes())
    return {"repository": agent.REPOSITORY, "workflow_id": 999, "workflow_path": agent.WORKFLOW,
            "trusted_workflow_blob": "b" * 40, "approved_sha": ident["sha"],
            "approved_run_id": ident["run_id"], "approved_artifact_id": ident["artifact_id"],
            "approved_digest": ident["digest"], "approved_run_number": ident["run_number"],
            "approved_size": ident["size"], "allow_pinned_source": False,
            "runtime_mode": "fixture-preview", "root": str(root), "smoke_url": "http://127.0.0.1:8080",
            "token_file": "/etc/dao-frontend-cd/github-token", "download_uid": 65534}


ORIGIN = "https://dao-budget-simulator.xyz"
PREVIEW = "https://fe-preview.dao-budget-simulator.xyz"


def live_runtime(sepolia=False, wallet=False):
    runtime = {"VITE_DATA_SOURCE": "live", "VITE_API_BASE_URL": "https://api.dao-budget-simulator.xyz",
               "VITE_CHAIN_ID": "11155111" if sepolia else "31337",
               "VITE_CHAIN_NAME": "Sepolia" if sepolia else "Anvil",
               "VITE_DEPLOYMENT_ID": "test-sepolia-v1" if sepolia else "dao-demo-anvil",
               "VITE_GOVERNOR_ADDRESS": "0x" + "a" * 40, "VITE_TIMELOCK_ADDRESS": "0x" + "b" * 40,
               "VITE_GOV_TOKEN_ADDRESS": "0x" + "c" * 40, "VITE_TREASURY_ADDRESS": "0x" + "d" * 40,
               "VITE_BUD_TOKEN_ADDRESS": "0x" + "e" * 40}
    if wallet:
        if sepolia:
            runtime.update(VITE_RPC_URL="https://ethereum-sepolia-rpc.publicnode.com",
                           VITE_EXPLORER_URL="https://sepolia.etherscan.io")
        else:
            runtime["VITE_RPC_URL"] = "https://rpc.dao-budget-simulator.xyz"
    return runtime


def api_payloads(runtime):
    context = {"chainId": runtime["VITE_CHAIN_ID"], "deploymentId": runtime["VITE_DEPLOYMENT_ID"],
               "dataKind": "chain", "sync": {"status": "synced", "confirmations": "2"}, "asOfBlock": "19",
               "asOfBlockHash": "0x" + "f" * 64, "asOfTimestamp": "1792300000",
               "snapshotRevision": "a530b6f7-ce29-49db-a212-8dbb472dd747"}
    health = {"status": "ok", "database": "up", "indexer": "synced", "publication": "ready",
              "publicationBlock": "19", "projectionStatus": "current", "projectionLagBlocks": "0",
              "rawDecodeComplete": True}
    summary = {"governance": {"governor": runtime["VITE_GOVERNOR_ADDRESS"], "timelock": runtime["VITE_TIMELOCK_ADDRESS"],
                              "govToken": {"address": runtime["VITE_GOV_TOKEN_ADDRESS"]}},
               "treasury": {"address": runtime["VITE_TREASURY_ADDRESS"],
                            "token": {"address": runtime["VITE_BUD_TOKEN_ADDRESS"]}}}
    return {"context": context, "data": health}, {"context": copy.deepcopy(context), "data": summary}


def response(payload, origin=ORIGIN, status=200):
    stream = io.BytesIO(agent.json_bytes(payload))
    stream.status = status
    stream.headers = Message()
    stream.headers["Content-Type"] = "application/json; charset=utf-8"
    if origin is not None:
        stream.headers["Access-Control-Allow-Origin"] = origin
    return stream


class FixtureGitHub(agent.GitHub):
    """Deterministic authenticated API payloads for rejection tests only."""
    def __init__(self, config):
        super().__init__("fixture-secret-never-log")
        sha, run_id, artifact_id = config["approved_sha"], config["approved_run_id"], config["approved_artifact_id"]
        artifact = {"id": artifact_id, "name": "tv4-frontend-" + sha, "expired": False,
                    "digest": config["approved_digest"], "size_in_bytes": len(zip_bytes()),
                    "expires_at": "2099-01-01T00:00:00Z", "workflow_run": {"id": run_id, "head_sha": sha, "head_branch": "Dev"}}
        self.values = {"branches/Dev": {"commit": {"sha": sha}},
                       "contents/" + agent.WORKFLOW + "?ref=" + sha: {"type": "file", "sha": config["trusted_workflow_blob"]},
                       "contents/" + agent.RUNTIME_PATH + "?ref=" + sha: {"type": "file", "sha": agent.RUNTIME_BLOB},
                       "actions/workflows/999": {"id": 999, "path": agent.WORKFLOW, "state": "active"},
                       "actions/runs/" + str(run_id): {"id": run_id, "workflow_id": 999, "path": agent.WORKFLOW,
                           "head_sha": sha, "head_branch": "Dev", "event": "push", "pull_requests": [],
                           "repository": {"full_name": agent.REPOSITORY}, "head_repository": {"full_name": agent.REPOSITORY},
                           "status": "completed", "conclusion": "success", "run_number": 1, "run_attempt": 1},
                       "actions/runs/%d/attempts/1/jobs?per_page=100&page=1" % run_id:
                           {"total_count": 1, "jobs": [{"name": "Publish tested release image set", "status": "completed", "conclusion": "success"}]},
                       "actions/runs/%d/artifacts?per_page=100&page=1" % run_id: {"total_count": 1, "artifacts": [copy.deepcopy(artifact)]},
                       "actions/artifacts/" + str(artifact_id): artifact}

    def api(self, endpoint):
        return copy.deepcopy(self.values[endpoint])


class PolicyAndTrustTests(unittest.TestCase):
    def test_explicit_pin_schema_and_sha_digest(self):
        for key, value in (("approved_sha", "A" * 40), ("approved_sha", "a" * 39),
                           ("approved_digest", "sha256:" + "f" * 63), ("workflow_id", True),
                           ("repository", "attacker/repo"), ("runtime_mode", "live"),
                           ("allow_pinned_source", "yes"), ("smoke_url", "https://example.com"),
                           ("smoke_url", "http://user:secret@127.0.0.1:8080"), ("download_uid", 0)):
            with self.subTest(key=key, value=value):
                value_policy = policy()
                value_policy[key] = value
                with self.assertRaises(agent.Rejected):
                    agent.validate_policy(value_policy)
        with self.assertRaises(agent.Rejected):
            agent.strict_json(b'{"approved_sha":1,"approved_sha":2}')

    def test_dev_run_and_gate_rejections(self):
        config = policy()
        key = "actions/runs/" + str(config["approved_run_id"])
        for field, bad in (("head_sha", "c" * 40), ("head_branch", "main"), ("head_branch", "feature/pr"),
                           ("event", "pull_request"), ("status", "in_progress"), ("conclusion", "failure"),
                           ("conclusion", "cancelled"),
                           ("workflow_id", 888), ("path", "evil.yml"),
                           ("head_repository", {"full_name": "fork/repo"}), ("repository", {"full_name": "fork/repo"})):
            with self.subTest(field=field, bad=bad):
                github = FixtureGitHub(config)
                github.values[key][field] = bad
                with self.assertRaises(agent.Rejected):
                    github.verify(config)
        for conclusion in ("failure", "skipped", None):
            github = FixtureGitHub(config)
            jobs = github.values["actions/runs/%d/attempts/1/jobs?per_page=100&page=1" % config["approved_run_id"]]
            jobs["jobs"][0]["conclusion"] = conclusion
            with self.assertRaises(agent.Rejected):
                github.verify(config)

    def test_explicit_pinned_dev_source_only(self):
        config = policy()
        github = FixtureGitHub(config)
        github.values["branches/Dev"]["commit"]["sha"] = "d" * 40
        with self.assertRaises(agent.Rejected):
            github.verify(config)
        config["allow_pinned_source"] = True
        github.values["compare/" + SHA + "..." + "d" * 40 + agent.COMPARE_PAGE] = {"status": "ahead", "merge_base_commit": {"sha": SHA}}
        self.assertEqual(github.verify(config)["sha"], SHA)
        github.values["actions/runs/101"]["head_branch"] = "main"
        with self.assertRaises(agent.Rejected):
            github.verify(config)

    def test_push_associated_with_pr_is_not_a_pr_event(self):
        config = policy()
        github = FixtureGitHub(config)
        github.values["actions/runs/101"]["pull_requests"] = [{"number": 52}]
        self.assertEqual(github.verify(config)["run_id"], 101)
        github.values["actions/runs/101"]["event"] = "pull_request"
        with self.assertRaises(agent.Rejected):
            github.verify(config)

    def test_source_history_downgrade_or_divergence_is_rejected(self):
        config = policy()
        github = FixtureGitHub(config)
        baseline = "e" * 40
        key = "compare/" + baseline + "..." + SHA + agent.COMPARE_PAGE
        for status in ("behind", "diverged", "identical"):
            github.values[key] = {"status": status, "merge_base_commit": {"sha": baseline}}
            with self.assertRaises(agent.Rejected):
                github.verify(config, baseline)
        github.values[key] = {"status": "ahead", "merge_base_commit": {"sha": baseline}}
        self.assertEqual(github.verify(config, baseline)["sha"], SHA)
        github.values["branches/Dev"]["commit"]["sha"] = "d" * 40
        config["allow_pinned_source"] = True
        github.values["compare/" + SHA + "..." + "d" * 40 + agent.COMPARE_PAGE] = {"status": "diverged", "merge_base_commit": {"sha": baseline}}
        with self.assertRaises(agent.Rejected):
            github.verify(config)

    def test_source_blobs_and_workflow_identity_never_auto_update(self):
        config = policy()
        for key, field in (("contents/" + agent.WORKFLOW + "?ref=" + SHA, "sha"),
                           ("contents/" + agent.RUNTIME_PATH + "?ref=" + SHA, "sha"),
                           ("actions/workflows/999", "path")):
            github = FixtureGitHub(config)
            github.values[key][field] = "changed"
            with self.assertRaises(agent.Rejected):
                github.verify(config)

    def test_artifact_membership_digest_size_expiry(self):
        config = policy()
        artifact_key = "actions/artifacts/201"
        list_key = "actions/runs/101/artifacts?per_page=100&page=1"
        for field, bad in (("id", 9999), ("name", "release-" + SHA), ("digest", "sha256:" + "0" * 64),
                           ("expired", True), ("expires_at", "2000-01-01T00:00:00Z"),
                           ("expires_at", "not-a-date"), ("size_in_bytes", agent.MAX_ARCHIVE + 1),
                           ("size_in_bytes", 0), ("workflow_run", {"id": 777, "head_sha": SHA, "head_branch": "Dev"})):
            with self.subTest(field=field):
                github = FixtureGitHub(config)
                github.values[artifact_key][field] = bad
                github.values[list_key]["artifacts"] = [copy.deepcopy(github.values[artifact_key])]
                with self.assertRaises(agent.Rejected):
                    github.verify(config)
        github = FixtureGitHub(config)
        github.values[list_key] = {"total_count": 0, "artifacts": []}
        with self.assertRaises(agent.Rejected):
            github.verify(config)
        github = FixtureGitHub(config)
        github.values[artifact_key]["size_in_bytes"] += 1
        with self.assertRaises(agent.Rejected):
            github.verify(config)

    def test_incomplete_api_page_fails_closed(self):
        github = FixtureGitHub(policy())
        github.values["actions/runs/101/artifacts?per_page=100&page=1"]["total_count"] = 2
        with self.assertRaises(agent.Rejected):
            github.verify(policy())

    def test_timeouts_rate_limits_and_no_credential_redirect(self):
        github = agent.GitHub("secret-value")
        for failure in (TimeoutError(), urllib.error.HTTPError("redacted", 429, "limited", {}, None),
                        urllib.error.HTTPError("redacted", 403, "forbidden", {}, None),
                        urllib.error.HTTPError("redacted", 302, "redirect", {"Location": "https://attacker.example/"}, None)):
            with self.subTest(error=type(failure).__name__), patch.object(github.opener, "open", side_effect=failure):
                with self.assertRaises(agent.Rejected) as result:
                    github.response("https://api.github.com/repos/example")
                self.assertNotIn("secret-value", str(result.exception))
        response = types.SimpleNamespace(status=200, headers={"X-RateLimit-Remaining": "0"})
        with patch.object(github.opener, "open", return_value=response), self.assertRaises(agent.Rejected):
            github.response("https://api.github.com/repos/example")
        with self.assertRaises(agent.Rejected):
            github.response("https://attacker.example/token")

    def test_signed_download_redirect_strips_token(self):
        github = agent.GitHub("secret-value")
        signed = "https://artifact.blob.core.windows.net/archive?signature=fixture"
        redirect = urllib.error.HTTPError("redacted", 302, "redirect", {"Location": signed}, None)
        response = types.SimpleNamespace(status=200, headers={})
        with patch.object(github.opener, "open", side_effect=[redirect, response]) as opened:
            self.assertIs(github.response("https://api.github.com/repos/example/zip"), response)
        first, second = [call.args[0] for call in opened.call_args_list]
        self.assertIn("Authorization", first.headers)
        self.assertNotIn("Authorization", second.headers)

    def test_download_enforces_exact_bytes_and_sha(self):
        data = zip_bytes()
        ident = identity(data)
        github = agent.GitHub("fixture")
        for body, declared in ((data + b"extra", len(data)), (data[:-1], len(data)),
                               (b"X" + data[1:], len(data)), (data, len(data) + 1)):
            stream = io.BytesIO(body)
            stream.headers = {"Content-Length": str(declared)}
            with patch.object(github, "response", return_value=stream), self.assertRaises(agent.Rejected):
                github.download(ident, io.BytesIO())


class LiveRuntimeTests(unittest.TestCase):
    def test_explicit_policy_and_public_url(self):
        live = dict(policy(), runtime_mode="live", approved_runtime=live_runtime(sepolia=True), public_url=ORIGIN)
        agent.validate_policy(live)
        agent.validate_policy(dict(policy(), public_url=PREVIEW))
        agent.validate_policy(dict(live, public_url=PREVIEW, approved_runtime=live_runtime()))
        for bad in (dict(policy(), public_url=ORIGIN), dict(live, approved_runtime=live_runtime()),
                    dict(live, runtime_mode="fixture-preview"),
                    {key: item for key, item in live.items() if key != "public_url"},
                    {key: item for key, item in live.items() if key != "approved_runtime"},
                    dict(live, approved_runtime=None), dict(live, public_url=ORIGIN + "/"),
                    dict(live, public_url=ORIGIN + ".invalid"), dict(live, public_url="http://dao-budget-simulator.xyz"),
                    dict(policy(), public_url=PREVIEW + "?key=secret")):
            with self.assertRaises(agent.Rejected):
                agent.validate_policy(bad)

    def test_reject_mixed_scope_credentials_and_incomplete_identity(self):
        runtime = live_runtime()
        for key in runtime:
            with self.subTest(missing=key), self.assertRaises(agent.Rejected):
                agent.validate_runtime({k: v for k, v in runtime.items() if k != key})
        for key, value in (("VITE_API_BASE_URL", "https://api.dao-budget-simulator.xyz/api"),
                           ("VITE_API_BASE_URL", "https://api.dao-budget-simulator.xyz?token=private"),
                           ("VITE_API_BASE_URL", "https://api.dao-budget-simulator.xyz.invalid"),
                           ("VITE_CHAIN_ID", 31337), ("VITE_CHAIN_ID", "1"), ("VITE_CHAIN_NAME", "Sepolia"),
                           ("VITE_DATA_SOURCE", "fixture"), ("VITE_DEPLOYMENT_ID", "other"),
                           ("VITE_PRIVATE_KEY", "private"), ("VITE_RPC_URL", "https://rpc.dao-budget-simulator.xyz/key"),
                           ("VITE_RPC_URL", "https://user:pass@rpc.dao-budget-simulator.xyz"),
                           ("VITE_RPC_URL", "https://ethereum-sepolia-rpc.publicnode.com"),
                           ("VITE_EXPLORER_URL", "https://sepolia.etherscan.io"),
                           ("VITE_GOV_TOKEN_ADDRESS", runtime["VITE_BUD_TOKEN_ADDRESS"]),
                           ("VITE_GOVERNOR_ADDRESS", "0x" + "0" * 40), ("VITE_TIMELOCK_ADDRESS", "0x123"),
                           ("VITE_TREASURY_ADDRESS", "0x" + "Z" * 40)):
            with self.subTest(field=key), self.assertRaises(agent.Rejected):
                agent.validate_runtime({**runtime, key: value})
        sepolia = live_runtime(sepolia=True)
        for name in ("dao-demo-anvil", "1", "", "x\n", "a" * 129, "x?token=private", "x</script>"):
            with self.assertRaises(agent.Rejected):
                agent.validate_runtime(dict(sepolia, VITE_DEPLOYMENT_ID=name))
        with self.assertRaises(agent.Rejected):
            agent.validate_runtime(dict(sepolia, VITE_RPC_URL="https://ethereum-sepolia-rpc.publicnode.com"))
        with self.assertRaises(agent.Rejected):
            agent.validate_runtime(dict(sepolia, VITE_EXPLORER_URL="https://sepolia.etherscan.io/?token=secret"))

    def test_api_scope_cors_pinned_summary_and_optional_rpc(self):
        for sepolia in (False, True):
            for wallet in (False, True):
                runtime = live_runtime(sepolia, wallet)
                agent.validate_runtime(runtime)
                responses = [response(data) for data in api_payloads(runtime)]
                if wallet:
                    origin = "*" if sepolia else ORIGIN
                    options = response(None, origin, 204)
                    options.headers["Access-Control-Allow-Headers"] = "Content-Type"
                    responses.extend([options, response({"jsonrpc": "2.0", "id": 1,
                                      "result": "0xaa36a7" if sepolia else "0x7a69"}, origin)])
                with patch.object(agent.urllib.request.OpenerDirector, "open", side_effect=responses) as opened:
                    agent.verify_api(ORIGIN, runtime)
                requests = [call.args[0] for call in opened.call_args_list]
                self.assertEqual(len(requests), 4 if wallet else 2)
                for request in requests:
                    self.assertEqual(request.get_header("Origin"), ORIGIN)
                    self.assertNotIn("Authorization", request.headers)
                query = "?chainId=%s&deploymentId=%s" % (runtime["VITE_CHAIN_ID"], runtime["VITE_DEPLOYMENT_ID"])
                self.assertEqual(requests[0].full_url, runtime["VITE_API_BASE_URL"] + "/api/health" + query)
                self.assertEqual(requests[1].full_url, runtime["VITE_API_BASE_URL"] + "/api/summary" + query +
                                 "&asOfBlock=19&asOfBlockHash=0x" + "f" * 64)
                if wallet:
                    self.assertEqual(requests[2].get_method(), "OPTIONS")
                    self.assertEqual(requests[3].full_url, runtime["VITE_RPC_URL"])
                    self.assertEqual(json.loads(requests[3].data),
                                     {"jsonrpc": "2.0", "method": "eth_chainId", "params": [], "id": 1})

    def test_wrong_network_or_rpc_cors(self):
        runtime = live_runtime(wallet=True)
        for allow, chain in (("Content-Type", "0x1"), ("X-Other", "0x7a69")):
            options = response(None, status=204)
            options.headers["Access-Control-Allow-Headers"] = allow
            replies = [response(data) for data in api_payloads(runtime)]
            replies += [options, response({"jsonrpc": "2.0", "id": 1, "result": chain})]
            with patch.object(agent.urllib.request.OpenerDirector, "open", side_effect=replies), self.assertRaises(agent.Rejected):
                agent.verify_api(ORIGIN, runtime)

    def test_api_health_or_summary_must_match_real_chain_snapshot(self):
        runtime = live_runtime()
        for index in (0, 1):
            for key, value in (("chainId", 31337), ("deploymentId", "other"), ("dataKind", "synthetic"),
                               ("sync", {"status": "lagging"}), ("asOfBlockHash", "0x" + "1" * 64),
                               ("snapshotRevision", "other")):
                replies = api_payloads(runtime)
                replies[index]["context"][key] = value
                with self.subTest(endpoint=index, key=key), patch.object(
                        agent.urllib.request.OpenerDirector, "open", side_effect=[response(data) for data in replies]), \
                        self.assertRaises(agent.Rejected):
                    agent.verify_api(ORIGIN, runtime)
            for cors in (None, "*", ORIGIN + ".invalid", "duplicate"):
                replies = [response(data) for data in api_payloads(runtime)]
                if cors == "duplicate":
                    replies[index].headers["Access-Control-Allow-Origin"] = ORIGIN
                else:
                    replies[index] = response(api_payloads(runtime)[index], cors)
                with self.subTest(cors=cors), patch.object(agent.urllib.request.OpenerDirector, "open", side_effect=replies), \
                        self.assertRaises(agent.Rejected):
                    agent.verify_api(ORIGIN, runtime)
        for key, value in (("status", "degraded"), ("database", "down"), ("indexer", "lagging"),
                           ("publication", "not_ready"), ("publicationBlock", "18"), ("projectionStatus", "lagging"),
                           ("projectionLagBlocks", "1"), ("rawDecodeComplete", False)):
            health, _ = api_payloads(runtime)
            health["data"][key] = value
            with self.subTest(key=key), patch.object(agent.urllib.request.OpenerDirector, "open", side_effect=[response(health)]), \
                    self.assertRaises(agent.Rejected):
                agent.verify_api(ORIGIN, runtime)

    def test_each_contract_role_is_checked(self):
        runtime = live_runtime()
        for key in ("VITE_GOVERNOR_ADDRESS", "VITE_TIMELOCK_ADDRESS", "VITE_TREASURY_ADDRESS",
                    "VITE_GOV_TOKEN_ADDRESS", "VITE_BUD_TOKEN_ADDRESS"):
            actual = {**runtime, key: "0x" + "1" * 40}
            replies = [response(data) for data in api_payloads(actual)]
            with self.subTest(key=key), patch.object(agent.urllib.request.OpenerDirector, "open", side_effect=replies), \
                    self.assertRaises(agent.Rejected):
                agent.verify_api(ORIGIN, runtime)

    def test_live_requires_guarded_build_and_detects_rehashed_runtime_substitution(self):
        runtime = live_runtime()
        for marker in (None, b"optional", b"required\n"):
            data = zip_bytes({"reports/runtime-mode.txt": marker})
            approval = dict(identity(data), approved_runtime=runtime)
            with tempfile.TemporaryDirectory() as root:
                target = Path(root) / "release"
                if marker != b"required\n":
                    with self.assertRaises(agent.Rejected):
                        agent.build_release(io.BytesIO(data), approval, target)
                    continue
                agent.build_release(io.BytesIO(data), approval, target)
                script = (target / "runtime-config.js").read_bytes()
                self.assertEqual(script, b"globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze(" +
                                 json.dumps(runtime, separators=(",", ":"), sort_keys=True).encode() + b");\n")
                self.assertEqual(json.loads((target / "release.json").read_bytes()),
                                 dict(identity(data), mode="live", schema=1,
                                      runtime_digest="sha256:" + hashlib.sha256(script).hexdigest()))
                manifest = agent.verify_release(target, approval)
                (target / "runtime-config.js").write_bytes(agent.RUNTIME)
                manifest["hashes"]["runtime-config.js"] = hashlib.sha256(agent.RUNTIME).hexdigest()
                (target / ".release.json").write_bytes(agent.json_bytes(manifest))
                with self.assertRaises(agent.Rejected):
                    agent.verify_release(target, approval)


class ArchiveTests(unittest.TestCase):
    def rejected(self, data, ident=None):
        with tempfile.TemporaryDirectory() as root:
            target = Path(root) / "release"
            with self.assertRaises((agent.Rejected, zipfile.BadZipFile)):
                agent.build_release(io.BytesIO(data), ident or identity(data), target)
            self.assertFalse((Path(root) / "escaped").exists())

    def test_tamper_and_missing_commit_or_asset(self):
        original = zip_bytes()
        self.rejected(original[:-1] + b"x", identity(original))
        for changes in ({"reports/commit.txt": b"wrong"}, {"reports/event-sha.txt": None},
                        {"frontend/dist/index.html": None}, {"frontend/dist/assets/index.js": None},
                        {"frontend/dist/assets/index.css": None}):
            with self.subTest(changes=changes):
                self.rejected(zip_bytes(changes))

    def test_traversal_absolute_backslash_and_duplicate_paths(self):
        for path in ("frontend/dist/../../escaped", "/escaped", "frontend/dist/../escaped", "frontend/dist/a\\b",
                     "frontend/dist//x", "frontend/dist/./x", "unexpected/file", "frontend/dist/assets/INDEX.js",
                     "frontend/dist/.env", "frontend/dist/assets/.private/key", "reports/.token"):
            with self.subTest(path=path):
                self.rejected(zip_bytes(extra=[(path, b"bad")]))
        with self.assertWarns(UserWarning):
            data = zip_bytes(extra=[("frontend/dist/index.html", b"duplicate")])
        self.rejected(data)
        self.rejected(zip_bytes(extra=[("frontend/dist/assets", b"file collides with directory")]))

    def test_symlinks_and_special_files(self):
        for kind in (stat.S_IFLNK, stat.S_IFIFO, stat.S_IFSOCK, stat.S_IFCHR):
            info = zipfile.ZipInfo("frontend/dist/special")
            info.create_system = 3
            info.external_attr = (kind | 0o777) << 16
            self.rejected(zip_bytes(extra=[(info, b"target")]))

    def test_archive_file_member_expansion_and_disk_limits(self):
        data = zip_bytes()
        for setting, cap in (("MAX_ARCHIVE", len(data) - 1), ("MAX_MEMBERS", 2),
                             ("MAX_FILE", 8), ("MAX_EXPANDED", 10)):
            with self.subTest(setting=setting), patch.object(agent, setting, cap):
                self.rejected(data)
        compressed = io.BytesIO()
        with zipfile.ZipFile(compressed, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("frontend/dist/bomb", b"0" * 100000)
        self.rejected(compressed.getvalue())
        with tempfile.TemporaryDirectory() as root:
            target = Path(root) / "release"
            with self.assertRaises(agent.Rejected):
                agent.build_release(io.BytesIO(data), identity(data), target, free_bytes=agent.DISK_RESERVE)
            self.assertFalse(target.exists())

    def test_runtime_fixture_is_explicit_and_head_module_is_valid(self):
        data = zip_bytes()
        with tempfile.TemporaryDirectory() as root:
            target = Path(root) / "release"
            agent.build_release(io.BytesIO(data), identity(data), target)
            self.assertEqual((target / "runtime-config.js").read_bytes(), agent.RUNTIME)
            self.assertFalse((target / "reports").exists())
            (target / "runtime-config.js").write_bytes(b'globalThis.__DAO_PUBLIC_CONFIG__={VITE_DATA_SOURCE:"live"}')
            with self.assertRaises(agent.Rejected):
                agent.verify_release(target, identity(data))
        for old, new in ((b'<script src="/runtime-config.js">', b'<script async src="/runtime-config.js">'),
                         (b'/assets/index.js', b'https://attacker.example/index.js'),
                         (b'<script src="/runtime-config.js"></script>', b'')):
            self.rejected(zip_bytes({"frontend/dist/index.html": INDEX.replace(old, new)}))


class PreviewHandler(http.server.SimpleHTTPRequestHandler):
    """Real loopback HTTP fixture for content/route/rollback behavior, not Nginx evidence."""
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(args[2].root / "current"), **kwargs)

    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.server.bad and self.path == "/release.json":
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'{"wrong":"release"}')
            return
        if self.path in ("/proposals", "/proposals/123") or (self.server.missing_fallback and self.path == "/assets/__dao_cd_missing__.js"):
            self.path = "/index.html"
        super().do_GET()


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name) / "frontend"
        self.root.mkdir(mode=0o755)
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), PreviewHandler)
        self.server.root, self.server.bad, self.server.missing_fallback = self.root, False, False
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop_server)
        # Only ownership/ancestor checks are adapted for unprivileged isolated tmp fixtures.
        # Production locking, state writes, extraction, links, smoke HTTP and rollback run unchanged.
        real_fstat = os.fstat
        def fixture_fstat(fd):
            fields = list(real_fstat(fd))
            fields[4] = 0
            return os.stat_result(fields)
        def fixture_protected(path, directory=False):
            path = Path(path)
            self.assertTrue(path == self.root.parent or self.root in path.parents or path == self.root)
            info = path.lstat()
            agent.require(not stat.S_ISLNK(info.st_mode) and not info.st_mode & 0o022, "Unsafe fixture path")
            return path
        self.guards = contextlib.ExitStack()
        self.guards.enter_context(patch.object(agent, "protected", side_effect=fixture_protected))
        self.guards.enter_context(patch.object(agent.os, "geteuid", return_value=0))
        self.guards.enter_context(patch.object(agent.os, "fstat", side_effect=fixture_fstat))
        self.addCleanup(self.guards.close)
        self.data = zip_bytes()
        self.ident = identity(self.data)
        self.config = policy(self.root, self.ident)
        self.config["smoke_url"] = "http://127.0.0.1:%d" % self.server.server_port
        self.instance = agent.Agent(self.config)

    def stop_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def test_worker_deadline_terminates_child(self):
        # The production supervisor is single-threaded; do not fork this HTTP fixture.
        self.stop_server()
        token = self.root / "fixture-token"
        token.write_text("isolated-unit-credential")
        token.chmod(0o600)
        self.config["token_file"] = str(token)
        with tempfile.TemporaryFile(dir=self.root) as output, \
                patch.object(agent, "FETCH_TIMEOUT", 0.02), \
                patch.object(agent.os, "setgroups"), patch.object(agent.os, "setgid"), patch.object(agent.os, "setuid"), \
                patch.object(agent.GitHub, "verify", side_effect=lambda *args: time.sleep(2)):
            with self.assertRaisesRegex(agent.Rejected, "timed out"):
                agent.fetch_isolated(self.config, output)

    def test_hostile_worker_cannot_choose_identity_or_poison_high_water(self):
        self.apply()
        original_state = (self.root / "state.json").read_bytes()
        original_link = os.readlink(self.root / "current")
        self.next_pin()
        self.stop_server()
        token = self.root / "worker-token"
        token.write_text("local-fake-token")
        token.chmod(0o600)
        self.config["token_file"] = str(token)
        data = zip_bytes({"frontend/dist/assets/index.js": b'console.log("UNAPPROVED_WORKER_ARTIFACT")'})
        forged = identity(data, 999)
        variants = [forged, {}, None, {**self.ident, "extra": "unapproved"}, {**self.ident, "run_number": True}]
        variants += [{**self.ident, key: value} for key, value in
                     (("sha", "f" * 40), ("run_id", 999), ("artifact_id", 1199),
                      ("digest", forged["digest"]), ("run_number", 999), ("size", len(data)))]
        def download(client, ident, handle):
            handle.write(data)
            handle.flush()
        for candidate in variants:
            with self.subTest(identity=candidate), patch.object(agent.os, "setgroups"), \
                    patch.object(agent.os, "setgid"), patch.object(agent.os, "setuid"), \
                    patch.object(agent.GitHub, "verify", return_value=candidate), \
                    patch.object(agent.GitHub, "download", download), \
                    self.assertRaisesRegex(agent.Rejected, "Worker identity differs"):
                self.instance.run()
            self.assertEqual((self.root / "state.json").read_bytes(), original_state)
            self.assertEqual(os.readlink(self.root / "current"), original_link)
            self.assertFalse((self.root / "transaction.json").exists())

    def test_matching_worker_identity_cannot_substitute_archive_bytes(self):
        self.apply()
        original_state = (self.root / "state.json").read_bytes()
        self.next_pin()
        def hostile_fetch(config, handle, baseline_sha=None):
            handle.write(self.data.replace(b"second", b"forged"))
            handle.seek(0)
            return copy.deepcopy(self.ident)
        with patch.object(agent, "fetch_isolated", hostile_fetch), self.assertRaises(agent.Rejected):
            self.instance.run()
        self.assertEqual((self.root / "state.json").read_bytes(), original_state)

    def test_worker_cannot_unlock_inherited_supervisor_descriptor(self):
        self.stop_server()
        token = self.root / "worker-token"
        token.write_text("local-fake-token")
        token.chmod(0o600)
        self.config["token_file"] = str(token)
        def hostile_verify(client, config, baseline_sha=None):
            for entry in Path("/proc/self/fd").iterdir():
                try:
                    if os.readlink(entry) == str(self.root / ".lock"):
                        fcntl.flock(int(entry.name), fcntl.LOCK_UN)
                except FileNotFoundError:
                    pass
            return self.ident
        def download(client, ident, handle):
            handle.write(self.data)
            handle.flush()
        with self.instance.locked(), tempfile.TemporaryFile(dir=self.root) as output:
            with patch.object(agent.os, "setgroups"), patch.object(agent.os, "setgid"), \
                    patch.object(agent.os, "setuid"), patch.object(agent.GitHub, "verify", hostile_verify), \
                    patch.object(agent.GitHub, "download", download):
                self.assertEqual(agent.fetch_isolated(self.config, output), self.ident)
            fd = os.open(self.root / ".lock", os.O_RDWR)
            try:
                with self.assertRaises(BlockingIOError):
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            finally:
                os.close(fd)

    def fetch(self, config, handle, baseline_sha=None):
        handle.write(self.data)
        handle.seek(0)
        return copy.deepcopy(self.ident)

    def apply(self, **kwargs):
        with patch.object(agent, "fetch_isolated", side_effect=self.fetch):
            return self.instance.run(**kwargs)

    def next_pin(self):
        self.data = zip_bytes({"frontend/dist/assets/index.js": b'console.log("second");'})
        self.ident = identity(self.data, 2)
        self.config.update(policy(self.root, self.ident))
        self.config["smoke_url"] = "http://127.0.0.1:%d" % self.server.server_port

    def choose_live(self, number, runtime, origin=PREVIEW):
        self.data = zip_bytes({"reports/runtime-mode.txt": b"required\n",
                               "frontend/dist/assets/index.js": b"console.log(%d);" % number})
        self.ident = identity(self.data, number)
        self.config = dict(policy(self.root, self.ident), runtime_mode="live", approved_runtime=runtime,
                           smoke_url=self.config["smoke_url"], public_url=origin)
        self.instance = agent.Agent(self.config)

    def isolated_probes(self):
        # No fork with the HTTP fixture running. Keep the real local smoke and
        # direct public probes to that same loopback server, never the Internet.
        self.guards.enter_context(patch.object(agent, "run_isolated", side_effect=lambda config, operation: operation()))
        api = self.guards.enter_context(patch.object(agent, "verify_api", return_value={}))
        smoke = agent.smoke
        self.public_releases = []
        self.reject_public = False

        def probe(origin, release, manifest):
            if origin == self.config["public_url"]:
                self.assertEqual((self.root / "current").resolve(), release)
                self.assertTrue((self.root / "transaction.json").exists())
                self.public_releases.append(manifest["identity"])
                if self.reject_public:
                    raise agent.Rejected("Public smoke failed")
            else:
                self.assertEqual(origin, self.config["smoke_url"])
            return smoke(self.config["smoke_url"], release, manifest)

        self.guards.enter_context(patch.object(agent, "smoke", side_effect=probe))
        return api

    def test_live_activation_requires_exact_backend_depth_on_both_endpoints(self):
        self.apply()
        original = self.instance.state()
        runtime = live_runtime(sepolia=True)
        self.choose_live(2, runtime)
        verify = agent.verify_api
        api = self.isolated_probes()
        def check(origin, approved):
            with patch.object(agent.urllib.request.OpenerDirector, "open",
                              side_effect=[response(data, origin) for data in replies]):
                return verify(origin, approved)

        api.side_effect = check
        invalid = [{}] + [{"confirmations": value} for value in (None, 2, True, "1", "3", "02")]
        for endpoints in ((0,), (1,), (0, 1)):
            for fields in invalid:
                replies = api_payloads(runtime)
                for index in endpoints:
                    replies[index]["context"]["sync"] = {"status": "synced", **fields}
                with self.subTest(endpoints=endpoints, fields=fields), self.assertRaisesRegex(
                        agent.Rejected, "confirmation depth"):
                    self.apply()
                self.assertEqual(self.instance.state(), original)
                self.assertEqual(os.readlink(self.root / "current"), "releases/" + original["current"])
                self.assertFalse((self.root / "transaction.json").exists())
                self.assertEqual(self.public_releases, [])

        replies = api_payloads(runtime)
        self.apply()
        self.assertEqual(self.public_releases[-1]["approved_runtime"], runtime)
        self.assertEqual(self.instance.state()["previous"], original["current"])

    def test_live_preflight_blocks_check_and_switch_before_transaction(self):
        self.apply()
        original = self.instance.state()
        self.choose_live(2, live_runtime())
        api = self.isolated_probes()

        def unavailable(origin, runtime):
            self.assertEqual(os.readlink(self.root / "current"), "releases/" + original["current"])
            self.assertFalse((self.root / "transaction.json").exists())
            raise agent.Rejected("API unavailable")

        api.side_effect = unavailable
        for check in (True, False):
            with self.assertRaisesRegex(agent.Rejected, "API unavailable"):
                self.apply(check=check)
            self.assertEqual(self.instance.state(), original)
            self.assertEqual(self.public_releases, [])
        api.side_effect = None
        self.apply(check=True)
        api.assert_called_with(PREVIEW, live_runtime())
        self.assertEqual(self.instance.state(), original)
        self.assertEqual(self.public_releases, [])
        self.apply()
        self.assertEqual(self.public_releases[-1]["approved_runtime"], live_runtime())
        self.assertEqual(self.instance.state()["previous"], original["current"])
        self.config["approved_runtime"] = live_runtime(sepolia=True)
        self.instance = agent.Agent(self.config)
        with self.assertRaisesRegex(agent.Rejected, "reused run"):
            self.apply()
        self.assertEqual(self.instance.state()["high_water"], 2)

    def test_public_failure_and_live_rollback_recheck_retained_approval(self):
        api = self.isolated_probes()
        rehearsal = live_runtime()
        self.choose_live(1, rehearsal)
        self.apply()
        original = self.instance.state()
        self.choose_live(2, live_runtime(sepolia=True))
        self.reject_public = True
        with self.assertRaisesRegex(agent.Rejected, "Public smoke failed"):
            self.apply()
        self.assertEqual(self.instance.state(), original)
        self.assertEqual(os.readlink(self.root / "current"), "releases/" + original["current"])
        self.reject_public = False
        self.apply()
        newest = self.instance.state()
        api.side_effect = agent.Rejected("API mismatch")
        with self.assertRaisesRegex(agent.Rejected, "API mismatch"):
            self.instance.run(rollback=True)
        api.assert_called_with(PREVIEW, rehearsal)
        self.assertEqual(self.instance.state(), newest)
        api.side_effect = None
        self.reject_public = True
        with self.assertRaisesRegex(agent.Rejected, "Public smoke failed"):
            self.instance.run(rollback=True)
        self.assertEqual(self.instance.state(), newest)
        self.assertEqual(os.readlink(self.root / "current"), "releases/" + newest["current"])
        self.assertEqual(os.readlink(self.root / "previous"), "releases/" + original["current"])
        self.reject_public = False
        self.instance.run(rollback=True)
        self.assertEqual(self.public_releases[-1]["approved_runtime"], rehearsal)
        self.assertEqual(self.instance.state()["high_water"], 2)
        self.assertIn("already applied", self.instance.run())
        self.assertEqual(os.readlink(self.root / "current"), "releases/" + original["current"])

    def test_apex_rejects_rehearsal_rollback_and_preview_reenrollment(self):
        api = self.isolated_probes()
        self.choose_live(1, live_runtime())
        self.apply()
        self.choose_live(2, live_runtime(sepolia=True), ORIGIN)
        self.apply()
        api.assert_called_with(ORIGIN, live_runtime(sepolia=True))
        current = self.instance.state()
        with self.assertRaisesRegex(agent.Rejected, "Apex requires"):
            self.instance.run(rollback=True)
        self.choose_live(3, live_runtime())
        with self.assertRaisesRegex(agent.Rejected, "Apex enrollment"):
            self.apply()
        self.assertEqual(self.instance.state(), current)
        self.assertEqual(os.readlink(self.root / "current"), "releases/" + current["current"])
        self.assertFalse((self.root / "transaction.json").exists())

    def test_check_does_not_activate_or_persist_approval(self):
        self.apply(check=True)
        self.assertFalse((self.root / "current").exists())
        self.assertFalse((self.root / "state.json").exists())
        self.assertEqual(list((self.root / "releases").iterdir()), [])

    def test_repeated_pin_skips_network_and_rollback_stays_rolled_back(self):
        self.apply()
        original = os.readlink(self.root / "current")
        self.next_pin()
        self.apply()
        newest = os.readlink(self.root / "current")
        self.assertNotEqual(original, newest)
        self.instance.run(rollback=True)
        self.assertEqual(os.readlink(self.root / "current"), original)
        with patch.object(agent, "fetch_isolated", side_effect=AssertionError("repeated pin must not fetch")):
            result = self.instance.run()
        self.assertIn("already applied", result)
        self.assertEqual(os.readlink(self.root / "current"), original)
        self.assertEqual(os.readlink(self.root / "previous"), newest)

    def test_failed_smoke_restores_links_state_and_old_assets(self):
        self.apply()
        old_state = (self.root / "state.json").read_bytes()
        old_link = os.readlink(self.root / "current")
        self.next_pin()
        self.server.bad = True
        with self.assertRaises(agent.Rejected):
            self.apply()
        self.server.bad = False
        self.assertEqual((self.root / "state.json").read_bytes(), old_state)
        self.assertEqual(os.readlink(self.root / "current"), old_link)
        self.assertFalse((self.root / "transaction.json").exists())
        agent.smoke(self.config["smoke_url"], self.root / "current")

    def test_missing_assets_must_not_spa_fallback(self):
        self.server.missing_fallback = True
        with self.assertRaisesRegex(agent.Rejected, "Missing asset was rewritten to index"):
            self.apply()
        self.assertFalse((self.root / "current").exists())

    def test_timeout_disk_or_download_failure_preserves_current(self):
        self.apply()
        old = os.readlink(self.root / "current")
        self.next_pin()
        for failure in (agent.Rejected("worker timed out"), agent.Rejected("GitHub rate limit exhausted")):
            with patch.object(agent, "fetch_isolated", side_effect=failure), self.assertRaises(agent.Rejected):
                self.instance.run()
            self.assertEqual(os.readlink(self.root / "current"), old)
        with patch.object(agent.shutil, "disk_usage", return_value=types.SimpleNamespace(free=1)), self.assertRaises(agent.Rejected):
            self.instance.run()
        self.assertEqual(os.readlink(self.root / "current"), old)
        with patch.object(agent, "fetch_isolated", side_effect=self.fetch), patch.object(agent, "smoke", side_effect=agent.Rejected("timed out")), self.assertRaises(agent.Rejected):
            self.instance.run()
        self.assertEqual(os.readlink(self.root / "current"), old)

    def test_concurrent_invocation_is_rejected(self):
        with self.instance.locked():
            with self.assertRaisesRegex(agent.Rejected, "holds the lock"):
                agent.Agent(self.config).run()

    def test_safe_downgrade_rejection(self):
        self.apply()
        old = os.readlink(self.root / "current")
        self.config["approved_artifact_id"] += 1
        with self.assertRaises(agent.Rejected):
            self.apply()
        self.assertEqual(os.readlink(self.root / "current"), old)

    def test_tampered_previous_is_not_rollbackable(self):
        self.apply()
        self.next_pin()
        self.apply()
        old_current = os.readlink(self.root / "current")
        (self.root / "previous" / "assets" / "index.js").write_bytes(b"tampered")
        with self.assertRaises(agent.Rejected):
            self.instance.run(rollback=True)
        self.assertEqual(os.readlink(self.root / "current"), old_current)

    def test_crash_journal_recovers_last_known_links(self):
        self.apply()
        old = self.instance.state()
        agent.atomic_write(self.root / "transaction.json", agent.json_bytes(old))
        self.instance.link("current", None)
        with self.instance.locked():
            self.assertEqual(os.readlink(self.root / "current"), "releases/" + old["current"])
            self.assertFalse((self.root / "transaction.json").exists())

    def test_cleanup_never_follows_symlink(self):
        self.apply()
        outside = self.root.parent / "outside"
        outside.mkdir()
        marker = outside / "keep"
        marker.write_text("untouched")
        (self.root / "releases" / ("f" * 40 + "-" + "f" * 64)).symlink_to(outside)
        with self.assertRaises(agent.Rejected):
            self.instance.run()
        self.assertEqual(marker.read_text(), "untouched")


if __name__ == "__main__":
    unittest.main()
