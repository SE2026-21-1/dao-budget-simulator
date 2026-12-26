#!/usr/bin/env python3
"""Apply only an operator-approved, authenticated Dev frontend artifact; stdlib only."""
import argparse
import contextlib
import datetime
import fcntl
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path, PurePosixPath
import re
import select
import shutil
import signal
import stat
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

REPOSITORY = "SE2026-21-1/dao-budget-simulator"
WORKFLOW = ".github/workflows/ci.yml"
# Candidate config.ts: runtime precedence, fixture isolation and five distinct addresses.
# Installing this pin still requires independent source/agent review; never auto-update it.
RUNTIME_BLOB = "24b28a17d8173f94c6d37bc5c0b61643c546048a"
RUNTIME_PATH = "frontend/src/chain/config.ts"
RUNTIME = b'globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze({"VITE_DATA_SOURCE":"fixture"});\n'
API_ORIGIN = "https://api.dao-budget-simulator.xyz"
RPC_ORIGINS = {"31337": "https://rpc.dao-budget-simulator.xyz",
               "11155111": "https://ethereum-sepolia-rpc.publicnode.com"}
APEX = "https://dao-budget-simulator.xyz"
PUBLIC_ORIGINS = ("https://fe-preview.dao-budget-simulator.xyz", APEX)
ADDRESS_PATHS = {
    "VITE_GOVERNOR_ADDRESS": ("governance", "governor"),
    "VITE_TIMELOCK_ADDRESS": ("governance", "timelock"),
    "VITE_GOV_TOKEN_ADDRESS": ("governance", "govToken", "address"),
    "VITE_TREASURY_ADDRESS": ("treasury", "address"),
    "VITE_BUD_TOKEN_ADDRESS": ("treasury", "token", "address"),
}
LIVE_FIELDS = {"VITE_DATA_SOURCE", "VITE_API_BASE_URL", "VITE_CHAIN_ID",
               "VITE_CHAIN_NAME", "VITE_DEPLOYMENT_ID", *ADDRESS_PATHS}
SHA = re.compile(r"[0-9a-f]{40}")
DIGEST = re.compile(r"sha256:[0-9a-f]{64}")
MAX_ARCHIVE = 8 * 1024 * 1024
MAX_EXPANDED = 64 * 1024 * 1024
MAX_FILE = 16 * 1024 * 1024
MAX_MEMBERS = 2000
DISK_RESERVE = 128 * 1024 * 1024
NETWORK_TIMEOUT = 15
FETCH_TIMEOUT = 180
API_LIMIT = 2 * 1024 * 1024
# Status and merge base are on every comparison page. Page 2 leaves out the
# changed files, whose patches alone can push a valid history over API_LIMIT.
COMPARE_PAGE = "?per_page=1&page=2"
POLICY_FIELDS = {"repository", "workflow_id", "workflow_path", "trusted_workflow_blob",
                 "approved_sha", "approved_run_id", "approved_artifact_id", "approved_digest",
                 "approved_run_number", "approved_size",
                 "allow_pinned_source", "runtime_mode", "root", "smoke_url", "token_file", "download_uid"}


class Rejected(RuntimeError):
    pass


def require(condition, message):
    if not condition:
        raise Rejected(message)


def positive(value):
    return type(value) is int and value > 0


def json_bytes(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":")) + "\n").encode()


def strict_json(data):
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, "Duplicate JSON field")
            result[key] = value
        return result
    try:
        return json.loads(data, object_pairs_hook=pairs)
    except (ValueError, UnicodeError) as error:
        raise Rejected("Invalid JSON") from error


def protected(path, directory=False):
    path = Path(path)
    require(path.is_absolute(), "Protected path must be absolute")
    for item in [*reversed(path.parents), path]:
        info = item.lstat()
        require(info.st_uid == 0 and not info.st_mode & 0o022 and not stat.S_ISLNK(info.st_mode),
                "Protected path ownership or permissions invalid")
        if item != path or directory:
            require(stat.S_ISDIR(info.st_mode), "Protected directory required")
        else:
            require(stat.S_ISREG(info.st_mode), "Protected regular file required")
    return path


def read_private(path, limit):
    protected(path)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as handle:
        data = handle.read(limit + 1)
    require(len(data) <= limit, "Protected file too large")
    return data


def validate_runtime(runtime):
    # Omitting RPC keeps the existing wallet deployment disabled. The optional
    # wallet-capable configuration permits only reviewed, credential-free URLs.
    require(type(runtime) is dict and LIVE_FIELDS <= runtime.keys() <= LIVE_FIELDS | {"VITE_RPC_URL", "VITE_EXPLORER_URL"} and
            all(isinstance(item, str) for item in runtime.values()), "Invalid live runtime fields")
    require(runtime["VITE_DATA_SOURCE"] == "live" and runtime["VITE_API_BASE_URL"] == API_ORIGIN,
            "Unapproved live API")
    chain, name = runtime["VITE_CHAIN_ID"], runtime["VITE_CHAIN_NAME"]
    deployment = runtime["VITE_DEPLOYMENT_ID"]
    require((chain == "31337" and name == "Anvil" and deployment == "dao-demo-anvil") or
            (chain == "11155111" and name == "Sepolia" and deployment != "dao-demo-anvil" and
             re.fullmatch(r"[A-Za-z][A-Za-z0-9_.-]{0,127}", deployment)), "Invalid chain or deployment")
    if "VITE_EXPLORER_URL" in runtime:
        require(chain == "11155111" and runtime["VITE_EXPLORER_URL"] == "https://sepolia.etherscan.io",
                "Unapproved explorer")
    if "VITE_RPC_URL" in runtime:
        require(runtime["VITE_RPC_URL"] == RPC_ORIGINS[chain] and
                (chain == "31337" or "VITE_EXPLORER_URL" in runtime), "Unapproved wallet network")
    addresses = {runtime[key] for key in ADDRESS_PATHS}
    require(len(addresses) == len(ADDRESS_PATHS) and
            all(re.fullmatch(r"0x[0-9a-f]{40}", address) and int(address, 16) for address in addresses),
            "Expected five distinct nonzero lowercase contract addresses")


