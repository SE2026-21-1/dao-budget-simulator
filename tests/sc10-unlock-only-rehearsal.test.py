import hashlib
import contextlib
import importlib.util
import io
import json
import os
import pathlib
import pty
import select
import subprocess
import tempfile
import types
import time
import unittest
from unittest import mock

RUNNER = pathlib.Path(__file__).parents[1] / 'scripts/sc10_unlock_only_benchmark.py'

class LocalRehearsal(unittest.TestCase):
    def test_noninteractive_refuses_before_any_wallet_selection(self):
        run = subprocess.run(['/usr/bin/python3', '-I', '-B', str(RUNNER), 'unlock-only'], input='', text=True, capture_output=True, timeout=3)
        self.assertEqual(run.returncode, 1)
        self.assertNotIn('keystore', run.stdout)
        self.assertIn('NO_SECRET_OUTPUT', run.stderr)

    def exercise(self, answer):
        master, slave = pty.openpty()
        child = subprocess.Popen(['/usr/bin/python3', '-I', '-B', str(RUNNER), 'rehearsal'], stdin=slave, stdout=slave, stderr=slave, close_fds=True)
        os.close(slave)
        output = bytearray()
        def until(text):
            end = time.monotonic() + 3
            while text not in output:
                self.assertLess(time.monotonic(), end)
                if select.select([master], [], [], .05)[0]:
                    output.extend(os.read(master, 8192))
        try:
            until(b'/SYNTHETIC and press Enter'); os.write(master, b'/SYNTHETIC/NOT_OPENED\n')
            until(b'exactly; timeout320s'); os.write(master, answer + b'\n')
            self.assertIsNotNone(child.wait(timeout=3))
            while select.select([master], [], [], .01)[0]:
                try: output.extend(os.read(master, 8192))
                except OSError: break
            return child.returncode, output.decode()
        finally:
            if child.poll() is None: child.kill(); child.wait()
            os.close(master)

    def test_real_pty_fake_rehearsal_reports_human_time_not_authority(self):
        code, output = self.exercise(hashlib.sha256(b'SYNTHETIC_NOT_AUTHORITY_TTL720_REHEARSAL').hexdigest().encode())
        self.assertEqual(code, 0)
        self.assertIn('SYNTHETIC_HUMAN_REHEARSAL_NOT_AUTHORITY', output)
        self.assertIn('"rpcCalls": 0', output)
        self.assertIn('"signCalls": 0', output)

    def test_wrong_hash_declines_without_success_or_retry(self):
        code, output = self.exercise(b'WRONG')
        self.assertEqual(code, 1)
        self.assertNotIn('"staticSelectionSavingSSeconds"', output)
        self.assertIn('FAIL_STOP', output)

