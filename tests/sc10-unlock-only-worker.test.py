"""Real loader/broker/pipe/PTY with disposable public-test keystore only."""
import importlib.util
import json
import os
import pathlib
import pty
import select
import subprocess
import tempfile
import threading
import time
import unittest

ROOT = pathlib.Path(__file__).parents[1]
NODE = os.environ.get('SC10_TEST_NODE', 'node')
PASSWORD = 'PUBLIC_SYNTHETIC_PASSWORD'

def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value); return value

c = module('reviewed_broker', ROOT / 'handoff/sc10-funding-222/dao-sc10-funding-222-controller.py')
parent = module('benchmark_parent', ROOT / 'scripts/sc10_unlock_only_benchmark.py')

class UnlockWorker(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='sc10-public-fake-unlock-')
        self.addCleanup(self.temp.cleanup); self.directory = pathlib.Path(self.temp.name)
        self.node = subprocess.check_output([NODE, '-p', 'process.execPath'], text=True).strip()
        setup = '''import {Wallet,encryptKeystoreJson} from ROOT_ETHER;
import {writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
const d=process.argv[1],w=new Wallet('0x'+BigInt(101).toString(16).padStart(64,'0'));
const m=JSON.stringify({accounts:{deployer:w.address}}),h=createHash('sha256').update(m).digest('hex');
const p={caseId:'synthetic-unlock-only',owner:'dung0611',accountsSha256:h};
await writeFile(d+'/accounts.json',m,{mode:0o600});await writeFile(d+'/profile.json',JSON.stringify(p),{mode:0o600});
await writeFile(d+'/wallet.json',await encryptKeystoreJson({address:w.address,privateKey:w.privateKey},'PUBLIC_SYNTHETIC_PASSWORD',{scrypt:{N:1024,r:8,p:1}}),{mode:0o600});
await writeFile(d+'/config.json',JSON.stringify({format:'dao-budget-sc10-case-signers-v1',caseId:p.caseId,owner:p.owner,deploymentSource:'e17ef61a8a51518005c38b0808cdc06fe7a68bbf',accountsSha256:h,signers:{deployer:{path:d+'/wallet.json'}}}),{mode:0o600});
'''.replace('ROOT_ETHER', json.dumps(str(ROOT / 'node_modules/ethers/lib.esm/index.js')))
        subprocess.run([self.node, '--input-type=module', '-e', setup, str(self.directory)], check=True, timeout=5, capture_output=True)
        self.launcher = self.directory / 'worker.mjs'
        options = {'sourceRoot': str(ROOT), 'configPath': str(self.directory / 'config.json'),
                   'profilePath': str(self.directory / 'profile.json'), 'accountsPath': str(self.directory / 'accounts.json')}
        self.program = "import {benchmarkUnlockOnly,UnlockOnlyFailure} from " + json.dumps((ROOT / 'scripts/sc10_unlock_only_worker.mjs').as_uri()) + ";\n"
        self.program += "try {console.log(JSON.stringify(await benchmarkUnlockOnly(" + json.dumps(options) + ")));}catch(error){const failure=error instanceof UnlockOnlyFailure?error:new UnlockOnlyFailure('runtime_identity');console.error(JSON.stringify({format:'sc10-unlock-only-failure-v2',status:'UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT',stage:failure.stage,reasonCode:failure.reasonCode,loaderPhase:failure.loaderPhase}));process.exitCode=1;}\n"
        self.launcher.write_text(self.program)
        self.prompts = 0

    def run_worker(self, password=PASSWORD, prompt=None):
        log = self.directory / ('result-' + str(time.monotonic_ns()) + '.log')
        def supplied(alive, timeout):
            self.assertTrue(alive()); self.prompts += 1
            return bytearray(password.encode())
        code = c.broker([self.node, str(self.launcher)], time.time() + 8, str(log), executable=self.node, prompt=prompt or supplied)
        text = log.read_text()
        self.assertNotIn(PASSWORD, text); self.assertNotIn('ciphertext', text); self.assertNotIn('privateKey', text)
        return code, json.loads(text), log

    def test_success_real_loader_anonymous_fd3_kdf_and_discard_no_sign(self):
        code, report, log = self.run_worker()
        self.assertEqual(code, 0); self.assertEqual(self.prompts, 1)
        self.assertEqual(report['decrypts'], 1); self.assertEqual(report['signCalls'], 0)
        self.assertEqual(report['rpcCalls'], 0); self.assertTrue(report['capabilityDiscarded'])
        self.assertGreater(report['kdfWallMs'], 0)

    def test_same_preprompt_symptom_from_unsafe_synthetic_wallet_metadata_is_not_fd3_failure(self):
        (self.directory / 'wallet.json').chmod(0o644)
        code, report, log = self.run_worker()
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 0)
        self.assertEqual(report['stage'], 'reviewed_loader_prepassword')
        with self.assertRaises(parent.ChildFailure) as error: parent.read_child_report(log, code, False)
        self.assertEqual(error.exception.diagnostic, {'childExitCode': 1, 'childStage': 'reviewed_loader_prepassword', 'passwordPromptReached': False, 'reasonCode': 'PRIVATE_FILE_MODE', 'loaderPhase': 'KEYSTORE'})

    def test_public_hash_mismatch_fails_before_private_and_password(self):
        (self.directory / 'accounts.json').write_text('{}')
        code, report, log = self.run_worker()
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 0)
        self.assertEqual(report['stage'], 'public_context')
        self.assertEqual(report['reasonCode'], 'PUBLIC_CONTEXT_HASH')

    def test_wrong_synthetic_password_reports_kdf_without_echo_or_retry(self):
        code, report, log = self.run_worker('WRONG_PUBLIC_FAKE_PASSWORD')
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 1)
        self.assertEqual(report['stage'], 'kdf')
        self.assertEqual(report['reasonCode'], 'KDF_DECRYPT_FAILED')

    def test_sandbox_initialization_failure_is_sanitized_inside_outer_guard(self):
        self.launcher.write_text("Object.defineProperty(globalThis,'WebSocket',{value:undefined,writable:false});\n" + self.program)
        code, report, log = self.run_worker()
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 0)
        self.assertEqual(report['stage'], 'sandbox_initialization')
        self.assertEqual(report['reasonCode'], 'SANDBOX_INITIALIZATION')
        self.assertNotIn('stack', log.read_text())

    def test_real_pty_hidden_input_delivered_only_after_reviewed_consumer(self):
        master, slave = pty.openpty(); observed = bytearray(); errors = []
        def input_after_prompt():
            try:
                end = time.monotonic() + 4
                while b'Deployer password' not in observed:
                    if time.monotonic() > end: raise TimeoutError()
                    if select.select([master], [], [], .05)[0]: observed.extend(os.read(master, 4096))
                os.write(master, PASSWORD.encode() + b'\n')
            except BaseException as error: errors.append(type(error).__name__)
        thread = threading.Thread(target=input_after_prompt)
        thread.start()
        def hidden(alive, timeout):
            self.prompts += 1
            return c.hidden_prompt(alive, timeout=2, tty_fd=slave)
        try:
            code, report, log = self.run_worker(prompt=hidden)
            thread.join(4)
            self.assertFalse(thread.is_alive()); self.assertEqual(errors, [])
            self.assertEqual(code, 0); self.assertEqual(self.prompts, 1)
            self.assertEqual(report['decrypts'], 1)
            while select.select([master], [], [], .01)[0]: observed.extend(os.read(master, 4096))
            self.assertNotIn(PASSWORD.encode(), observed)
        finally:
            os.close(master); os.close(slave)

    def test_untrusted_child_stderr_never_becomes_diagnostic_output(self):
        path = self.directory / 'unsafe-child.log'
        path.write_text('PRIVATE_SENTINEL_PATH_AND_SECRET')
        with self.assertRaises(parent.ChildFailure) as error: parent.read_child_report(path, 126, False)
        self.assertEqual(error.exception.diagnostic['childStage'], 'unavailable')
        self.assertNotIn('PRIVATE_SENTINEL', json.dumps(error.exception.diagnostic))

    def test_prepassword_reason_matrix_preserves_exact_guards(self):
        wallet = self.directory / 'wallet.json'
        config_path = self.directory / 'config.json'
        original_wallet = wallet.read_bytes()
        original_config = config_path.read_bytes()
        mutations = [
            ('missing', 'PRIVATE_NOT_FOUND', 'KEYSTORE'),
            ('directory', 'PRIVATE_FILE_TYPE', 'KEYSTORE'),
            ('symlink', 'PRIVATE_SYMLINK_LOOP', 'KEYSTORE'),
            ('relative', 'PRIVATE_PATH', 'KEYSTORE'),
            ('file_mode', 'PRIVATE_FILE_MODE', 'KEYSTORE'),
            ('hardlink', 'PRIVATE_FILE_LINKCOUNT', 'KEYSTORE'),
            ('parent_mode', 'PRIVATE_PARENT_MODE', 'CONFIG'),
            ('empty', 'PRIVATE_FILE_SIZE', 'KEYSTORE'),
            ('bad_json', 'KEYSTORE_JSON', 'KEYSTORE'),
            ('metadata', 'KEYSTORE_FORBIDDEN_METADATA', 'KEYSTORE'),
            ('version', 'KEYSTORE_VERSION', 'KEYSTORE'),
            ('address_shape', 'KEYSTORE_ADDRESS_SHAPE', 'KEYSTORE'),
            ('address_mismatch', 'KEYSTORE_ADDRESS_MISMATCH', 'KEYSTORE'),
            ('kdf', 'KEYSTORE_KDF', 'KEYSTORE'),
            ('cipher', 'KEYSTORE_CIPHER', 'KEYSTORE'),
            ('case', 'CONFIG_CASE', 'CONFIG'),
            ('roles', 'CONFIG_ROLES', 'CONFIG'),
        ]
        for kind, reason, phase in mutations:
            with self.subTest(kind=kind):
                wallet.write_bytes(original_wallet); wallet.chmod(0o600)
                config_path.write_bytes(original_config); self.directory.chmod(0o700)
                config = json.loads(original_config)
                store = json.loads(original_wallet)
                crypto = store.get('crypto', store.get('Crypto'))
                extra = None
                if kind == 'missing': config['signers']['deployer']['path'] = str(self.directory / 'absent.json')
                elif kind == 'directory':
                    extra = self.directory / 'directory-not-wallet'; extra.mkdir(mode=0o700)
                    config['signers']['deployer']['path'] = str(extra)
                elif kind == 'symlink':
                    extra = self.directory / 'link.json'; extra.symlink_to(wallet)
                    config['signers']['deployer']['path'] = str(extra)
                elif kind == 'relative': config['signers']['deployer']['path'] = 'wallet.json'
                elif kind == 'file_mode': wallet.chmod(0o644)
                elif kind == 'hardlink':
                    extra = self.directory / 'hardlink.json'; os.link(wallet, extra)
                elif kind == 'parent_mode': self.directory.chmod(0o750)
                elif kind == 'empty': wallet.write_text('')
                elif kind == 'bad_json': wallet.write_text('{SYNTHETIC_INVALID}')
                elif kind == 'metadata': store['x-ethers'] = {}
                elif kind == 'version': store['version'] = 2
                elif kind == 'address_shape': store.pop('address')
                elif kind == 'address_mismatch': store['address'] = '0' * 40
                elif kind == 'kdf': crypto['kdfparams']['n'] = 1073741824
                elif kind == 'cipher': crypto['cipher'] = 'unsupported'
                elif kind == 'case': config['caseId'] = 'wrong-case'
                elif kind == 'roles': config['signers']['A'] = {'path': str(wallet)}
                if kind in ('metadata', 'version', 'address_shape', 'address_mismatch', 'kdf', 'cipher'):
                    wallet.write_text(json.dumps(store))
                config_path.write_text(json.dumps(config))
                try:
                    code, report, log = self.run_worker()
                    self.assertEqual(code, 1); self.assertEqual(self.prompts, 0)
                    self.assertEqual(report['reasonCode'], reason)
                    self.assertEqual(report['loaderPhase'], phase)
                    with self.assertRaises(parent.ChildFailure) as failure: parent.read_child_report(log, code, False)
                    self.assertEqual(failure.exception.diagnostic['reasonCode'], reason)
                finally:
                    self.directory.chmod(0o700)
                    if extra is not None:
                        extra.rmdir() if extra.is_dir() and not extra.is_symlink() else extra.unlink()

    def test_network_signing_and_broadcast_calls_are_denied_after_unlock(self):
        options = {'sourceRoot': str(ROOT), 'configPath': str(self.directory / 'config.json'),
                   'profilePath': str(self.directory / 'profile.json'), 'accountsPath': str(self.directory / 'accounts.json')}
        program = "import {benchmarkUnlockOnly} from " + json.dumps((ROOT / 'scripts/sc10_unlock_only_worker.mjs').as_uri()) + ";"
        program += "const result=await benchmarkUnlockOnly(" + json.dumps(options) + ");"
        program += "const {Wallet}=await import(" + json.dumps((ROOT / 'node_modules/ethers/lib.esm/index.js').as_uri()) + ");"
        program += """let blocked=0;const reject=async f=>{try{await f();}catch{blocked++;}};
const net=await import('node:net');await reject(()=>net.default.createConnection({host:'127.0.0.1',port:1}));
await reject(()=>fetch('https://example.invalid',{method:'POST',body:JSON.stringify({method:'eth_sendRawTransaction',params:['SYNTHETIC_NOT_SIGNED']})}));
const wallet=new Wallet('0x'+BigInt(101).toString(16).padStart(64,'0'));await reject(()=>wallet.signTransaction({}));
if(blocked!==3)throw Error('SANDBOX_DENIAL_FAILED');console.log(JSON.stringify(result));"""
        self.launcher.write_text(program)
        code, report, log = self.run_worker()
        self.assertEqual(code, 0); self.assertEqual(self.prompts, 1)
        self.assertTrue(report['prepasswordValidated']); self.assertEqual(report['decrypts'], 1)

    def test_nonpipe_fd3_is_distinct_from_keystore_validation(self):
        run = subprocess.run(['bash', '-c', 'exec \"$@\" 3</dev/null', 'synthetic-fd3',
                              self.node, str(self.launcher)], capture_output=True, text=True, timeout=4)
        self.assertEqual(run.returncode, 1)
        report = json.loads(run.stderr)
        self.assertEqual(report['reasonCode'], 'PASSWORD_FD3_NOT_PIPE')
        self.assertEqual(report['loaderPhase'], 'PASSWORD')
        self.assertNotIn(PASSWORD, run.stdout + run.stderr)

    def test_actual_broker_prompt_timeout_is_distinct_and_reaps_without_retry(self):
        master, slave = pty.openpty(); prompt_ms = []; pids = []
        def spawn(*args):
            child = c.start_engine(*args); pids.append(child.pid); return child
        import types
        proxy = types.SimpleNamespace(broker=lambda *args, **kwargs: c.broker(*args, **kwargs, spawn=spawn))
        def hidden(alive, timeout):
            start = time.monotonic()
            try:
                return c.hidden_prompt(alive, timeout=0.1, tty_fd=slave)
            finally:
                prompt_ms.append((time.monotonic() - start) * 1000)
        try:
            with self.assertRaises(parent.BrokerFailure) as failure:
                parent.scoped_broker(proxy, [self.node, str(self.launcher)], time.time() + 5,
                                     str(self.directory / 'timeout.log'), executable=self.node,
                                     prompt=hidden, prompt_ms=prompt_ms)
            diagnostic = failure.exception.diagnostic
            self.assertEqual(diagnostic['brokerReasonCode'], 'PROMPT_TIMEOUT')
            self.assertTrue(diagnostic['hiddenPromptEntered'])
            self.assertEqual(len(pids), 1)
            self.assertFalse(pathlib.Path('/proc/' + str(pids[0])).exists())
            self.assertNotIn(PASSWORD, json.dumps(diagnostic))
        finally:
            os.close(master); os.close(slave)

    def test_actual_hidden_prompt_consumer_loss_is_not_keystore_or_password_error(self):
        master, slave = pty.openpty()
        try:
            with self.assertRaises(c.Halt) as failure:
                c.hidden_prompt(lambda: False, timeout=0.1, tty_fd=slave)
            diagnostic = parent.BrokerFailure(failure.exception, [0.1]).diagnostic
            self.assertEqual(diagnostic['brokerReasonCode'], 'PROMPT_CONSUMER_LOST')
            self.assertTrue(diagnostic['passwordDeliveryOrKdfNotEstablished'])
        finally:
            os.close(master); os.close(slave)

    def test_unknown_broker_failure_never_exports_exception_or_private_values(self):
        diagnostic = parent.BrokerFailure(ValueError('PRIVATE_SENTINEL_PATH_PASSWORD'), []).diagnostic
        self.assertEqual(diagnostic['brokerReasonCode'], 'BROKER_UNCLASSIFIED')
        self.assertFalse(diagnostic['hiddenPromptEntered'])
        self.assertNotIn('PRIVATE_SENTINEL', json.dumps(diagnostic))
        self.assertEqual(parent.BrokerFailure(TimeoutError('UNLOCK_ONLY_CHILD_TIMEOUT'), []).diagnostic['brokerReasonCode'], 'CHILD_DEADLINE')

    def test_actual_parent_runner_hidden_pty_end_to_end_and_child_reaping(self):
        import contextlib
        import io
        import types
        from unittest import mock
        # Only the public installation/context pin is a fixture; parent control
        # flow, configuration persistence, reviewed broker/FD3 and loader are real.
        installed = self.directory / 'synthetic-installation'
        scripts = installed / 'scripts'; scripts.mkdir(parents=True, mode=0o700)
        (scripts / 'sc10_case_signers.mjs').write_bytes((ROOT / 'scripts/sc10_case_signers.mjs').read_bytes())
        config = json.loads((self.directory / 'config.json').read_text())
        options = {'sourceRoot': str(ROOT), 'configPath': 'REPLACED_FROM_ARGV',
                   'profilePath': str(self.directory / 'profile.json'), 'accountsPath': str(self.directory / 'accounts.json')}
        program = "import {benchmarkUnlockOnly,UnlockOnlyFailure} from " + json.dumps((ROOT / 'scripts/sc10_unlock_only_worker.mjs').as_uri()) + ";"
        program += "const options=" + json.dumps(options) + ";options.configPath=process.argv[2];"
        program += "try{console.log(JSON.stringify(await benchmarkUnlockOnly(options)));}catch(error){const f=error instanceof UnlockOnlyFailure?error:new UnlockOnlyFailure('runtime_identity');console.error(JSON.stringify({format:'sc10-unlock-only-failure-v2',status:'UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT',stage:f.stage,reasonCode:f.reasonCode,loaderPhase:f.loaderPhase}));process.exitCode=1;}"
        (scripts / 'sc10_unlock_only_worker.mjs').write_text(program)
        profile_path = installed / 'docs/evidence/pr88-readiness-preparation/profile-candidate.json'
        profile_path.parent.mkdir(parents=True, mode=0o700)
        profile_path.write_bytes((self.directory / 'profile.json').read_bytes())
        public = self.directory / 'public'; setup = public / 'funding-222-public-setup-20261206'
        setup.mkdir(parents=True, mode=0o700)
        accounts = json.loads((self.directory / 'accounts.json').read_text())
        accounts.update({'signerOwner': 'dung0611', 'approvedSourceCommit': config['deploymentSource'], 'chainId': '11155111'})
        # Keep the complete public map hash bound in every synthetic context.
        import hashlib
        accounts_raw = json.dumps(accounts).encode()
        map_hash = hashlib.sha256(accounts_raw).hexdigest()
        (self.directory / 'accounts.json').write_bytes(accounts_raw)
        (setup / 'accounts.json').write_bytes(accounts_raw)
        profile = json.loads(profile_path.read_text()); profile['accountsSha256'] = map_hash
        profile_path.write_text(json.dumps(profile)); (self.directory / 'profile.json').write_bytes(profile_path.read_bytes())
        config['accountsSha256'] = map_hash
        descriptor = self.directory / 'diagnostic.json'
        descriptor.write_text(json.dumps({'root': str(installed)})); descriptor.chmod(0o600)
        installation = {'root': str(installed), 'publicRoot': str(public), 'helperSha': '9' * 40, 'nodeExecutable': self.node}
        validations = []; pids = []
        def approved(**kwargs):
            validations.append(kwargs); return installation
        def broker(*args, **kwargs):
            def spawn(*spawn_args):
                child = c.start_engine(*spawn_args); pids.append(child.pid); return child
            return c.broker(*args, **kwargs, spawn=spawn)
        master, slave = pty.openpty(); observed = bytearray(); errors = []
        def type_after_prompt():
            try:
                end = time.monotonic() + 5
                while b'Deployer password' not in observed:
                    if time.monotonic() > end: raise TimeoutError()
                    if select.select([master], [], [], .05)[0]: observed.extend(os.read(master, 4096))
                os.write(master, PASSWORD.encode() + b'\n')
            except BaseException as error: errors.append(type(error).__name__)
        proxy = types.SimpleNamespace(public_json=c.public_json, public_bytes=c.public_bytes, strict_json=c.strict_json,
          approved_installation=approved, PROFILE=hashlib.sha256(profile_path.read_bytes()).hexdigest(),
          CASE=config['caseId'], SOURCE=config['deploymentSource'], MAP=config['accountsSha256'],
          durable_new=c.durable_new, encoded=c.encoded, broker=broker,
          hidden_prompt=lambda alive, timeout: c.hidden_prompt(alive, timeout=min(timeout, 2), tty_fd=slave))
        output = io.StringIO(); thread = threading.Thread(target=type_after_prompt); thread.start()
        try:
            with mock.patch.object(parent, 'BASE', self.directory), \
                 mock.patch.object(parent, 'DIAGNOSTIC_DESCRIPTOR', descriptor), \
                 mock.patch.object(parent, 'load_controller', return_value=proxy), \
                 mock.patch('builtins.input', side_effect=['UNLOCK ONLY ' + accounts['accounts']['deployer'], str(self.directory / 'wallet.json'), 'PASSWORD READY']), \
                 contextlib.redirect_stdout(output):
                parent.unlock_only()
            thread.join(5); self.assertFalse(thread.is_alive()); self.assertEqual(errors, [])
            report = json.loads(output.getvalue().splitlines()[-1])
            self.assertEqual(report['status'], 'UNLOCK_ONLY_PASS_NOT_AUTHORITY')
            self.assertTrue(report['prepasswordValidated']); self.assertTrue(report['capabilityDiscarded'])
            self.assertEqual(report['decrypts'], 1); self.assertGreater(report['kdfWallMs'], 0)
            self.assertEqual(report['signCalls'], 0); self.assertEqual(report['rpcCalls'], 0)
            self.assertEqual(len(report['hiddenPromptMs']), 1); self.assertEqual(len(validations), 2)
            self.assertEqual(len(pids), 1); self.assertFalse(pathlib.Path('/proc/' + str(pids[0])).exists())
            self.assertEqual(list(self.directory.glob('sc10-unlock-only-*')), [])
            self.assertNotIn(PASSWORD, output.getvalue()); self.assertNotIn(PASSWORD.encode(), observed)
            self.assertNotIn('ciphertext', output.getvalue())
            print('SYNTHETIC_E2E_TIMING ' + json.dumps({'kdfWallMs': report['kdfWallMs'], 'loaderWallMs': report['loaderWallMs'], 'hiddenPromptMs': report['hiddenPromptMs'], 'realWallet': False}))
        finally:
            os.close(master); os.close(slave)

if __name__ == '__main__': unittest.main()
