#!/usr/bin/python3
"""Public prepare, or one explicitly authorized future HUMAN funding segment.

No production override flags/environment. Test seams are Python object dependencies,
never command-line options. Nothing imports or reads a wallet in this controller.
"""
import datetime as dt
import glob
import hashlib
import json
import os
import pathlib
import pwd
import readline
import re
import resource
import select
import signal
import stat
import subprocess
import sys
import tempfile
import termios
import time

PACKET = str(pathlib.Path(__file__).absolute().parent)
ROOT = str(pathlib.Path(PACKET).parents[1])
HELPER = PACKET + '/dao-sc10-funding-222-public.mjs'
CLI = ROOT + '/scripts/sc10_funding_continuation_cli.mjs'
POLICY = PACKET + '/dao-sc10-funding-222-timing-policy.json'
PUBLIC = '/home/ptdung/dao-sepolia-new-public-sc10-new-20261205t083534z'
RUNS = PUBLIC + '/funding-222-human-runs'
PRIVATE = '/home/ptdung/.local/share/dao-sc10-funding-222-signers'
DESCRIPTOR = PUBLIC + '/funding-222-approved-installation.json'
SOURCE_ROOT = '/home/ptdung/dao-sc10-deploy-e17ef61'
BASIS = 'a73c161636a4a2f277560e13fe60a8b6f78900f1982e1e1917c78deec4209c8e'
NODE_VERSION = 'v24.15.0'
SOURCE = 'e17ef61a8a51518005c38b0808cdc06fe7a68bbf'
MAP = '9a4fa2624c20d2ff8213428e59a93020dd3ef26e2a1bfb87ace3401d2f2f24ac'
PROFILE = '71fb2ae71ff4cb23e1ea1cd7cdacaec578c6ca8ef36792633d865a9587ef6a5a'
CANDIDATE = ROOT + '/docs/evidence/pr88-readiness-preparation/profile-candidate.json'
CAMPAIGN = 'sc10-new-20261205t083534z-funding-222'
CASE = 'sc10-new-20261205t083534z'
ACK = 'ACK TIMING AND HOLD'
READY = 'READY FOR ONE FUNDING SEGMENT'
STOP = 'STOP: preserve every claim, attempt, journal, seal and transaction identity. No retry, refresh, resend, reset or automatic successor.'
TARGET_AUTHORITY_TTL_SECONDS = 480
INSTALLATION_FORMAT = 'sc10-funding-222-approved-installation-v3'
TIMING_FORMAT = 'sc10-funding-222-timing-policy-v4'
AUTHORITY_FORMAT = 'dao-budget-sc10-funding-segment-authority-v4'
EXECUTION_COMMAND = 'execute-segment'
SHARED_DEADLINE_FORMAT = 'dao-budget-sc10-shared-absolute-deadline-v1'


def select_ttl720_candidate():
    """Fixed candidate entrypoint only; never a CLI/environment override."""
    global HELPER, POLICY, DESCRIPTOR, PROFILE, CANDIDATE
    global TARGET_AUTHORITY_TTL_SECONDS, INSTALLATION_FORMAT, TIMING_FORMAT, AUTHORITY_FORMAT
    global EXECUTION_COMMAND
    HELPER = PACKET + '/dao-sc10-funding-222-ttl720-public.mjs'
    POLICY = PACKET + '/dao-sc10-funding-222-ttl720-timing-policy.json'
    DESCRIPTOR = PUBLIC + '/funding-222-ttl720-approved-installation.json'
    PROFILE = '3acb97c5c39431e8f8049970a132ab930f19c583daeaa0915b42d9bc3eb907df'
    CANDIDATE = ROOT + '/docs/evidence/pr88-readiness-preparation/profile-ttl720-candidate.json'
    TARGET_AUTHORITY_TTL_SECONDS = 720
    INSTALLATION_FORMAT = 'sc10-funding-222-approved-installation-v4'
    TIMING_FORMAT = 'sc10-funding-222-timing-policy-v5'
    AUTHORITY_FORMAT = 'dao-budget-sc10-funding-segment-authority-v5'
    EXECUTION_COMMAND = 'execute-segment'
    Production.helper = HELPER
    Production.policy_path = POLICY


def select_ttl720_v6_candidate():
    """Separate fixed entrypoint and external pin; never adopt V5 raw authority."""
    select_ttl720_candidate()
    global HELPER, POLICY, DESCRIPTOR, INSTALLATION_FORMAT, TIMING_FORMAT, AUTHORITY_FORMAT, EXECUTION_COMMAND
    HELPER = PACKET + '/dao-sc10-funding-222-ttl720-v6-public.mjs'
    POLICY = PACKET + '/dao-sc10-funding-222-ttl720-v6-timing-policy.json'
    DESCRIPTOR = PUBLIC + '/funding-222-ttl720-v6-approved-installation.json'
    INSTALLATION_FORMAT = 'sc10-funding-222-approved-installation-v5'
    TIMING_FORMAT = 'sc10-funding-222-timing-policy-v6'
    AUTHORITY_FORMAT = 'dao-budget-sc10-funding-segment-authority-v6'
    EXECUTION_COMMAND = 'execute-deadline-segment'
    Production.helper = HELPER
    Production.policy_path = POLICY

AUTHORITY_LIFETIMES = {'dao-budget-sc10-funding-segment-authority-v1': 300,
                       'dao-budget-sc10-funding-segment-authority-v2': 300,
                       'dao-budget-sc10-funding-segment-authority-v3': 480,
                       'dao-budget-sc10-funding-segment-authority-v4': 480,
                       'dao-budget-sc10-funding-segment-authority-v5': 720,
                       'dao-budget-sc10-funding-segment-authority-v6': 720}


