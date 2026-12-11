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
STAGE = 'startup'

CHILD_STAGES = {'sandbox_initialization', 'runtime_identity', 'public_context', 'loader_import',
                'reviewed_loader_prepassword', 'kdf', 'capability_discard'}
SIGNER_CODES = set('PRIVATE_PLATFORM PRIVATE_PATH PRIVATE_ANCESTOR_DIRECTORY PRIVATE_ANCESTOR_SYMLINK PRIVATE_ANCESTOR_OWNER PRIVATE_ANCESTOR_WRITABLE PRIVATE_INSIDE_CHECKOUT PRIVATE_PARENT_OWNER PRIVATE_PARENT_MODE PRIVATE_PARENT_REALPATH PRIVATE_FILESYSTEM PRIVATE_FILE_TYPE PRIVATE_FILE_LINKCOUNT PRIVATE_FILE_OWNER PRIVATE_FILE_MODE PRIVATE_FILE_SIZE PRIVATE_NOT_FOUND PRIVATE_NOT_DIRECTORY PRIVATE_ACCESS_DENIED PRIVATE_SYMLINK_LOOP PRIVATE_IO_FAILED CONFIG_JSON CONFIG_SCHEMA CONFIG_FORMAT CONFIG_CASE CONFIG_OWNER CONFIG_SOURCE CONFIG_ACCOUNTS CONFIG_ROLES CONFIG_ROLE_SCHEMA CONFIG_DUPLICATE_INODE CONFIG_STAGE KEYSTORE_JSON KEYSTORE_OBJECT KEYSTORE_DUPLICATE_CASE KEYSTORE_FORBIDDEN_METADATA KEYSTORE_VERSION KEYSTORE_ADDRESS_SHAPE KEYSTORE_ADDRESS_MISMATCH KEYSTORE_CIPHER KEYSTORE_CIPHERTEXT KEYSTORE_MAC KEYSTORE_IV KEYSTORE_SALT KEYSTORE_KDF PASSWORD_FD3_NOT_PIPE PASSWORD_FD3_IO PASSWORD_TIMEOUT PASSWORD_SIZE PASSWORD_FORMAT KDF_DECRYPT_FAILED KDF_ADDRESS_MISMATCH UNCLASSIFIED'.split())
SIGNER_CODES.update({'SANDBOX_INITIALIZATION', 'RUNTIME_VERSION', 'DEPENDENCY_IMPORT',
                     'PUBLIC_CONTEXT_IO', 'PUBLIC_CONTEXT_HASH', 'LOADER_IMPORT'})
DIAGNOSTIC_DESCRIPTOR = BASE / 'approved-installation.unlock-diagnostic.candidate.json'

BROKER_CODES = {
    'Grant expired before engine': 'BROKER_EXPIRED_BEFORE_ENGINE',
    'Insufficient remaining grant time immediately before engine entry': 'BROKER_ENTRY_RESERVE',
    'Grant expired before password consumer opened': 'BROKER_CONSUMER_DEADLINE',
    'Insufficient time at actual password consumer; no private input': 'BROKER_PRIVATE_RESERVE',
    'Grant/engine/consumer changed before password prompt': 'BROKER_CONSUMER_CHANGED_BEFORE_PROMPT',
    'Grant/engine/consumer changed before password delivery': 'BROKER_CONSUMER_CHANGED_BEFORE_DELIVERY',
    'Invalid password callback': 'BROKER_PASSWORD_CALLBACK',
    'Password prompt bound exceeds 20 seconds': 'PROMPT_TIMEOUT_CONFIGURATION',
    'Engine exited, consumer closed or grant expired during password prompt': 'PROMPT_CONSUMER_LOST',
    'Password prompt timeout; no automatic retry': 'PROMPT_TIMEOUT',
    'Password prompt closed': 'PROMPT_CLOSED',
    'Password too long': 'PROMPT_INPUT_TOO_LONG',
    'Invalid password input': 'PROMPT_INPUT_INVALID',
    'UNLOCK_ONLY_CHILD_TIMEOUT': 'CHILD_DEADLINE',
}

class BrokerFailure(Exception):
    def __init__(self, error, prompt_ms):
        # Exact fixed strings from the pinned broker only. Unknown exceptions
        # never expose exception text, errno paths, input or child stderr.
        code = BROKER_CODES.get(str(error), 'BROKER_UNCLASSIFIED')
        self.diagnostic = {'brokerReasonCode': code,
                           'hiddenPromptEntered': bool(prompt_ms),
                           'hiddenPromptMs': list(prompt_ms),
                           'passwordDeliveryOrKdfNotEstablished': True}

def scoped_broker(c, command, expires_at, log_path, *, executable, prompt, prompt_ms):
    try:
        return c.broker(command, expires_at, log_path, executable=executable, prompt=prompt)
    except (Exception, KeyboardInterrupt) as error:
        raise BrokerFailure(error, prompt_ms) from None

class ChildFailure(Exception):
    def __init__(self, code, report, prompt_reached):
        self.diagnostic = {'childExitCode': code, 'childStage': 'unavailable',
                           'passwordPromptReached': prompt_reached}
        if (isinstance(report, dict) and set(report) == {'format', 'status', 'stage', 'reasonCode', 'loaderPhase'}
                and report['format'] == 'sc10-unlock-only-failure-v2'
                and report['status'] == 'UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT'
                and isinstance(report['stage'], str) and report['stage'] in CHILD_STAGES
                and isinstance(report['reasonCode'], str) and report['reasonCode'] in SIGNER_CODES
                and report['loaderPhase'] in ('NONE', 'CONFIG', 'KEYSTORE', 'PASSWORD', 'KDF')):
            self.diagnostic.update({'childStage': report['stage'], 'reasonCode': report['reasonCode'],
                                    'loaderPhase': report['loaderPhase']})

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