def runtime_script(identity):
    if "approved_runtime" not in identity:
        return RUNTIME
    runtime = identity["approved_runtime"]
    validate_runtime(runtime)
    return b"globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze(" + json_bytes(runtime).rstrip() + b");\n"


def public_release(identity, runtime):
    public = {"schema": 1, "mode": "fixture-preview", **identity}
    if "approved_runtime" in public:
        del public["approved_runtime"]
        public.update(mode="live", runtime_digest="sha256:" + hashlib.sha256(runtime).hexdigest())
    return public


def require_apex_runtime(identity):
    runtime = identity.get("approved_runtime")
    require(runtime and runtime["VITE_CHAIN_ID"] == "11155111", "Apex requires a live Sepolia release")


def validate_policy(value):
    require(type(value) is dict and value.get("runtime_mode") in ("fixture-preview", "live"), "Invalid runtime mode")
    fields = POLICY_FIELDS
    if value["runtime_mode"] == "live":
        fields = fields | {"approved_runtime", "public_url"}
        validate_runtime(value.get("approved_runtime"))
    if "public_url" in value:
        fields = fields | {"public_url"}
        require(value["public_url"] in PUBLIC_ORIGINS, "Invalid public frontend origin")
    require(set(value) == fields, "Unexpected policy fields")
    if value.get("public_url") == APEX:
        require_apex_runtime(value)
    require(value["repository"] == REPOSITORY and value["workflow_path"] == WORKFLOW, "Untrusted repository or workflow")
    for key in ("workflow_id", "approved_run_id", "approved_artifact_id", "approved_run_number", "approved_size", "download_uid"):
        require(positive(value[key]), "Invalid numeric policy identity")
    for key in ("approved_sha", "trusted_workflow_blob"):
        require(isinstance(value[key], str) and SHA.fullmatch(value[key]), "Invalid policy SHA")
    require(isinstance(value["approved_digest"], str) and DIGEST.fullmatch(value["approved_digest"]), "Invalid approved digest")
    require(value["approved_size"] <= MAX_ARCHIVE, "Approved artifact exceeds download limit")
    require(type(value["allow_pinned_source"]) is bool, "Explicit pinned-source policy required")
    for key in ("root", "token_file"):
        require(isinstance(value[key], str) and Path(value[key]).is_absolute() and ".." not in Path(value[key]).parts,
                "Absolute canonical policy path required")
    require(isinstance(value["smoke_url"], str), "Invalid smoke URL")
    url = urllib.parse.urlsplit(value["smoke_url"])
    require(url.scheme == "http" and url.hostname == "127.0.0.1" and url.port is not None and
            url.path in ("", "/") and not url.query and not url.fragment and not url.username and not url.password,
            "Smoke URL must be explicit loopback HTTP origin")
    return value


def approved_identity(policy, value):
    """Only root-owned policy authorizes identity, archive size and high-water."""
    expected = {"sha": policy["approved_sha"], "run_id": policy["approved_run_id"],
                "artifact_id": policy["approved_artifact_id"], "digest": policy["approved_digest"],
                "run_number": policy["approved_run_number"], "size": policy["approved_size"]}
    require(type(value) is dict and set(value) == set(expected) and
            all(type(value[key]) is type(item) and value[key] == item for key, item in expected.items()),
            "Worker identity differs from approved policy")
    return expected


def close_worker_descriptors(archive_fd, result_fd):
    # fork shares open-file descriptions: even a dropped UID can LOCK_UN an
    # inherited supervisor lock. Keep only explicit channels and standard streams.
    keep = {0, 1, 2, archive_fd, result_fd}
    for entry in os.listdir("/proc/self/fd"):
        fd = int(entry)
        if fd not in keep:
            with contextlib.suppress(OSError):
                os.close(fd)