class Halt(RuntimeError):
    pass


def require(condition, message):
    if not condition:
        raise Halt(message)


def encoded(value):
    return (json.dumps(value, indent=2, sort_keys=True) + '\n').encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def epoch(value):
    return dt.datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp()


def now_iso():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def environment():
    # No startup hooks, PATH selection, HOME override or Git environment reaches children.
    return {'HOME': pwd.getpwuid(os.getuid()).pw_dir, 'PATH': '/usr/bin:/bin',
            'LANG': 'C.UTF-8', 'GIT_CONFIG_NOSYSTEM': '1',
            'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_OPTIONAL_LOCKS': '0'}


def execution_clock(wall=time.time, monotonic=time.monotonic):
    """V6 controller checks share elapsed time; a wall correction cannot renew TTL."""
    origin = previous = wall()
    started = monotonic()
    def clock():
        nonlocal previous
        now = wall()
        require(now >= previous, 'Authority clock rollback; no refresh')
        previous = now
        return max(now, origin + monotonic() - started)
    return clock


def durable_new(path, data):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(fd, 'wb', closefd=False) as stream:
            stream.write(data)
            stream.flush()
            os.fsync(fd)
    finally:
        os.close(fd)
    directory = os.open(os.path.dirname(path), os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def secure_directory(path):
    # Validate every existing ancestor BEFORE any mutation. Walk/create relative
    # to held directory FDs; no symlink traversal, chmod or takeover of old paths.
    require(os.path.isabs(path) and not path.startswith('//') and os.path.normpath(path) == path, 'Directory path must be normalized and absolute')
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
    fd = os.open('/', flags)
    def validate(info, final=False):
        require(stat.S_ISDIR(info.st_mode) and info.st_uid in (0, os.getuid()), 'Untrusted directory')
        require(not (info.st_mode & 0o022) or
                (info.st_uid == 0 and bool(info.st_mode & stat.S_ISVTX)), 'Writable directory ancestor')
        if final:
            require(info.st_uid == os.getuid() and stat.S_IMODE(info.st_mode) == 0o700, 'Directory must be owner-only 0700')
    parts = pathlib.Path(path).parts[1:]
    missing = len(parts)
    try:
        validate(os.fstat(fd), final=not parts)
        for index, part in enumerate(parts):
            try:
                child = os.open(part, flags, dir_fd=fd)
            except FileNotFoundError:
                missing = index
                break
            try:
                validate(os.fstat(child), final=index == len(parts) - 1)
            except BaseException:
                os.close(child)
                raise
            os.close(fd)
            fd = child
        for part in parts[missing:]:
            os.mkdir(part, mode=0o700, dir_fd=fd)
            os.fsync(fd)
            child = os.open(part, flags, dir_fd=fd)
            try:
                validate(os.fstat(child), final=True)
                os.fsync(child)
            except BaseException:
                os.close(child)
                raise
            os.close(fd)
            fd = child
    finally:
        os.close(fd)


def strict_json(raw):
    require(0 < len(raw) <= 4 * 1024 * 1024, 'Public JSON size outside bound')
    def unique(pairs):
        value = {}
        for key, item in pairs:
            require(key not in value, 'Duplicate JSON key')
            value[key] = item
        return value
    def nonfinite(_):
        raise Halt('Non-finite public JSON value')
    return json.loads(raw, object_pairs_hook=unique, parse_constant=nonfinite)


def canonical_path(path):
    require(isinstance(path, str) and os.path.isabs(path) and not path.startswith('//')
            and os.path.normpath(path) == path, 'Path must be canonical and absolute')
    current = '/'
    for part in pathlib.Path(path).parts[1:]:
        current = os.path.join(current, part)
        info = os.lstat(current)
        require(not stat.S_ISLNK(info.st_mode) and info.st_uid in (0, os.getuid()),
                'Untrusted path owner or symlink')
        require(not info.st_mode & 0o022 or
                (stat.S_ISDIR(info.st_mode) and info.st_uid == 0 and info.st_mode & stat.S_ISVTX),
                'Writable path component')
        if current != path:
            require(stat.S_ISDIR(info.st_mode), 'Non-directory path ancestor')
    return os.lstat(path)


def public_bytes(path):
    canonical_path(path)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC)
    try:
        info = os.fstat(fd)
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                and 0 < info.st_size <= 4 * 1024 * 1024, 'Unsafe public file')
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            raw = stream.read(4 * 1024 * 1024 + 1)
        require(0 < len(raw) <= 4 * 1024 * 1024, 'Public file size changed/outside bound')
        return raw
    finally:
        os.close(fd)


def public_json(path):
    return strict_json(public_bytes(path))


