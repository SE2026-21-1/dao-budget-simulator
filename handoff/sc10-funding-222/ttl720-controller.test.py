"""Known-fake-only candidate controller tests; never production descriptor/keystore/RPC."""
import copy
import importlib.util
import pathlib
import tempfile
import time
import unittest
from unittest import mock

here = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location('fake_controller_fixtures', here / 'dao-sc10-funding-222-human.test.py')
fixtures = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixtures)
c = fixtures.c
c.select_ttl720_candidate()

class CandidateDependencies(fixtures.FakeDependencies):
    def public(self, *args):
        value = super().public(*args)
        if args[0] == 'authority':
            authority = value['authority']
            authority['format'] = 'dao-budget-sc10-funding-segment-authority-v5'
            authority['maxAgeSeconds'] = 720
            authority['expiresAt'] = fixtures.iso(c.epoch(authority['createdAt']) + 720)
            value['expiresAt'] = authority['expiresAt']
            raw = c.encoded(authority)
            pathlib.Path(value['authorityPath']).write_bytes(raw)
            value['authoritySha256'] = c.digest(raw)
            self.packet = copy.deepcopy(value)
        return value

class TTL720ControllerTests(unittest.TestCase):

    def test_real_production_prepare_reads_candidate_policy_not_captured_480_class_default(self):
        with tempfile.TemporaryDirectory() as root:
            fixture = CandidateDependencies(pathlib.Path(root))
            production = c.Production()
            production.installation = fixture.installation
            shown = []
            with mock.patch.object(production, 'approve'), \
                 mock.patch.object(production, 'public', return_value=fixture.setup), \
                 mock.patch.object(production, 'show', side_effect=shown.append), \
                 mock.patch.object(c, 'public_bytes', side_effect=lambda path: pathlib.Path(path).read_bytes()):
                self.assertEqual(c.run('prepare', production), 0)
            self.assertEqual(shown[-1]['status'], 'TIMING_REVIEW_REQUIRED_NOT_AUTHORITY')
            self.assertEqual(shown[-1]['fullTimingAndHoldPolicy']['targetAuthorityTtlSeconds'], 720)
    def test_starts_0_to_5_separate_exact_decision_original_range_and_preparation(self):
        for prefix in range(6):
            with self.subTest(prefix=prefix), tempfile.TemporaryDirectory() as root:
                d = CandidateDependencies(pathlib.Path(root))
                d.proof['confirmedPrefix'] = prefix
                self.assertEqual(c.run('human', d), 0)
                self.assertEqual(d.packet['authority']['maxAgeSeconds'], 720)
                self.assertEqual(d.packet['toPrefix'], (prefix // 2 + 1) * 2)
                self.assertLess(d.events.index('selection'), d.events.index('reconcile'))
                self.assertEqual(d.events.count('authority'), 1)
                self.assertEqual(d.events.count('execute'), 1)

    def test_old_policy_and_substituted_lifetime_fail_before_confirmation(self):
        for field, value in [('format', 'sc10-funding-222-timing-policy-v4'), ('targetAuthorityTtlSeconds', 480), ('boundProfileTtlSeconds', 480)]:
            with self.subTest(field=field), tempfile.TemporaryDirectory() as root:
                d = CandidateDependencies(pathlib.Path(root))
                policy = c.public_json(d.policy_path)
                policy[field] = value
                pathlib.Path(d.policy_path).write_bytes(c.encoded(policy))
                with self.assertRaises(c.Halt):
                    c.run('human', d)
                self.assertNotIn('authority', d.events)
                self.assertNotIn('private', d.events)

    def test_expired_raw_authority_and_old_format_cannot_be_reinterpreted(self):
        with tempfile.TemporaryDirectory() as root:
            d = CandidateDependencies(pathlib.Path(root)); d.new_run()
            p = d.public('authority', '--proof', str(d.directory / 'reconcile-before-grant.json'), '--run-directory', str(d.directory))
            expiry = c.epoch(p['expiresAt'])
            for now in [expiry, expiry + 1, c.epoch(p['createdAt']) - 1]:
                with self.assertRaises(c.Halt):
                    c.check_packet(p, d.proof, 0, clock=lambda: now)
            old = copy.deepcopy(p); old['authority']['format'] = 'dao-budget-sc10-funding-segment-authority-v4'
            with self.assertRaises(c.Halt):
                c.check_packet(old, d.proof, 0)
            self.assertNotIn('execute', d.events)

    def test_candidate_descriptor_default_is_separate_and_production_descriptor_rejected(self):
        self.assertTrue(c.DESCRIPTOR.endswith('/funding-222-ttl720-approved-installation.json'))
        self.assertEqual(c.INSTALLATION_FORMAT, 'sc10-funding-222-approved-installation-v4')
        with mock.patch.object(c, 'canonical_path', side_effect=FileNotFoundError) as path:
            with self.assertRaises(FileNotFoundError):
                c.approved_installation()
            self.assertEqual(path.call_args.args[0], c.DESCRIPTOR)

if __name__ == '__main__':
    unittest.main()