def atomic_write(path, data, mode=0o600):
    path = Path(path)
    fd, temporary = tempfile.mkstemp(prefix=".write-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as handle:
            os.fchmod(handle.fileno(), mode)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
        sync_directory(path.parent)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def sync_directory(path):
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class GitHub:
    def __init__(self, token):
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect(), urllib.request.ProxyHandler({}))

    def response(self, url, authenticated=True):
        headers = {"User-Agent": "dao-frontend-pull-cd", "Accept": "application/vnd.github+json",
                   "X-GitHub-Api-Version": "2022-11-28"}
        if authenticated:
            require(url.startswith("https://api.github.com/"), "Credential destination rejected")
            headers["Authorization"] = "Bearer " + self.token
        try:
            response = self.opener.open(urllib.request.Request(url, headers=headers), timeout=NETWORK_TIMEOUT)
            require(response.status == 200, "Unexpected HTTP status")
            require(response.headers.get("X-RateLimit-Remaining") != "0", "GitHub rate limit exhausted")
            return response
        except urllib.error.HTTPError as error:
            if error.code in (301, 302, 303, 307, 308) and authenticated:
                location = error.headers.get("Location", "")
                parsed = urllib.parse.urlsplit(location)
                require(parsed.scheme == "https" and not parsed.username and not parsed.password and
                        parsed.port in (None, 443) and parsed.hostname and
                        (parsed.hostname.endswith(".blob.core.windows.net") or parsed.hostname.endswith(".githubusercontent.com")),
                        "Artifact redirect rejected")
                return self.response(location, authenticated=False)
            raise Rejected("GitHub HTTP request rejected (status %d)" % error.code) from None
        except (OSError, TimeoutError, ValueError):
            raise Rejected("GitHub transport failed or timed out") from None

    def api(self, endpoint):
        with self.response("https://api.github.com/repos/" + REPOSITORY + "/" + endpoint) as response:
            data = response.read(API_LIMIT + 1)
        require(len(data) <= API_LIMIT, "GitHub API response exceeds limit")
        value = strict_json(data)
        require(type(value) is dict, "GitHub API object required")
        return value

    def pages(self, endpoint, key):
        values = []
        for page in range(1, 6):
            result = self.api(endpoint + ("&" if "?" in endpoint else "?") + "per_page=100&page=" + str(page))
            batch = result.get(key)
            require(type(batch) is list and len(batch) <= 100 and all(type(item) is dict for item in batch), "Invalid GitHub list")
            values.extend(batch)
            if len(batch) < 100:
                require(result.get("total_count") == len(values), "Incomplete GitHub list")
                return values
        raise Rejected("GitHub list exceeds policy limit")

    def verify(self, policy, baseline_sha=None):
        sha, run_id = policy["approved_sha"], policy["approved_run_id"]
        branch = self.api("branches/Dev")
        require(type(branch.get("commit")) is dict, "Invalid Dev commit")
        head = branch["commit"].get("sha")
        require(isinstance(head, str) and SHA.fullmatch(head), "Invalid Dev identity")
        require(head == sha or policy["allow_pinned_source"], "Approved SHA is not current Dev")
        if head != sha:
            comparison = self.api("compare/" + sha + "..." + head + COMPARE_PAGE)
            require(comparison.get("status") == "ahead" and type(comparison.get("merge_base_commit")) is dict and
                    comparison["merge_base_commit"].get("sha") == sha,
                    "Pinned source is not an ancestor of current Dev")
        if baseline_sha and baseline_sha != sha:
            require(isinstance(baseline_sha, str) and SHA.fullmatch(baseline_sha), "Invalid deployment baseline")
            comparison = self.api("compare/" + baseline_sha + "..." + sha + COMPARE_PAGE)
            require(comparison.get("status") == "ahead" and type(comparison.get("merge_base_commit")) is dict and
                    comparison["merge_base_commit"].get("sha") == baseline_sha,
                    "Candidate would downgrade or diverge from approved deployment")
        for path, blob in ((WORKFLOW, policy["trusted_workflow_blob"]), (RUNTIME_PATH, RUNTIME_BLOB)):
            source = self.api("contents/" + path + "?ref=" + sha)
            require(source.get("type") == "file" and source.get("sha") == blob, "Trusted source blob changed; operator review required")
        workflow = self.api("actions/workflows/" + str(policy["workflow_id"]))
        require(workflow.get("id") == policy["workflow_id"] and workflow.get("path") == WORKFLOW and
                workflow.get("state") == "active", "Workflow identity mismatch")
        run = self.api("actions/runs/" + str(run_id))
        require(type(run.get("repository")) is dict and type(run.get("head_repository")) is dict, "Invalid run repository identity")
        require(run.get("id") == run_id and run.get("workflow_id") == policy["workflow_id"] and
                run.get("path") == WORKFLOW and run.get("head_sha") == sha and
                run.get("head_branch") == "Dev" and run.get("event") == "push" and
                run.get("repository", {}).get("full_name") == REPOSITORY and
                run["head_repository"].get("full_name") == REPOSITORY,
                "Untrusted run source or workflow")
        require(run.get("status") == "completed" and run.get("conclusion") == "success" and
                positive(run.get("run_number")) and positive(run.get("run_attempt")), "CI run is not completed successfully")
        jobs = self.pages("actions/runs/%d/attempts/%d/jobs" % (run_id, run["run_attempt"]), "jobs")
        publish = [job for job in jobs if job.get("name") == "Publish tested release image set"]
        require(len(publish) == 1 and publish[0].get("status") == "completed" and
                publish[0].get("conclusion") == "success", "Publish release gate is not successful")
        artifacts = self.pages("actions/runs/%d/artifacts" % run_id, "artifacts")
        matches = [a for a in artifacts if a.get("id") == policy["approved_artifact_id"]]
        require(len(matches) == 1, "Approved artifact is not a member of the run")
        artifact = self.api("actions/artifacts/" + str(policy["approved_artifact_id"]))
        require(artifact == matches[0], "Artifact metadata changed")
        require(artifact.get("id") == policy["approved_artifact_id"] and
                artifact.get("name") == "tv4-frontend-" + sha and artifact.get("expired") is False and
                artifact.get("digest") == policy["approved_digest"] and
                positive(artifact.get("size_in_bytes")) and artifact["size_in_bytes"] <= MAX_ARCHIVE,
                "Artifact identity, digest, expiration or size rejected")
        membership = artifact.get("workflow_run", {})
        require(type(membership) is dict, "Invalid artifact run identity")
        require(membership.get("id") == run_id and membership.get("head_sha") == sha and
                membership.get("head_branch") == "Dev", "Artifact run identity mismatch")
        try:
            require(isinstance(artifact.get("expires_at"), str), "Invalid artifact expiration")
            expires = datetime.datetime.fromisoformat(artifact["expires_at"].replace("Z", "+00:00"))
            require(expires > datetime.datetime.now(datetime.timezone.utc), "Artifact has expired")
        except (KeyError, ValueError, TypeError):
            raise Rejected("Invalid artifact expiration") from None
        return {"sha": sha, "run_id": run_id, "run_number": run["run_number"],
                "artifact_id": artifact["id"], "digest": artifact["digest"], "size": artifact["size_in_bytes"]}

    def download(self, identity, handle):
        digest, count = hashlib.sha256(), 0
        with self.response("https://api.github.com/repos/" + REPOSITORY + "/actions/artifacts/%d/zip" % identity["artifact_id"]) as response:
            length = response.headers.get("Content-Length")
            if length is not None:
                require(length.isdecimal() and int(length) == identity["size"], "Artifact HTTP size mismatch")
            while True:
                chunk = response.read(64 * 1024)
                if not chunk:
                    break
                count += len(chunk)
                require(count <= identity["size"] and count <= MAX_ARCHIVE, "Artifact download exceeds limit")
                digest.update(chunk)
                handle.write(chunk)
        require(count == identity["size"] and "sha256:" + digest.hexdigest() == identity["digest"], "Artifact bytes or digest mismatch")
        handle.flush()


