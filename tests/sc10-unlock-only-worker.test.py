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
const p={caseId:'synthetic-unlock-only',owner:'synthetic-owner',accountsSha256:h};
await writeFile(d+'/accounts.json',m,{mode:0o600});await writeFile(d+'/profile.json',JSON.stringify(p),{mode:0o600});
await writeFile(d+'/wallet.json',await encryptKeystoreJson({address:w.address,privateKey:w.privateKey},'PUBLIC_SYNTHETIC_PASSWORD',{scrypt:{N:1024,r:8,p:1}}),{mode:0o600});
await writeFile(d+'/config.json',JSON.stringify({format:'dao-budget-sc10-case-signers-v1',caseId:p.caseId,owner:p.owner,deploymentSource:'e17ef61a8a51518005c38b0808cdc06fe7a68bbf',accountsSha256:h,signers:{deployer:{path:d+'/wallet.json'}}}),{mode:0o600});
'''.replace('ROOT_ETHER', json.dumps(str(ROOT / 'node_modules/ethers/lib.esm/index.js')))
        subprocess.run([self.node, '--input-type=module', '-e', setup, str(self.directory)], check=True, timeout=5, capture_output=True)
        self.launcher = self.directory / 'worker.mjs'
        options = {'sourceRoot': str(ROOT), 'configPath': str(self.directory / 'config.json'),
                   'profilePath': str(self.directory / 'profile.json'), 'accountsPath': str(self.directory / 'accounts.json')}
        self.program = "import {benchmarkUnlockOnly,UnlockOnlyFailure} from " + json.dumps((ROOT / 'scripts/sc10_unlock_only_worker.mjs').as_uri()) + ";\n"
        self.program += "try {console.log(JSON.stringify(await benchmarkUnlockOnly(" + json.dumps(options) + ")));}catch(error){console.error(JSON.stringify({format:'sc10-unlock-only-failure-v1',status:'UNLOCK_ONLY_FAIL_STOP_NO_SECRET_OUTPUT',stage:error instanceof UnlockOnlyFailure?error.stage:'runtime_identity'}));process.exitCode=1;}\n"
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
        self.assertEqual(error.exception.diagnostic, {'childExitCode': 1, 'childStage': 'reviewed_loader_prepassword', 'passwordPromptReached': False})

    def test_public_hash_mismatch_fails_before_private_and_password(self):
        (self.directory / 'accounts.json').write_text('{}')
        code, report, log = self.run_worker()
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 0)
        self.assertEqual(report['stage'], 'public_context')

    def test_wrong_synthetic_password_reports_kdf_without_echo_or_retry(self):
        code, report, log = self.run_worker('WRONG_PUBLIC_FAKE_PASSWORD')
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 1)
        self.assertEqual(report['stage'], 'kdf')

    def test_sandbox_initialization_failure_is_sanitized_inside_outer_guard(self):
        self.launcher.write_text("Object.defineProperty(globalThis,'WebSocket',{value:undefined,writable:false});\n" + self.program)
        code, report, log = self.run_worker()
        self.assertEqual(code, 1); self.assertEqual(self.prompts, 0)
        self.assertEqual(report['stage'], 'sandbox_initialization')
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

if __name__ == '__main__': unittest.main()