def approved_installation(descriptor_path=None, root=ROOT, runner=subprocess.run):
    """Public external pin only; injectable arguments are in-process test seams."""
    if descriptor_path is None:
        descriptor_path = DESCRIPTOR
    require(os.path.commonpath([descriptor_path, root]) != root,
            'Installation descriptor must be outside the helper checkout')
    info = canonical_path(descriptor_path)
    require(stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid(),
            'Installation descriptor must be an owner-held public regular file')
    installation = public_json(descriptor_path)
    expected = {'format': INSTALLATION_FORMAT, 'root': root,
                'publicRoot': PUBLIC, 'caseId': CASE,
                'campaignId': CAMPAIGN, 'deploymentSource': SOURCE,
                'accountsSha256': MAP, 'profileSha256': PROFILE, 'basisSha256': BASIS,
                'nodeVersion': NODE_VERSION}
    require(isinstance(installation, dict) and set(installation) ==
            set(expected) | {'helperSha', 'nodeExecutable', 'nodeSha256', 'sourceRoot'},
            'Installation descriptor schema mismatch; not execution authority')
    require(all(installation[k] == value for k, value in expected.items()),
            'Installation descriptor binding mismatch')
    require(isinstance(installation['helperSha'], str)
            and re.fullmatch('[0-9a-f]{40}', installation['helperSha']) is not None,
            'Explicit externally reviewed helper SHA required')
    require(isinstance(installation['nodeSha256'], str)
            and re.fullmatch('[0-9a-f]{64}', installation['nodeSha256']) is not None,
            'Explicit trusted Node executable hash required')
    require(stat.S_ISDIR(canonical_path(root).st_mode), 'Invalid installation root')
    node = installation['nodeExecutable']
    executable = canonical_path(node)
    require(stat.S_ISREG(executable.st_mode) and executable.st_nlink == 1
            and executable.st_mode & 0o111 and not executable.st_mode & 0o6000,
            'Untrusted Node executable metadata')
    with open(node, 'rb') as stream:
        require(hashlib.file_digest(stream, 'sha256').hexdigest() == installation['nodeSha256'],
                'Trusted Node executable hash mismatch')
    def command(args):
        result = runner(args, cwd=root, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE, close_fds=True, env=environment(), check=False)
        require(result.returncode == 0, 'Installation validation command failed')
        return result.stdout
    git = ['/usr/bin/git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null']
    # New installations must not inherit writable/shared Git administration.
    # Check metadata before consulting Git, which may otherwise follow gitfiles.
    def standalone_checkout(path):
        require(stat.S_ISDIR(canonical_path(path).st_mode), 'Invalid isolated checkout')
        gitdir = os.path.join(path, '.git')
        require(stat.S_ISDIR(canonical_path(gitdir).st_mode), 'Standalone Git directory required')
        for name in ('commondir', 'objects/info/alternates'):
            require(not os.path.lexists(os.path.join(gitdir, name)), 'Shared Git administration forbidden')
    standalone_checkout(root)
    source_root = installation['sourceRoot']
    standalone_checkout(source_root)
    require(command(git + ['-C', source_root, 'rev-parse', 'HEAD']).decode().strip() == SOURCE,
            'Deployment checkout HEAD mismatch')
    require(command(git + ['-C', source_root, 'diff', '--exit-code', 'HEAD', '--']) == b'',
            'Deployment tracked source changed')
    require(command(git + ['rev-parse', 'HEAD']).decode().strip() == installation['helperSha'],
            'Installed HEAD is not the external reviewed helper SHA')
    require(command(git + ['status', '--porcelain=v1', '--untracked-files=all']) == b'',
            'Installed helper checkout is not clean')
    required_paths = [
                  'handoff/sc10-funding-222/dao-sc10-funding-222.sh',
                  'handoff/sc10-funding-222/dao-sc10-funding-222-controller.py',
                  'handoff/sc10-funding-222/dao-sc10-funding-222-public.mjs',
                  'handoff/sc10-funding-222/public-core.mjs',
                  'handoff/sc10-funding-222/funding-timing.mjs',
                  'scripts/sc10_funding_budget.mjs',
                  'docs/evidence/pr88-readiness-preparation/profile-candidate.json',
                  'handoff/sc10-funding-222/dao-sc10-funding-222-timing-policy.json',
                  'scripts/sc10_case_cli.mjs', 'scripts/sc10_case_execution.mjs',
                  'scripts/sc10_funding_continuation_cli.mjs']
    if AUTHORITY_FORMAT == 'dao-budget-sc10-funding-segment-authority-v6':
        required_paths += [
            'handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-v6-controller.py',
            os.path.relpath(HELPER, ROOT), os.path.relpath(POLICY, ROOT), os.path.relpath(CANDIDATE, ROOT),
            'scripts/sc10_execution_deadline.mjs', 'scripts/sc10_execution_transport.mjs',
            'scripts/sc10_authority_policy.mjs']
    command(git + ['ls-files', '--error-unmatch', '--', *required_paths])
    require(command([node, '--version']) == (NODE_VERSION + '\n').encode(),
            'Trusted executable is not Node 24.15.0')
    return installation


class Child:
    def __init__(self, pid):
        self.pid = pid
        self.code = None

    def poll(self):
        if self.code is None:
            pid, status = os.waitpid(self.pid, os.WNOHANG)
            if pid:
                self.code = os.waitstatus_to_exitcode(status)
        return self.code

    def stop(self):
        if self.poll() is None:
            os.kill(self.pid, signal.SIGTERM)
            limit = time.monotonic() + 1
            while self.poll() is None and time.monotonic() < limit:
                time.sleep(0.01)
            if self.poll() is None:
                os.kill(self.pid, signal.SIGKILL)
                _, status = os.waitpid(self.pid, 0)
                self.code = os.waitstatus_to_exitcode(status)