def run_isolated(policy, operation, *, archive=None, timeout=40):
    """Run remote I/O without root privileges or inherited supervisor locks."""
    read_fd, write_fd = os.pipe()
    pid = os.fork()
    if pid == 0:
        try:
            close_worker_descriptors(archive.fileno() if archive is not None else None, write_fd)
            os.setgroups([])
            os.setgid(policy["download_uid"])
            os.setuid(policy["download_uid"])
            os.umask(0o077)
            result = {"result": operation()}
        except BaseException:
            # Never serialize exception text: URLs, tokens, response bodies are secret.
            result = {}
        try:
            os.write(write_fd, json_bytes(result))
        finally:
            os._exit(0)
    os.close(write_fd)
    try:
        ready, _, _ = select.select([read_fd], [], [], timeout)
        require(ready, "Remote verification timed out")
        result = strict_json(os.read(read_fd, 8193))
        require(type(result) is dict and set(result) == {"result"} and type(result["result"]) is dict and
                len(json_bytes(result)) <= 8192, "Remote verification failed")
        _, status = os.waitpid(pid, 0)
        pid = None
        require(os.waitstatus_to_exitcode(status) == 0, "Remote worker failed")
        return result["result"]
    finally:
        os.close(read_fd)
        if pid is not None:
            with contextlib.suppress(ProcessLookupError):
                os.kill(pid, signal.SIGKILL)
            os.waitpid(pid, 0)


def fetch_isolated(policy, archive, baseline_sha=None):
    credential_info = protected(policy["token_file"]).stat()
    require(not credential_info.st_mode & 0o077, "GitHub credential must be root-private")
    token = read_private(policy["token_file"], 8192).decode("ascii").strip()
    require(token and not any(c.isspace() for c in token), "Invalid GitHub credential")

    def download():
        client = GitHub(token)
        identity = client.verify(policy, baseline_sha)
        client.download(identity, archive)
        return {"identity": identity}

    result = run_isolated(policy, download, archive=archive, timeout=FETCH_TIMEOUT)
    require(set(result) == {"identity"}, "Invalid artifact verification response")
    archive.seek(0)
    return result["identity"]


def probe_opener():
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.ProxyHandler({}))
    # Identify the service consistently on tunnel requests, including OPTIONS.
    # Ask for raw resources, not a browser-specific HTML representation with
    # edge analytics injected. API requests override Accept with application/json.
    opener.addheaders = [("User-Agent", "dao-frontend-pull-cd"), ("Accept", "*/*")]
    return opener