class PublicCaseIdentity(unittest.TestCase):
    def setUp(self):
        spec = importlib.util.spec_from_file_location('identity_parent', RUNNER)
        self.parent = importlib.util.module_from_spec(spec); spec.loader.exec_module(self.parent)
        self.temp = tempfile.TemporaryDirectory(prefix='sc10-public-identity-'); self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.profile = self.root / 'docs/evidence/pr88-readiness-preparation/profile-candidate.json'
        self.profile.parent.mkdir(parents=True)
        self.accounts = self.root / 'funding-222-public-setup-20261206/accounts.json'
        self.accounts.parent.mkdir()
        self.address = '0xf5a9b7d880FF265F074377225e2Ba3457D599a63'
        self.map = {'signerOwner': 'synthetic-owner', 'approvedSourceCommit': 'e' * 40,
                    'chainId': '11155111', 'accounts': {'deployer': self.address}}
        self.accounts.write_text(json.dumps(self.map))
        self.c = types.SimpleNamespace(public_bytes=lambda path: pathlib.Path(path).read_bytes(), strict_json=json.loads,
                                       CASE='synthetic-new-case', SOURCE='e' * 40,
                                       MAP=hashlib.sha256(self.accounts.read_bytes()).hexdigest())
        self.p = {'caseId': self.c.CASE, 'accountsSha256': self.c.MAP, 'owner': self.map['signerOwner']}
        self.pin_profile()
        self.installation = {'root': str(self.root), 'publicRoot': str(self.root), 'helperSha': '9' * 40}

    def pin_profile(self):
        self.profile.write_text(json.dumps(self.p))
        self.c.PROFILE = hashlib.sha256(self.profile.read_bytes()).hexdigest()

    def test_public_identity_is_from_exact_bound_bytes_not_keystore_or_directory_name(self):
        self.assertEqual(self.parent.public_identity(self.c, self.installation),
                         {'caseId': self.c.CASE, 'accountsSha256': self.c.MAP,
                          'expectedDeployer': self.address, 'helperSha': '9' * 40})

    def test_changed_public_map_or_profile_is_rejected_before_selection(self):
        for file in (self.accounts, self.profile):
            with self.subTest(file=file.name):
                raw = file.read_bytes(); file.write_text('{}')
                with self.assertRaisesRegex(ValueError, 'PUBLIC_IDENTITY_HASH'):
                    self.parent.public_identity(self.c, self.installation)
                file.write_bytes(raw)

    def test_case_and_map_rebinding_are_rejected(self):
        for key, wrong in [('caseId', 'different-case'), ('accountsSha256', '0' * 64), ('owner', 'wrong-owner')]:
            with self.subTest(key=key):
                original = self.p[key]; self.p[key] = wrong; self.pin_profile()
                with self.assertRaisesRegex(ValueError, 'PUBLIC_IDENTITY_BINDING'):
                    self.parent.public_identity(self.c, self.installation)
                self.p[key] = original; self.pin_profile()

    def test_historical_identity_confirmation_never_selects_wallet_or_spawns_child(self):
        scripts = self.root / 'scripts'; scripts.mkdir()
        (scripts / 'sc10_case_signers.mjs').write_text('PUBLIC_FIXTURE_NO_PRIVATE_MATERIAL')
        self.c.public_json = lambda path: self.installation
        self.c.approved_installation = mock.Mock(return_value=self.installation)
        self.c.broker = mock.Mock(); self.c.durable_new = mock.Mock()
        with mock.patch.object(self.parent, 'load_controller', return_value=self.c), \
             mock.patch('builtins.input', return_value='UNLOCK ONLY 0xaC2E20c1157d4b31DCDF368405A81Ae98B27F569') as answer, \
             contextlib.redirect_stdout(io.StringIO()) as output:
            with self.assertRaisesRegex(ValueError, 'PUBLIC_IDENTITY_DECLINED'):
                self.parent.unlock_only()
        self.assertEqual(answer.call_count, 1)
        self.assertIn(self.address, output.getvalue()); self.assertIn(self.c.CASE, output.getvalue())
        self.c.broker.assert_not_called(); self.c.durable_new.assert_not_called()

    def test_password_readiness_decline_never_starts_child_timer_or_private_config(self):
        scripts = self.root / 'scripts'; scripts.mkdir()
        (scripts / 'sc10_case_signers.mjs').write_text('PUBLIC_FIXTURE_NO_PRIVATE_MATERIAL')
        self.c.public_json = lambda path: self.installation
        self.c.approved_installation = mock.Mock(return_value=self.installation)
        self.c.broker = mock.Mock(); self.c.durable_new = mock.Mock()
        with mock.patch.object(self.parent, 'load_controller', return_value=self.c), \
             mock.patch('builtins.input', side_effect=['UNLOCK ONLY ' + self.address, '/SYNTHETIC_NOT_OPENED', 'NOT READY']), \
             mock.patch.object(self.parent.signal, 'alarm') as alarm, \
             contextlib.redirect_stdout(io.StringIO()) as output:
            with self.assertRaisesRegex(ValueError, 'OPERATOR_NOT_READY'):
                self.parent.unlock_only()
        self.assertIn('NO CHILD OR PASSWORD TIMER STARTED', output.getvalue())
        self.c.broker.assert_not_called(); self.c.durable_new.assert_not_called()
        alarm.assert_not_called()

if __name__ == '__main__': unittest.main()