def start_engine(command, read_fd, write_fd, log_fd, env):
    # No threaded preexec or inherited validator descriptors: exactly stdin/stdout/
    # stderr and anonymous read FD3 survive exec. The write end stays in the parent.
    pid = os.fork()
    if pid == 0:
        try:
            null = os.open('/dev/null', os.O_RDONLY)
            os.dup2(null, 0)
            os.dup2(log_fd, 1)
            os.dup2(log_fd, 2)
            os.dup2(read_fd, 3, inheritable=True)
            maximum = resource.getrlimit(resource.RLIMIT_NOFILE)[0]
            os.closerange(4, min(maximum, 1048576))
            os.execve(command[0], command, env)
        except BaseException:
            os._exit(126)
    return Child(pid)


def process_identity(pid):
    # starttime is field22; comm can contain spaces or parentheses.
    text = pathlib.Path(f'/proc/{pid}/stat').read_text()
    return text[text.rfind(')') + 2:].split()[19]


def consumer_open(pid, identity, executable, pipe_name):
    """Exact live child/executable + read-only dup of its own anonymous FD3.

    The reviewed source is the trust boundary: only passwordFromAnonymousFd opens
    this pipe, after the actual post-persistence gate AND private file validation.
    A journal phase string alone is never a password prompt signal.
    """
    try:
        if process_identity(pid) != identity or os.readlink(f'/proc/{pid}/exe') != executable:
            return False
        if os.readlink(f'/proc/{pid}/fd/3') != pipe_name:
            return False
        with os.scandir(f'/proc/{pid}/fd') as entries:
            for entry in entries:
                if not entry.name.isdecimal() or int(entry.name) <= 3:
                    continue
                try:
                    if os.readlink(entry.path) != pipe_name:
                        continue
                    fields = pathlib.Path(f'/proc/{pid}/fdinfo/{entry.name}').read_text().splitlines()
                    flags = next(int(row.split()[1], 8) for row in fields if row.startswith('flags:'))
                    if flags & os.O_ACCMODE == os.O_RDONLY:
                        return True
                except (FileNotFoundError, ProcessLookupError):
                    continue
    except (OSError, ValueError, StopIteration):
        return False
    return False


def hidden_prompt(keepalive, timeout=20, tty_fd=None):
    """Bounded, non-echo TTY input; no getpass fallback, argv/env/file or thread.

    tty_fd is solely an in-process synthetic-test seam. Production opens /dev/tty.
    """
    require(0 < timeout <= 20, 'Password prompt bound exceeds 20 seconds')
    owned = tty_fd is None
    fd = os.open('/dev/tty', os.O_RDWR | os.O_NOCTTY) if owned else tty_fd
    secret = bytearray()
    try:
        old = termios.tcgetattr(fd)
        try:
            settings = termios.tcgetattr(fd)
            settings[3] &= ~(termios.ECHO | termios.ECHONL)
            termios.tcsetattr(fd, termios.TCSANOW, settings)
            termios.tcflush(fd, termios.TCIFLUSH)
            os.write(fd, b'Deployer password (hidden; <=20s; only this segment): ')
            end = time.monotonic() + timeout
            while True:
                require(keepalive(), 'Engine exited, consumer closed or grant expired during password prompt')
                remaining = end - time.monotonic()
                require(remaining > 0, 'Password prompt timeout; no automatic retry')
                if not select.select([fd], [], [], min(0.05, remaining))[0]:
                    continue
                data = os.read(fd, 4097)
                require(data, 'Password prompt closed')
                secret.extend(data)
                require(len(secret) <= 4096, 'Password too long')
                if secret.endswith(b'\n'):
                    secret.pop()
                    if secret.endswith(b'\r'):
                        secret.pop()
                    require(secret and not any(c in secret for c in (0, 10, 13)), 'Invalid password input')
                    break
        finally:
            # Discard unread canonical input before restoring echo, on every exit.
            # Restoration failure propagates: no password may reach the broker.
            termios.tcsetattr(fd, termios.TCSAFLUSH, old)
            os.write(fd, b'\n')
        return bytearray(secret)
    finally:
        try:
            secret[:] = b'\0' * len(secret)
        finally:
            if owned:
                os.close(fd)