def verify_api(origin, runtime):
    """Check the same simple cross-origin GETs and snapshot scope used by the browser."""
    opener = probe_opener()
    scope = {"chainId": runtime["VITE_CHAIN_ID"], "deploymentId": runtime["VITE_DEPLOYMENT_ID"]}

    def check_cors(response, url):
        allowed = response.headers.get_all("Access-Control-Allow-Origin")
        require(allowed == [origin] or (url == RPC_ORIGINS["11155111"] and allowed == ["*"]),
                "Browser origin rejected")

    def request_json(url, payload=None):
        headers = {"Origin": origin, "Accept": "application/json"}
        if payload is not None:
            headers["Content-Type"] = "application/json"
        request = urllib.request.Request(url, data=payload, headers=headers)
        with opener.open(request, timeout=NETWORK_TIMEOUT) as response:
            require(response.status == 200 and response.headers.get_content_type() == "application/json",
                    "Invalid remote response")
            check_cors(response, url)
            raw = response.read(API_LIMIT + 1)
        require(len(raw) <= API_LIMIT, "API response exceeds limit")
        return strict_json(raw)

    def get(endpoint, **snapshot):
        url = API_ORIGIN + "/api/" + endpoint + "?" + urllib.parse.urlencode({**scope, **snapshot})
        body = request_json(url)
        require(type(body) is dict and type(body.get("context")) is dict and type(body.get("data")) is dict,
                "Invalid API envelope")
        context = body["context"]
        require(all(context.get(key) == value for key, value in scope.items()) and
                context.get("dataKind") == "chain" and type(context.get("sync")) is dict and
                context["sync"].get("status") == "synced", "API deployment or sync mismatch")
        # Backend K=2 is serialized as a decimal string on both endpoints.
        require(context["sync"].get("confirmations") == "2", "API confirmation depth mismatch")
        return context, body["data"]

    context, health = get("health")
    block, block_hash = context.get("asOfBlock"), context.get("asOfBlockHash")
    require(isinstance(block, str) and re.fullmatch(r"0|[1-9][0-9]*", block) and
            isinstance(block_hash, str) and re.fullmatch(r"0x[0-9a-fA-F]{64}", block_hash) and
            isinstance(context.get("snapshotRevision"), str) and context["snapshotRevision"], "Invalid API snapshot")
    require(health.get("status") == "ok" and health.get("database") == "up" and
            health.get("indexer") == "synced" and health.get("publication") == "ready" and
            health.get("publicationBlock") == block and health.get("projectionStatus") == "current" and
            health.get("projectionLagBlocks") == "0" and health.get("rawDecodeComplete") is True, "API not ready")
    pinned, summary = get("summary", asOfBlock=block, asOfBlockHash=block_hash)
    require(all(pinned.get(key) == context[key] for key in ("asOfBlock", "asOfBlockHash", "snapshotRevision")),
            "API snapshot changed")
    for role, path in ADDRESS_PATHS.items():
        value = summary
        for key in path:
            require(type(value) is dict and key in value, "Incomplete API contract identity")
            value = value[key]
        require(isinstance(value, str) and value.lower() == runtime[role], "API contract identity mismatch")

    if "VITE_RPC_URL" in runtime:
        # Browser JSON-RPC POSTs preflight their non-safelisted Content-Type.
        url = runtime["VITE_RPC_URL"]
        options = urllib.request.Request(url, method="OPTIONS", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type"})
        with opener.open(options, timeout=NETWORK_TIMEOUT) as response:
            check_cors(response, url)
            headers = {item.strip().lower() for item in response.headers.get("Access-Control-Allow-Headers", "").split(",")}
            require(response.status in (200, 204) and headers.intersection({"content-type", "*"}),
                    "RPC preflight rejected")
        rpc = request_json(url, json_bytes({"jsonrpc": "2.0", "method": "eth_chainId", "params": [], "id": 1}))
        require(type(rpc) is dict and rpc.get("jsonrpc") == "2.0" and type(rpc.get("id")) is int and
                rpc["id"] == 1 and "error" not in rpc and rpc.get("result") == hex(int(scope["chainId"])),
                "RPC network mismatch")
    return {}


def archive_members(archive, identity):
    """Validate the entire central directory before extracting any dist file."""
    archive.seek(0, os.SEEK_END)
    require(archive.tell() == identity["size"] <= MAX_ARCHIVE, "Archive size mismatch")
    archive.seek(0)
    digest = hashlib.sha256()
    for chunk in iter(lambda: archive.read(64 * 1024), b""):
        digest.update(chunk)
    require("sha256:" + digest.hexdigest() == identity["digest"], "Archive digest mismatch")
    archive.seek(0)
    zf = zipfile.ZipFile(archive)
    members = zf.infolist()
    require(0 < len(members) <= MAX_MEMBERS, "Archive member limit exceeded")
    seen, files, total = set(), {}, 0
    for item in members:
        name = item.filename
        require(name == item.orig_filename and name and re.fullmatch(r"[A-Za-z0-9_./@+ -]+", name) and not name.startswith("/") and
                "\\" not in name and all(part and not part.startswith(".") for part in name.rstrip("/").split("/")), "Unsafe ZIP path")
        normalized = name.rstrip("/").casefold()
        require(normalized not in seen, "Duplicate ZIP member")
        seen.add(normalized)
        require(not item.flag_bits & 1 and item.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED), "Unsupported ZIP member")
        kind = stat.S_IFMT(item.external_attr >> 16)
        require(kind in (0, stat.S_IFREG, stat.S_IFDIR) and (kind != stat.S_IFDIR or item.is_dir()) and
                (kind != stat.S_IFREG or not item.is_dir()), "Symlink or special ZIP member")
        require(not item.is_dir() or item.file_size == 0, "ZIP directory contains data")
        allowed_dir = name in ("frontend/", "frontend/dist/", "reports/")
        require(allowed_dir or name.startswith("frontend/dist/") or name.startswith("reports/"), "Unexpected artifact layout")
        require(item.file_size <= MAX_FILE and item.file_size <= max(1, item.compress_size) * 200, "ZIP file size or compression ratio exceeded")
        total += item.file_size
        require(total <= MAX_EXPANDED, "Expanded archive exceeds limit")
        if not item.is_dir():
            files[name] = item
    file_names = {name.casefold() for name in files}
    for name in files:
        require(not any(str(parent).casefold() in file_names for parent in PurePosixPath(name).parents), "ZIP file/directory collision")
    require("frontend/dist/index.html" in files, "Missing frontend index")
    for report in ("reports/commit.txt", "reports/event-sha.txt"):
        require(report in files and files[report].file_size <= 128 and
                zf.read(files[report]).decode("ascii").strip() == identity["sha"], "Artifact commit evidence mismatch")
    if "approved_runtime" in identity:
        marker = files.get("reports/runtime-mode.txt")
        require(marker and marker.file_size <= 32 and zf.read(marker).strip() == b"required",
                "Live release requires a mandatory-runtime build")
    return zf, files, total


class IndexAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts, self.styles = [], []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "script":
            require("src" in attrs, "Inline scripts are not permitted")
            require("async" not in attrs and "defer" not in attrs, "Explicit async/defer scripts are not approved")
            self.scripts.append((attrs["src"], attrs.get("type")))
        if tag == "link" and attrs.get("rel") in ("stylesheet", "modulepreload"):
            self.styles.append(attrs.get("href", ""))


def local_asset(value):
    require(isinstance(value, str) and re.fullmatch(r"/[A-Za-z0-9_./@+-]+", value) and
            all(p not in ("", ".", "..") for p in value[1:].split("/")), "Non-local or unsafe frontend asset")
    return value[1:]


def validate_dist(directory, runtime):
    directory = Path(directory)
    index = directory / "index.html"
    require(index.is_file() and 0 < index.stat().st_size <= 1024 * 1024, "Invalid frontend index")
    parser = IndexAssets()
    parser.feed(index.read_text(encoding="utf-8"))
    # Non-async ES modules defer until parsing finishes; a classic runtime script
    # in the body executes first even when Vite emits the module in the head.
    require(parser.scripts.count(("/runtime-config.js", None)) == 1 and
            all(src == "/runtime-config.js" or kind == "module" for src, kind in parser.scripts),
            "Exactly one blocking runtime script and deferred modules required")
    modules = [src for src, kind in parser.scripts if kind == "module"]
    require(modules and all(src.endswith(".js") for src in modules) and any(p.endswith(".css") for p in parser.styles), "Missing frontend JS or CSS")
    require((directory / "runtime-config.js").read_bytes() == runtime, "Unsafe runtime configuration")
    assets = {local_asset(src) for src, _ in parser.scripts} | {local_asset(src) for src in parser.styles}
    require(len(assets) <= 64, "Too many index assets")
    for name in assets:
        path = directory / name
        require(path.is_file() and not path.is_symlink() and path.stat().st_size > 0, "Missing frontend asset")
    return sorted(assets)


