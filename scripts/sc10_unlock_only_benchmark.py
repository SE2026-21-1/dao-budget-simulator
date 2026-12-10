#!/usr/bin/python3
"""Operator-authorized local TTY only. No password in argv/env/files or output."""
import hashlib
import importlib.util
import json
import os
import pathlib
import select
import signal
import sys
import tempfile
import time

BASE = pathlib.Path('/home/ptdung/.local/share/dao-pr88-preparation/remaining-path-20261208-uid1000')
ROOT = BASE / 'helper-dd9fd14'
WORKER = pathlib.Path(__file__).with_name('sc10_unlock_only_worker.mjs').resolve()
STAGE = 'startup'

CHILD_STAGES = {'sandbox_initialization', 'runtime_identity', 'public_context', 'loader_import',
                'reviewed_loader_prepassword', 'kdf', 'capability_discard'}

class ChildFailure(Exception):
    def __init__(self, code, report, prompt_reached):
        self.diagnostic = {'childExitCode': code, 'childStage': 'unavailable',
                           'passwordPromptReached': prompt_reached}
        if (isinstance(report, dict) and set(report) == {'format', 'status', 'stage'}
                and report['format'] == 'sc10-unlock-only-failure-v1'
                and report['status'] == 'UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT'
                and isinstance(report['stage'], str) and report['stage'] in CHILD_STAGES):
            self.diagnostic['childStage'] = report['stage']

def read_child_report(log, code, prompt_reached):
    # Never print raw child stderr/exception/path; only an allowlisted stage.
    report = None
    try:
        if log.stat().st_size <= 65536:
            report = json.loads(log.read_text())
    except (OSError, ValueError):
        pass
    if code != 0:
        raise ChildFailure(code, report, prompt_reached)
    return report

def load_controller():
    spec = importlib.util.spec_from_file_location('reviewed', ROOT / 'handoff/sc10-funding-222/dao-sc10-funding-222-controller.py')
    controller = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(controller)
    return controller

def bounded_line(prompt, timeout=320):
    print(prompt, flush=True)
    if not select.select([sys.stdin], [], [], timeout)[0]:
        raise TimeoutError('REHEARSAL_TIMEOUT')
    value = sys.stdin.readline()
    if not value:
        raise EOFError()
    return value.rstrip('\r\n')

def rehearsal():
    global STAGE
    STAGE = 'synthetic_static_selection_before_window'
    print('SYNTHETIC REHEARSAL ONLY. NO AUTHORITY, WALLET, RPC, LEDGER OR EXECUTION.', flush=True)
    start = time.monotonic()
    input('Synthetic static selection BEFORE any window: type /SYNTHETIC and press Enter (no file opened, no timeout): ')
    selection = time.monotonic() - start
    digest = hashlib.sha256(b'SYNTHETIC_NOT_AUTHORITY_TTL720_REHEARSAL').hexdigest()
    print('SYNTHETIC one-segment review. TTL720 candidate, next-sign120s, dispatch30s. No transaction will be created.\nSynthetic hash: ' + digest, flush=True)
    STAGE = 'synthetic_exact_review'
    start = time.monotonic()
    answer = bounded_line('Type the synthetic hash exactly; timeout320s (720 minus strict400s entry reserve), no retry.')
    elapsed = time.monotonic() - start
    if answer != digest:
        raise ValueError('SYNTHETIC_DECLINED')
    print(json.dumps({'status': 'SYNTHETIC_HUMAN_REHEARSAL_NOT_AUTHORITY', 'staticSelectionSavingSSeconds': selection,
                      'exactSyntheticReviewSeconds': elapsed, 'realWalletAccess': False, 'rpcCalls': 0, 'signCalls': 0}))

def unlock_only():
    global STAGE
    STAGE = 'reviewed_installation_validation'
    c = load_controller()
    installation = c.approved_installation(descriptor_path=str(BASE / 'approved-installation.dd9fd14.candidate.json'), root=str(ROOT))
    if installation['helperSha'] != 'dd9fd14a23515a66446b67d84e70f1c97cc98b32':
        raise ValueError('REVIEWED_HELPER_DRIFT')
    STAGE = 'real_local_selection_before_window'
    start = time.monotonic()
    path = input('LOCAL ONLY deployer keystore absolute path (never paste password here): ')
    selection = time.monotonic() - start
    if not os.path.isabs(path) or os.path.normpath(path) != path:
        raise ValueError('PATH_NOT_CANONICAL')
    print('UNLOCK ONLY: no signing/broadcast/network. One password attempt,20s prompt. Child max120s. Signer discarded by child exit.', flush=True)
    if input('Type UNLOCK ONLY to proceed: ') != 'UNLOCK ONLY':
        raise ValueError('DECLINED')
    c.approved_installation(descriptor_path=str(BASE / 'approved-installation.dd9fd14.candidate.json'), root=str(ROOT))
    STAGE = 'unlock_only_child'
    with tempfile.TemporaryDirectory(prefix='sc10-unlock-only-', dir=BASE) as directory:
        config = pathlib.Path(directory) / 'config.json'
        c.durable_new(str(config), c.encoded({'format': 'dao-budget-sc10-case-signers-v1', 'caseId': c.CASE,
          'owner': 'dung0611', 'deploymentSource': c.SOURCE, 'accountsSha256': c.MAP, 'signers': {'deployer': {'path': path}}}))
        prompt_ms = []
        def hidden(alive, timeout):
            start = time.monotonic()
            try:
                return c.hidden_prompt(alive, timeout=timeout)
            finally:
                prompt_ms.append((time.monotonic() - start) * 1000)
        def deadline(signum, frame):
            raise TimeoutError('UNLOCK_ONLY_CHILD_TIMEOUT')
        old = signal.signal(signal.SIGALRM, deadline)
        signal.alarm(120)
        try:
            log = pathlib.Path(directory) / 'result.log'
            code = c.broker([installation['nodeExecutable'], str(WORKER), str(config)], time.time() + 120,
                            str(log), executable=installation['nodeExecutable'], prompt=hidden)
            result = read_child_report(log, code, bool(prompt_ms))
            allowed = {'format', 'status', 'loaderWallMs', 'kdfWallMs', 'decrypts', 'signCalls', 'rpcCalls', 'capabilityDiscarded', 'helperSha'}
            if set(result) != allowed or result['signCalls'] != 0 or result['rpcCalls'] != 0 or not result['capabilityDiscarded']:
                raise ValueError('UNLOCK_ONLY_OUTPUT_REJECTED')
            result.update({'staticSelectionSavingSSeconds': selection, 'hiddenPromptMs': prompt_ms,
                           'loaderWallIncludesHumanPasswordWait': True, 'notAuthorityOrTimingBound': True})
            print(json.dumps(result))
        finally:
            signal.alarm(0)
            signal.signal(signal.SIGALRM, old)

if __name__ == '__main__':
    try:
        os.umask(0o077)
        if not sys.stdin.isatty() or not sys.stdout.isatty() or sys.argv[1:] not in (['unlock-only'], ['rehearsal']):
            raise ValueError('LOCAL_TTY_AND_EXACT_MODE_REQUIRED')
        rehearsal() if sys.argv[1] == 'rehearsal' else unlock_only()
    except (Exception, KeyboardInterrupt) as error:
        report = {'status': 'SCOPED_TIMING_FAIL_STOP_NO_RETRY_NO_SECRET_OUTPUT',
                  'stage': STAGE, 'errorClass': type(error).__name__}
        if isinstance(error, ChildFailure):
            report.update(error.diagnostic)
        print(json.dumps(report), file=sys.stderr)
        raise SystemExit(1)