def broker(command, expires_at, log_path, *, executable, prompt=hidden_prompt,
           spawn=start_engine, clock=time.time, env=None, minimum_private=0,
           minimum_execute=0, report=None):
    """One engine only. No password until the pinned live consumer opens FD3."""
    require(clock() < expires_at, 'Grant expired before engine')
    log_fd = os.open(log_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    read_fd = write_fd = -1
    child = None
    secret = None
    try:
        read_fd, write_fd = os.pipe2(os.O_CLOEXEC)
        pipe_name = os.readlink(f'/proc/self/fd/{read_fd}')
        require(expires_at - clock() > minimum_execute,
                'Insufficient remaining grant time immediately before engine entry')
        child = spawn(command, read_fd, write_fd, log_fd, environment() if env is None else env)
        identity = process_identity(child.pid)
        os.close(read_fd)
        read_fd = -1
        while child.poll() is None:
            require(clock() < expires_at, 'Grant expired before password consumer opened')
            if consumer_open(child.pid, identity, executable, pipe_name):
                remaining = expires_at - clock()
                require(remaining >= minimum_private, 'Insufficient time at actual password consumer; no private input')
                if report is not None:
                    report({'status': 'ACTUAL_REVIEWED_PASSWORD_CONSUMER_OPEN',
                            'remainingSeconds': remaining, 'minimumSecondsBeforePrivateInput': minimum_private})
                def alive():
                    if child.poll() is not None or not consumer_open(child.pid, identity, executable, pipe_name):
                        return False
                    remaining = expires_at - clock()
                    return remaining >= minimum_private and remaining > 0
                require(alive(), 'Grant/engine/consumer changed before password prompt')
                secret = prompt(alive, timeout=min(20, expires_at - clock()))
                require(alive(), 'Grant/engine/consumer changed before password delivery')
                require(isinstance(secret, bytearray) and 0 < len(secret) <= 4096
                        and not any(c in secret for c in (0, 10, 13)), 'Invalid password callback')
                os.write(write_fd, secret)
                secret[:] = b'\0' * len(secret)
                secret = None
                os.close(write_fd)
                write_fd = -1
                # After password delivery the reviewed engine owns every gate.
                # Never terminate just to refresh an expired packet or start again.
                while child.poll() is None:
                    time.sleep(0.05)
                break
            time.sleep(0.005)
        return child.poll()
    finally:
        if secret is not None:
            secret[:] = b'\0' * len(secret)
        for fd in (read_fd, write_fd, log_fd):
            if fd >= 0:
                os.close(fd)
        if child is not None:
            child.stop()


class Production:
    def approve(self):
        installation = approved_installation()
        if hasattr(self, 'installation'):
            require(installation == self.installation, 'Installation descriptor changed during invocation')
        self.installation = installation
        self.node = installation['nodeExecutable']

    helper = HELPER
    policy_path = POLICY

    def show(self, value):
        print(json.dumps(value, indent=2, sort_keys=True), flush=True)

    def ask(self, text):
        return input(text)

    def public(self, *args):
        self.approve()
        return self.command([self.node, self.helper, *args])

    def command(self, args, *, log_prefix=None):
        # Validators never inherit the engine pipe, even if this process had FD3.
        result = subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, close_fds=True, env=environment(), check=False)
        if log_prefix is not None:
            # Actual readonly reconcile diagnostics survive even a nonzero exit
            # or malformed JSON; never discard evidence and manufacture a proof.
            durable_new(log_prefix + '.stdout.log', result.stdout)
            durable_new(log_prefix + '.stderr.log', result.stderr)
        require(result.returncode == 0, 'Public/reconcile child failed; preserve run; no automatic retry')
        return strict_json(result.stdout)

    def new_run(self):
        secure_directory(RUNS)
        path = tempfile.mkdtemp(prefix='segment-', dir=RUNS)
        directory = os.open(RUNS, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
        return path

    def reconcile(self, setup, output):
        self.approve()
        self.command([self.node, setup['cli'], 'reconcile', *setup['commonArgs'], '--output', output],
                     log_prefix=output)
        return public_json(output)

    def prepare_selection(self):
        self.approve()
        # Static local path selection only: no keystore read, config, password,
        # signer or grant. The engine still opens the file only after fresh gates.
        def complete(text, state):
            matches = sorted(glob.glob(text + '*'))
            return matches[state] if state < len(matches) else None
        old = readline.get_completer()
        delimiters = readline.get_completer_delims()
        try:
            readline.set_completer(complete)
            readline.set_completer_delims(' \t\n')
            readline.parse_and_bind('tab: complete')
            path = self.ask('LOCAL ONLY: select the NEW normalized deployer keystore file (absolute local path; TAB completes; do not paste in chat): ')
        finally:
            readline.set_completer(old)
            readline.set_completer_delims(delimiters)
        require(os.path.isabs(path) and os.path.normpath(path) == path and not path.startswith('//')
                and not path.startswith('/mnt/'), 'Select a normalized absolute Linux-local keystore path')
        self.selected_path = path

    def private_config(self):
        self.approve()
        path = self.selected_path
        secure_directory(PRIVATE)
        directory = tempfile.mkdtemp(prefix='segment-', dir=PRIVATE)
        config = os.path.join(directory, 'funding-signers.json')
        durable_new(config, encoded({'format': 'dao-budget-sc10-case-signers-v1', 'caseId': CASE,
                    'owner': 'dung0611', 'deploymentSource': SOURCE, 'accountsSha256': MAP,
                    'signers': {'deployer': {'path': path}}}))
        return config

    def execute(self, command, expires_at, log_path, minimum_private, minimum_execute):
        self.approve()
        require(len(command) > 2 and command[:3] == [self.node, CLI, EXECUTION_COMMAND], 'Engine executable/entrypoint drift')
        clock = self.execution_clock if AUTHORITY_FORMAT == 'dao-budget-sc10-funding-segment-authority-v6' else time.time
        return broker(command, expires_at, log_path, executable=self.node, clock=clock,
                      minimum_private=minimum_private, minimum_execute=minimum_execute, report=self.show)


def validate_setup(setup, installation):
    expected = {'--approve-profile-sha256': PROFILE, '--approve-accounts-sha256': MAP,
                '--source-root': installation['sourceRoot'], '--campaign-id': CAMPAIGN,
                '--segment-size': '2', '--approve-helper-head': installation['helperSha']}
    args = setup['commonArgs']
    require(setup['cli'] == CLI and setup['campaignId'] == CAMPAIGN and len(args) == 16, 'Unexpected CLI/campaign/argument count')
    pairs = dict(zip(args[::2], args[1::2]))
    require(len(pairs) == 8 and set(pairs) == set(expected) | {'--profile', '--accounts'}, 'Unexpected common arguments / ledger override')
    require(all(pairs[k] == v for k, v in expected.items()), 'Reviewed common binding mismatch')
    require(pairs['--profile'] == setup['inputpaths']['profile'] and pairs['--accounts'] == setup['inputpaths']['accounts'], 'Input path binding mismatch')
    public_setup = installation['publicRoot'] + '/funding-222-public-setup-20261206/'
    require(pairs['--profile'] == CANDIDATE
            and pairs['--accounts'] == public_setup + 'accounts.json', 'Unexpected public input paths')
    bindings = {'caseId': CASE, 'campaignId': CAMPAIGN, 'helperSha': installation['helperSha'],
                'deploymentSource': SOURCE, 'accountsSha256': MAP, 'profileSha256': PROFILE,
                'segmentSize': 2, 'stage': 'FUNDING', 'chainId': '11155111'}
    require(all(setup['bindings'].get(k) == value for k, value in bindings.items()),
            'Full public setup binding mismatch')
    require(len(setup['sixRows']) == 6, 'Original six-row scope missing')


def require_proof(proof):
    require(proof['status'] == 'PREFIX_K2_REVIEWABLE' and type(proof['confirmedPrefix']) is int
            and 0 <= proof['confirmedPrefix'] < 6
            and all(proof.get(k) is False for k in ('canSign', 'canSend', 'canResume')), 'Actual history is complete or HOLD/BLOCKED; do not execute')


def check_packet(packet, proof, minimum, clock=time.time, setup=None, timing_policy=None):
    authority = packet['authority']
    shared = AUTHORITY_FORMAT == 'dao-budget-sc10-funding-segment-authority-v6'
    require((authority.get('format') == AUTHORITY_FORMAT) if shared
            else authority.get('format') != 'dao-budget-sc10-funding-segment-authority-v6',
            'Authority requires its separately selected execution route')
    if shared:
        require(authority.get('sharedDeadline') == {
            'format': SHARED_DEADLINE_FORMAT, 'expiresAt': authority.get('expiresAt')},
            'Shared deadline must bind the exact original authority expiry')
    lifetime = AUTHORITY_LIFETIMES.get(authority.get('format'))
    require(lifetime is not None and type(authority.get('maxAgeSeconds')) is int
            and authority['maxAgeSeconds'] == lifetime, 'Authority version/max-age mismatch')
    require(isinstance(authority.get('createdAt'), str) and isinstance(authority.get('expiresAt'), str),
            'Invalid authority time')
    try:
        created = epoch(authority['createdAt'])
        expires = epoch(authority['expiresAt'])
    except (TypeError, ValueError, OverflowError) as error:
        raise Halt('Invalid authority time') from error
    require(expires > created and expires - created == lifetime, 'Authority created/expiry range mismatch')
    def require_remaining():
        current = clock()
        require(created <= current < expires, 'Authority expired or created in the future; no refresh')
        require(expires - current > minimum, 'Insufficient remaining grant time; no refresh')
    require_remaining()
    if setup is not None:
        require(packet['sixRows'] == setup['sixRows'] and packet['bindings'] == setup['bindings'],
                'Original scope or complete bindings changed')
        for key in ('caseId', 'campaignId', 'helperSha', 'deploymentSource', 'accountsSha256',
                    'profileSha256', 'segmentSize', 'stage'):
            require(authority.get(key) == setup['bindings'][key], 'Authority binding mismatch')
    if timing_policy is not None:
        require(authority.get('format') == AUTHORITY_FORMAT
                and authority.get('deadlineAdmission') == timing_policy['deadlineAdmission'],
                'Authority deadline policy differs from the displayed policy')
        budgets = timing_policy['remainingPathBudgets']
        expected_budget = next((b for b in budgets if b['fromPrefix'] == proof['confirmedPrefix']), None)
        require(expected_budget is not None
                and encoded(authority.get('remainingPathBudget')) == encoded(expected_budget),
                'Authority remaining-path budget differs from the displayed policy/prefix')
    prefix = proof['confirmedPrefix']
    boundary = min(6, (prefix // 2 + 1) * 2)
    require(packet['fromPrefix'] == prefix and packet['toPrefix'] == boundary, 'Not exactly the next original segment boundary')
    require(len(packet['rows']) == boundary - prefix and len(packet['sixRows']) == 6, 'Missing exact untouched current/original scope')
    require(packet['rows'] == packet['sixRows'][prefix:boundary], 'Current rows would regrant or skip an original row')
    require(packet['historySha256'] == proof['historySha256'] and packet['prefixProofSha256'] == proof['prefixProofSha256'], 'Fresh proof drift')
    require(authority['fromPrefix'] == packet['fromPrefix'] and authority['toPrefix'] == packet['toPrefix']
            and authority['createdAt'] == packet['createdAt']
            and authority['expiresAt'] == packet['expiresAt'], 'Packet/grant mismatch')
    raw = public_bytes(packet['authorityPath'])
    require(digest(raw) == packet['authoritySha256'] and strict_json(raw) == authority, 'Authority hash/content changed')
    require_remaining()  # Public file reads/hash checks also consume the original window.


def selected_budgets():
    """Exact public V1 model, not measured upper bounds or an authority."""
    budgets = []
    for start, first, between, last in ((0, 112, 125, 122), (2, 156, 159, 156), (4, 192, 205, 202)):
        for prefix in (start, start + 1):
            stages = [{'operationIndex': start, 'postSignRpcWaves': first,
                       'beforeNextSignRpcWaves': between},
                      {'operationIndex': start + 1, 'postSignRpcWaves': last,
                       'beforeNextSignRpcWaves': 0}]
            if prefix != start:
                stages[-1]['postSignRpcWaves'] = {1: 146, 3: 182, 5: 228}[prefix]
            budgets.append({
                'format': 'dao-budget-sc10-funding-remaining-path-v1',
                'fromPrefix': prefix, 'toPrefix': start + 2, 'rpcWaveMicroseconds': 187657,
                'signingMsPerTransaction': 1000, 'persistenceMsPerTransaction': 9000,
                'interTransactionPersistenceMs': 12000,
                'interTransactionInclusionK2Ms': 60000, 'interTransactionPollingMs': 8000,
                'dispatchReserveMs': 30000, 'stages': stages[prefix - start:]})
    return budgets


def validate_timing_policy(policy):
    require(policy.get('format') == TIMING_FORMAT
            and policy.get('status') == 'OWNER_REVIEW_REQUIRED'
            and type(policy.get('targetAuthorityTtlSeconds')) is int
            and policy['targetAuthorityTtlSeconds'] == TARGET_AUTHORITY_TTL_SECONDS
            and type(policy.get('boundProfileTtlSeconds')) is int
            and policy['boundProfileTtlSeconds'] == TARGET_AUTHORITY_TTL_SECONDS
            and policy.get('ownerScheduleSelected') == '2/2/2', 'Invalid selected timing policy')
    d = policy.get('deadlineAdmission')
    require(isinstance(d, dict) and d == {
        'format': 'dao-budget-sc10-deadline-admission-v1',
        'beforeClaimMs': 300000, 'beforePrivateMs': 240000,
        'beforeSignMs': 120000, 'beforeDispatchMs': 30000}
        and all(type(v) is int for k, v in d.items() if k != 'format'),
        'Timing policy must retain the exact selected deadlines')
    execute = policy.get('minimumSecondsBeforeExecute')
    private = policy.get('minimumSecondsBeforePrivateInput')
    require(type(execute) is int and execute == 400
            and type(private) is int and private == 300, 'Invalid entry/private reserve')
    require(encoded(policy.get('remainingPathBudgets')) == encoded(selected_budgets()),
            'Timing remaining-path assumptions changed')
    require(all(policy.get(k) == v for k, v in {
        'caseId': CASE, 'campaignId': CAMPAIGN, 'deploymentSource': SOURCE,
        'accountsSha256': MAP, 'profileSha256': PROFILE, 'basisSha256': BASIS}.items()),
        'Timing policy binding mismatch')
    if TIMING_FORMAT == 'sc10-funding-222-timing-policy-v6':
        require(all(policy.get(k) == v for k, v in {
            'installationFormat': INSTALLATION_FORMAT, 'authorityFormat': AUTHORITY_FORMAT,
            'executionCommand': EXECUTION_COMMAND, 'sharedDeadlineFormat': SHARED_DEADLINE_FORMAT}.items()),
            'Shared-deadline policy route mismatch')


def run(mode, dependencies=None):
    d = Production() if dependencies is None else dependencies
    packet_clock = {}
    if AUTHORITY_FORMAT == 'dao-budget-sc10-funding-segment-authority-v6':
        d.execution_clock = execution_clock()
        packet_clock['clock'] = d.execution_clock
    d.approve()                              # external pin/cleanliness before any helper import
    setup = d.public('check')                 # entirely offline, before any TTL
    validate_setup(setup, d.installation)
    d.show({'status': 'PUBLIC_CHECK_ONLY_NOT_AUTHORITY', 'setup': setup})
    try:
        policy = public_json(d.policy_path)
    except FileNotFoundError:
        d.show({'status': 'TIMING_POLICY_UNAVAILABLE', 'executionAllowed': False})
        require(mode == 'prepare', 'No measured timing proposal: HOLD')
        return 0
    require(policy.get('format') in ('sc10-funding-222-timing-policy-v1', 'sc10-funding-222-timing-policy-v2', 'sc10-funding-222-timing-policy-v3', 'sc10-funding-222-timing-policy-v4', 'sc10-funding-222-timing-policy-v5', 'sc10-funding-222-timing-policy-v6'),
            'Invalid timing proposal format: HOLD')
    if policy['format'] == 'sc10-funding-222-timing-policy-v2':
        require(type(policy.get('targetAuthorityTtlSeconds')) is int
                and policy['targetAuthorityTtlSeconds'] == TARGET_AUTHORITY_TTL_SECONDS
                and type(policy.get('boundProfileTtlSeconds')) is int
                and policy['boundProfileTtlSeconds'] == 300, 'Invalid target/bound-profile lifetime contract: HOLD')
        require(policy.get('status') == 'NO_GO',
                'TIMING_NO_GO: TTL480 target conflicts with the pinned TTL300 profile; no ACK, grant or private input')
    if policy.get('status') == 'NO_GO':
        d.show({'status': 'TIMING_NO_GO', 'executionAllowed': False,
                'reason': policy.get('reason', 'Measured timing budget and pinned profile binding do not authorize execution; do not reduce margins or floors to force a pass.'),
                'fullTimingAndHoldPolicy': policy})
        require(mode == 'prepare', 'TIMING_NO_GO: no ACK, grant or private input is permitted')
        return 0
    require(policy['format'] == TIMING_FORMAT,
            'Runnable authority requires the selected versioned timing policy, not a legacy or different policy')
    validate_timing_policy(policy)
    require(policy.get('status') == 'OWNER_REVIEW_REQUIRED', 'No runnable measured timing proposal: HOLD')
    if mode == 'prepare':
        d.show({'status': 'TIMING_REVIEW_REQUIRED_NOT_AUTHORITY', 'fullTimingAndHoldPolicy': policy})
        return 0
    minimum_private = policy['minimumSecondsBeforePrivateInput']
    minimum = policy['minimumSecondsBeforeExecute']
    require(type(minimum) is int and type(minimum_private) is int
            and 21 <= minimum_private <= minimum < TARGET_AUTHORITY_TTL_SECONDS, 'Invalid timing safety thresholds')
    require(all(policy.get(k) == value for k, value in {
        'deploymentSource': SOURCE, 'caseId': CASE,
        'campaignId': CAMPAIGN, 'accountsSha256': MAP, 'profileSha256': PROFILE,
        'basisSha256': BASIS}.items()), 'Runnable timing proposal binding mismatch')
    # policy.helperSha names its measurement source, never the installed execution pin.
    d.show({'fullTimingAndHoldPolicy': policy, 'notice': 'Timing ACK is NOT execution authority. Partial HOLD preserves all state. Planning estimates are not upper bounds; runtime deadlines and partial HOLD apply.'})
    require(d.ask('Type ACK TIMING AND HOLD to accept this full timing/HOLD proposal, or anything else to stop: ') == ACK, 'Timing policy not accepted')
    directory = d.new_run()
    d.show({'status': 'PUBLIC_RUN_CREATED', 'publicRunDirectory': directory, 'FUNDING_EXIT': 'NOT_STARTED'})
    d.prepare_selection()                    # unbounded local interaction BEFORE grant; no private capability
    proof_path = os.path.join(directory, 'reconcile-before-grant.json')
    proof = d.reconcile(setup, proof_path)      # fixed production store; HUMAN only
    require_proof(proof)
    require(d.ask(f'Review is prepared. Type READY FOR ONE FUNDING SEGMENT to start its {TARGET_AUTHORITY_TTL_SECONDS}s TTL: ') == READY, 'Owner not ready; no grant created')
    packet = d.public('authority', '--proof', proof_path, '--run-directory', directory)
    check_packet(packet, proof, minimum, setup=setup, timing_policy=policy, **packet_clock)
    d.show({'fullExactGrantReview': packet, 'fullTimingAndHoldPolicy': policy,
            'scope': 'ONE segment, only the displayed one or two untouched original recipients. No bootstrap, successor, retry, refresh, resend or reset authority.'})
    approved = d.ask('To authorize ONLY this exact segment, type its complete authoritySha256 exactly (anything else declines): ')
    require(approved == packet['authoritySha256'], 'Owner declined exact segment authority')
    authorization = {'format': 'sc10-funding-222-public-owner-authorization-v1', 'createdAt': now_iso(),
                     'authoritySha256': approved, 'authorityPath': packet['authorityPath'],
                     'expiresAt': packet['expiresAt'], 'fromPrefix': packet['fromPrefix'], 'toPrefix': packet['toPrefix'],
                     'approvedInstallation': d.installation,
                     'timingPolicySha256': digest(encoded(policy)), 'timingPolicy': policy, 'timingAndHoldAcknowledgment': ACK,
                     'typedExactHash': approved, 'scope': 'ONE_FUNDING_SEGMENT_ONLY_NO_RETRY_NO_BOOTSTRAP', 'packet': packet}
    durable_new(os.path.join(directory, 'owner-authorization.json'), encoded(authorization))
    # No duplicate public RPC campaign inside the TTL. This offline helper checks
    # the exact retained packet and pregrant proof; execute-segment itself repeats
    # actual fixed-store history and fresh public proof before claim/private load,
    # then both post-durability gates. None of those reviewed guards is replaced.
    verified = d.public('verify', '--authority', packet['authorityPath'], '--proof', proof_path,
                        '--minimum-seconds', str(minimum))
    require(verified['authoritySha256'] == approved and verified['authorityPath'] == packet['authorityPath'], 'Verified grant drift')
    check_packet(verified, proof, minimum, setup=setup, timing_policy=policy, **packet_clock)
    config = d.private_config()
    # Exact review, authorization persistence and configuration writes consume
    # original TTL. Only static path selection moved before the fresh grant.
    check_packet(verified, proof, minimum, setup=setup, timing_policy=policy, **packet_clock)
    command = [d.node, setup['cli'], EXECUTION_COMMAND, *setup['commonArgs'],
               '--authority', packet['authorityPath'], '--approve-authority-sha256', approved, '--signer-config', config]
    result = d.execute(command, epoch(packet['expiresAt']), os.path.join(directory, 'engine.log'), minimum_private, minimum)
    d.show({'status': 'ONE_ENGINE_ATTEMPT_FINISHED', 'exitCode': result, 'publicRunDirectory': directory, 'recovery': STOP})
    return 0 if result == 0 else 1


def main():
    if sys.argv[1:] == ['installation']:
        print(json.dumps(approved_installation(), sort_keys=True))
        return 0
    require(sys.argv[1:] in (['prepare'], ['human']), 'Usage: dao-sc10-funding-222.sh prepare | human (no overrides)')
    if sys.argv[1] == 'human':
        require(sys.stdin.isatty() and sys.stdout.isatty(), 'HUMAN mode requires a local interactive terminal')
    return run(sys.argv[1])


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (Halt, OSError, ValueError, KeyError, KeyboardInterrupt) as error:
        # Do not stringify arbitrary exceptions: never leak local private paths.
        print(json.dumps({'status': 'STOP', 'reason': str(error) if isinstance(error, Halt) else type(error).__name__, 'recovery': STOP}), file=sys.stderr)
        raise SystemExit(1)