def public_identity(c, installation):
    # Public bytes only, before any operator path or password. The worker still
    # independently validates this exact map/profile and the selected keystore.
    profile_raw = c.public_bytes(str(pathlib.Path(installation['root']) / 'docs/evidence/pr88-readiness-preparation/profile-candidate.json'))
    accounts_raw = c.public_bytes(installation['publicRoot'] + '/funding-222-public-setup-20261206/accounts.json')
    if hashlib.sha256(profile_raw).hexdigest() != c.PROFILE or hashlib.sha256(accounts_raw).hexdigest() != c.MAP:
        raise ValueError('PUBLIC_IDENTITY_HASH')
    profile, accounts = c.strict_json(profile_raw), c.strict_json(accounts_raw)
    if (profile['caseId'] != c.CASE or profile['accountsSha256'] != c.MAP
            or profile['owner'] != accounts['signerOwner']
            or accounts['approvedSourceCommit'] != c.SOURCE or accounts['chainId'] != '11155111'):
        raise ValueError('PUBLIC_IDENTITY_BINDING')
    address = accounts['accounts']['deployer']
    if not isinstance(address, str) or len(address) != 42 or not address.startswith('0x'):
        raise ValueError('PUBLIC_IDENTITY_ADDRESS')
    int(address[2:], 16)
    return {'caseId': c.CASE, 'accountsSha256': c.MAP, 'expectedDeployer': address,
            'helperSha': installation['helperSha']}

def unlock_only():
    global STAGE
    STAGE = 'diagnostic_installation_validation'
    c = load_controller()  # Original reviewed broker; diagnostic loader is a separate exact public pin.
    external = c.public_json(str(DIAGNOSTIC_DESCRIPTOR))
    installation = c.approved_installation(descriptor_path=str(DIAGNOSTIC_DESCRIPTOR), root=external['root'])
    worker = pathlib.Path(installation['root']) / 'scripts/sc10_unlock_only_worker.mjs'
    loader_sha = hashlib.sha256((pathlib.Path(installation['root']) / 'scripts/sc10_case_signers.mjs').read_bytes()).hexdigest()
    STAGE = 'public_case_identity_confirmation'
    identity = public_identity(c, installation)
    print('PUBLIC CASE IDENTITY (not wallet access or authority): ' + json.dumps(identity), flush=True)
    print('Select only the existing keystore belonging to this exact NEW case/map/deployer. Historical normalized20261203 is a different wallet set; normalization preserves key identity. Do not recreate keys, edit addresses, or substitute a historical map.', flush=True)
    confirmation = 'UNLOCK ONLY ' + identity['expectedDeployer']
    if input('Type ' + confirmation + ' to confirm this public deployer identity: ') != confirmation:
        raise ValueError('PUBLIC_IDENTITY_DECLINED')
    STAGE = 'real_local_selection_before_window'
    start = time.monotonic()
    path = input('LOCAL ONLY keystore for the confirmed NEW-case deployer (absolute path; never paste password here): ')
    selection = time.monotonic() - start
    if not os.path.isabs(path) or os.path.normpath(path) != path:
        raise ValueError('PATH_NOT_CANONICAL')
    print('UNLOCK ONLY: no signing/broadcast/network. One password attempt,20s prompt. Child max120s. Signer discarded by child exit.', flush=True)
    STAGE = 'operator_password_preparation_before_child'
    print('NO CHILD OR PASSWORD TIMER STARTED. Prepare the NEW-case deployer password locally now. Do not type/paste it here. After PASSWORD READY, installation/private validation runs; enter the password ONLY at the hidden Deployer password prompt, then press Enter within20s. Missing the deadline stops this one attempt; no retry.', flush=True)
    ready_start = time.monotonic()
    if input('Type PASSWORD READY only when prepared to answer the hidden prompt: ') != 'PASSWORD READY':
        raise ValueError('OPERATOR_NOT_READY')
    ready_wait = time.monotonic() - ready_start
    c.approved_installation(descriptor_path=str(DIAGNOSTIC_DESCRIPTOR), root=external['root'])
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
            code = scoped_broker(c, [installation['nodeExecutable'], str(worker), str(config)], time.time() + 120,
                                 str(log), executable=installation['nodeExecutable'], prompt=hidden, prompt_ms=prompt_ms)
            result = read_child_report(log, code, bool(prompt_ms))
            allowed = {'format', 'status', 'loaderWallMs', 'kdfWallMs', 'decrypts', 'signCalls', 'rpcCalls', 'capabilityDiscarded', 'prepasswordValidated', 'loaderSha256'}
            if (not isinstance(result, dict) or set(result) != allowed or result['signCalls'] != 0
                    or result['rpcCalls'] != 0 or not result['capabilityDiscarded']
                    or result['format'] != 'sc10-deployer-unlock-only-v2'
                    or result['status'] != 'UNLOCK_ONLY_PASS_NOT_AUTHORITY' or result['decrypts'] != 1
                    or not result['prepasswordValidated'] or result['loaderSha256'] != loader_sha):
                raise ValueError('UNLOCK_ONLY_OUTPUT_REJECTED')
            result.update({'staticSelectionSavingSSeconds': selection, 'hiddenPromptMs': prompt_ms,
                           'operatorReadyWaitBeforeChildSeconds': ready_wait,
                           'loaderWallIncludesHumanPasswordWait': True, 'notAuthorityOrTimingBound': True,
                           **identity})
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
        if isinstance(error, (ChildFailure, BrokerFailure)):
            report.update(error.diagnostic)
        print(json.dumps(report), file=sys.stderr)
        raise SystemExit(1)