def file_hash(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(64 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def build_release(archive, identity, destination, free_bytes=None):
    zf, files, total = archive_members(archive, identity)
    try:
        free = shutil.disk_usage(destination.parent).free if free_bytes is None else free_bytes
        require(free >= total + DISK_RESERVE, "Insufficient disk reserve")
        destination.mkdir(mode=0o755)
        for name, item in files.items():
            if name.startswith("frontend/dist/"):
                relative = name[len("frontend/dist/"):]
                require(relative not in ("release.json", ".release.json"), "Reserved release identity path")
                path = destination / relative
                path.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
                with zf.open(item) as source, path.open("xb") as target:
                    shutil.copyfileobj(source, target, 64 * 1024)
                    target.flush()
                    os.fsync(target.fileno())
                path.chmod(0o644)
            else:
                # Check CRC and decompression of reports without extracting them.
                with zf.open(item) as source:
                    while source.read(64 * 1024):
                        pass
        runtime = runtime_script(identity)
        atomic_write(destination / "runtime-config.js", runtime, 0o644)
        assets = validate_dist(destination, runtime)
        public = public_release(identity, runtime)
        atomic_write(destination / "release.json", json_bytes(public), 0o644)
        hashes = {str(p.relative_to(destination)): file_hash(p) for p in sorted(destination.rglob("*")) if p.is_file()}
        atomic_write(destination / ".release.json", json_bytes({"identity": identity, "hashes": hashes, "assets": assets}))
        sync_directory(destination)
    finally:
        zf.close()


def verify_release(path, identity):
    require(path.is_dir() and not path.is_symlink(), "Missing approved release")
    manifest = strict_json((path / ".release.json").read_bytes())
    require(manifest.get("identity") == identity, "Release approval identity mismatch")
    hashes = manifest.get("hashes")
    require(type(hashes) is dict and hashes, "Missing release file integrity manifest")
    actual = set()
    for item in path.rglob("*"):
        require(not item.is_symlink(), "Release symlink rejected")
        if item.is_file() and item != path / ".release.json":
            relative = str(item.relative_to(path))
            actual.add(relative)
            require(hashes.get(relative) == file_hash(item), "Release file integrity mismatch")
    require(actual == set(hashes), "Missing release file")
    runtime = runtime_script(identity)
    require(validate_dist(path, runtime) == manifest["assets"], "Release asset manifest mismatch")
    require((path / "release.json").read_bytes() == json_bytes(public_release(identity, runtime)),
            "Release metadata differs from approved identity")
    return manifest


def smoke(origin, release, manifest=None):
    if manifest is None:
        manifest = strict_json((release / ".release.json").read_bytes())
    opener = probe_opener()
    deadline = time.monotonic() + 30
    def get(route, expected=None):
        require(time.monotonic() < deadline, "Smoke deadline exceeded")
        try:
            with opener.open(origin.rstrip("/") + route, timeout=5) as response:
                require(response.status == 200, "Smoke HTTP status failed")
                body = response.read(MAX_FILE + 1)
                require(len(body) <= MAX_FILE, "Smoke response exceeds limit")
                require(time.monotonic() < deadline, "Smoke deadline exceeded")
                if expected is not None:
                    require(body == expected, "Smoke content identity mismatch")
                return body, response.headers.get("Content-Type", "")
        except urllib.error.HTTPError as error:
            raise Rejected("Smoke HTTP request failed") from error
        except (OSError, TimeoutError):
            raise Rejected("Smoke transport failed or timed out") from None
    get("/release.json", (release / "release.json").read_bytes())
    index = (release / "index.html").read_bytes()
    get("/", index)
    get("/proposals", index)
    get("/proposals/123", index)
    for asset in manifest["assets"]:
        body, content_type = get("/" + asset)
        if asset == "runtime-config.js":
            require(body == runtime_script(manifest["identity"]), "Smoke runtime identity mismatch")
        require(hashlib.sha256(body).hexdigest() == manifest["hashes"][asset], "Smoke asset digest mismatch")
        require((not asset.endswith(".js") or "javascript" in content_type) and
                (not asset.endswith(".css") or "text/css" in content_type), "Smoke asset MIME mismatch")
    try:
        get("/assets/__dao_cd_missing__.js")
    except Rejected as error:
        require(isinstance(error.__cause__, urllib.error.HTTPError) and error.__cause__.code == 404, "Missing asset must return 404")
    else:
        raise Rejected("Missing asset was rewritten to index")
    return {}


class Agent:
    def __init__(self, policy):
        self.policy = validate_policy(policy)
        self.root = Path(policy["root"])
        self.releases = self.root / "releases"
        self.state_path = self.root / "state.json"
        self.journal_path = self.root / "transaction.json"

    @contextlib.contextmanager
    def locked(self):
        require(os.geteuid() == 0, "Root supervisor required")
        protected(self.root.parent, directory=True)
        self.root.mkdir(mode=0o755, exist_ok=True)
        protected(self.root, directory=True)
        self.releases.mkdir(mode=0o755, exist_ok=True)
        protected(self.releases, directory=True)
        fd = os.open(self.root / ".lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            info = os.fstat(fd)
            require(info.st_uid == 0 and stat.S_ISREG(info.st_mode) and not info.st_mode & 0o077, "Unsafe lock file")
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Rejected("Another frontend deployment holds the lock") from None
            self.recover()
            yield
        finally:
            os.close(fd)

    def state(self):
        if not self.state_path.exists():
            require(not (self.root / "current").is_symlink() and not (self.root / "previous").is_symlink(), "Unmanaged deployment links")
            return {"schema": 1, "current": None, "previous": None, "identities": {}, "high_water": 0, "last_pin": None}
        value = strict_json(read_private(self.state_path, 128 * 1024))
        require(type(value) is dict and set(value) == {"schema", "current", "previous", "identities", "high_water", "last_pin"} and value["schema"] == 1,
                "Invalid deployment state")
        require(type(value["identities"]) is dict and type(value["high_water"]) is int and value["high_water"] >= 0, "Invalid state approvals")
        for slot in ("current", "previous"):
            name = value[slot]
            require(name is None or (isinstance(name, str) and re.fullmatch(r"[0-9a-f]{40}-[0-9a-f]{64}", name) and name in value["identities"]), "Invalid state release path")
        return value

    def link(self, slot, name):
        path = self.root / slot
        require(not path.exists() or path.is_symlink(), "Non-symlink deployment slot rejected")
        temporary = self.root / (".link-" + slot)
        if temporary.is_symlink():
            temporary.unlink()
        require(not temporary.exists(), "Unsafe temporary link")
        if name is None:
            if path.is_symlink():
                path.unlink()
        else:
            os.symlink("releases/" + name, temporary)
            os.replace(temporary, path)
        sync_directory(self.root)

    def recover(self):
        if self.journal_path.exists():
            old = strict_json(read_private(self.journal_path, 128 * 1024))
            # Validate journal using the same strict state parser before using paths.
            atomic_write(self.state_path, json_bytes(old))
            old = self.state()
            self.link("current", old["current"])
            self.link("previous", old["previous"])
            self.journal_path.unlink()
            sync_directory(self.root)

    def consistent(self, state):
        for slot in ("current", "previous"):
            path, name = self.root / slot, state[slot]
            require((name is None and not path.exists() and not path.is_symlink()) or
                    (name is not None and path.is_symlink() and os.readlink(path) == "releases/" + name), "Deployment state/link mismatch")
        if state["current"]:
            verify_release(self.releases / state["current"], state["identities"][state["current"]])

    def preflight(self, identity):
        if self.policy.get("public_url") == APEX:
            require_apex_runtime(identity)
        if "approved_runtime" in identity:
            require("public_url" in self.policy, "Live release requires an approved public frontend origin")
            origin = self.policy["public_url"]
            require(run_isolated(self.policy, lambda: verify_api(origin, identity["approved_runtime"])) == {},
                    "Unexpected API verification result")

    def activate(self, state, updated):
        # Rollback uses the retained root-approved identity, not a candidate's
        # runtime, and must pass the same live API gate before touching any link.
        self.preflight(updated["identities"][updated["current"]])
        release = self.releases / updated["current"]
        atomic_write(self.journal_path, json_bytes(state))
        try:
            self.link("previous", updated["previous"])
            self.link("current", updated["current"])
            # The worker can read Nginx's public files, not the 0600 manifest.
            manifest = strict_json((release / ".release.json").read_bytes())
            smoke(self.policy["smoke_url"], release, manifest)
            if "public_url" in self.policy:
                require(run_isolated(self.policy, lambda: smoke(self.policy["public_url"], release, manifest)) == {},
                        "Unexpected public verification result")
            atomic_write(self.state_path, json_bytes(updated))
            self.journal_path.unlink()
            sync_directory(self.root)
        except BaseException:
            self.link("current", state["current"])
            self.link("previous", state["previous"])
            atomic_write(self.state_path, json_bytes(state))
            self.journal_path.unlink()
            sync_directory(self.root)
            raise

    def cleanup(self, state):
        keep = {state["current"], state["previous"]}
        for path in self.releases.iterdir():
            if path.name not in keep and (re.fullmatch(r"[0-9a-f]{40}-[0-9a-f]{64}", path.name) or path.name.startswith(".staging-")):
                require(path.is_dir() and not path.is_symlink(), "Unsafe cleanup entry")
                shutil.rmtree(path)

    def run(self, check=False, rollback=False):
        with self.locked():
            state = self.state()
            self.consistent(state)
            # Both hosts serve the same symlink. Once enrolled, a preview pin
            # cannot silently bypass the apex probe or publish rehearsal data.
            if state["last_pin"] and state["last_pin"].get("public_url") == APEX:
                require(self.policy.get("public_url") == APEX, "Apex enrollment cannot revert to preview")
            if rollback:
                require(not check and state["previous"], "No approved previous release")
                verify_release(self.releases / state["previous"], state["identities"][state["previous"]])
                updated = dict(state, current=state["previous"], previous=state["current"])
                self.activate(state, updated)
                return "rolled back to approved previous release"
            pin = {key: self.policy[key] for key in ("approved_sha", "approved_run_id", "approved_artifact_id", "approved_digest")}
            for key in ("approved_runtime", "public_url"):
                if key in self.policy:
                    pin[key] = self.policy[key]
            self.cleanup(state)
            if state["last_pin"] == pin and not check:
                return "approved pin already applied; unchanged (including explicit rollback)"
            require(shutil.disk_usage(self.root).free >= MAX_ARCHIVE + DISK_RESERVE, "Insufficient download disk reserve")
            with tempfile.TemporaryFile(dir=self.root) as archive:
                baseline_sha = state["last_pin"]["approved_sha"] if state["last_pin"] else None
                identity = approved_identity(self.policy, fetch_isolated(self.policy, archive, baseline_sha))
                if "approved_runtime" in self.policy:
                    identity["approved_runtime"] = self.policy["approved_runtime"]
                require(identity["run_number"] > state["high_water"] or
                        (check and state["last_pin"] == pin and identity["run_number"] == state["high_water"]),
                        "Automatic downgrade or reused run rejected")
                name = identity["sha"] + "-" + identity["digest"].split(":")[1]
                target = self.releases / name
                temporary = Path(tempfile.mkdtemp(prefix=".staging-", dir=self.releases))
                temporary.rmdir()
                try:
                    build_release(archive, identity, temporary)
                    if check:
                        self.preflight(identity)
                        return "approved artifact and %s runtime verified; not activated" % (
                            "live" if "approved_runtime" in identity else "fixture")
                    require(not target.exists(), "Release path already exists; explicit operator review required")
                    os.replace(temporary, target)
                    sync_directory(self.releases)
                    updated = dict(state, current=name, previous=state["current"], high_water=identity["run_number"], last_pin=pin,
                                   identities={name: identity, **({state["current"]: state["identities"][state["current"]]} if state["current"] else {})})
                    self.activate(state, updated)
                    self.cleanup(updated)
                    return "approved %s release activated" % self.policy["runtime_mode"]
                finally:
                    if temporary.exists():
                        shutil.rmtree(temporary)
                    if not check and target.exists() and self.state()["current"] != name and self.state()["previous"] != name:
                        shutil.rmtree(target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--rollback", action="store_true")
    args = parser.parse_args()
    require(os.geteuid() == 0, "Root supervisor required")
    policy = validate_policy(strict_json(read_private(args.config, 32 * 1024)))
    print(Agent(policy).run(check=args.check, rollback=args.rollback))


if __name__ == "__main__":
    try:
        main()
    except (Rejected, OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile, UnicodeError):
        # Never print exception bodies, remote responses, URLs, config, or credentials.
        print("Frontend CD operation rejected. Inspect root-owned policy, transaction journal and state.")
        raise SystemExit(1)
