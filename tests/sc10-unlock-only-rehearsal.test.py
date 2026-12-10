import hashlib
import os
import pathlib
import pty
import select
import subprocess
import time
import unittest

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

if __name__ == '__main__': unittest.main()
