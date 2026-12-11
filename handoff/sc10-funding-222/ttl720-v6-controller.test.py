"""Synthetic dependencies/owned descriptors only; never a real pin, prompt or wallet."""
import copy
import importlib.util
import pathlib
import tempfile
import unittest
from unittest import mock

here = pathlib.Path(__file__).parent

def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, here / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

fixtures = load('v6_fake_human', 'dao-sc10-funding-222-human.test.py')
c = fixtures.c
c.select_ttl720_v6_candidate()
installation_fixtures = load('v6_fake_installation', 'installation.test.py')
installation_fixtures.c.select_ttl720_v6_candidate()

class CandidateDependencies(fixtures.FakeDependencies):
    execution_command = 'execute-deadline-segment'

    def public(self, *args):
        value = super().public(*args)
        if args[0] == 'authority':
            authority = value['authority']
            authority['format'] = 'dao-budget-sc10-funding-segment-authority-v6'
            authority['maxAgeSeconds'] = 720
            authority['expiresAt'] = fixtures.iso(c.epoch(authority['createdAt']) + 720)
            authority['sharedDeadline'] = {'format': c.SHARED_DEADLINE_FORMAT, 'expiresAt': authority['expiresAt']}
            value['expiresAt'] = authority['expiresAt']
            raw = c.encoded(authority)
            pathlib.Path(value['authorityPath']).write_bytes(raw)
            value['authoritySha256'] = c.digest(raw)
            self.packet = copy.deepcopy(value)
        return value

class V6ControllerTests(unittest.TestCase):
    def test_all_starts_keep_one_exact_decision_and_isolated_engine_entrypoint(self):
        for prefix in range(6):
            with self.subTest(prefix=prefix), tempfile.TemporaryDirectory() as root:
                d = CandidateDependencies(pathlib.Path(root))
                d.proof['confirmedPrefix'] = prefix
                self.assertEqual(c.run('human', d), 0)
                authority = d.packet['authority']
                self.assertEqual(authority['fromPrefix'], prefix)
                self.assertEqual(authority['toPrefix'], (prefix // 2 + 1) * 2)
                self.assertEqual(authority['sharedDeadline']['expiresAt'], authority['expiresAt'])
                self.assertEqual(d.events.count('authority'), 1)
                self.assertEqual(d.events.count('execute'), 1)
                self.assertLess(d.events.index('selection'), d.events.index('reconcile'))

    def test_old_policy_or_route_substitutions_stop_before_any_ack_or_private_input(self):
        for field, value in [('format', 'sc10-funding-222-timing-policy-v5'),
                             ('executionCommand', 'execute-segment'),
                             ('authorityFormat', 'dao-budget-sc10-funding-segment-authority-v5'),
                             ('installationFormat', 'sc10-funding-222-approved-installation-v4'),
                             ('minimumSecondsBeforeExecute', 399), ('minimumSecondsBeforePrivateInput', 299)]:
            with self.subTest(field=field), tempfile.TemporaryDirectory() as root:
                d = CandidateDependencies(pathlib.Path(root))
                policy = c.public_json(d.policy_path); policy[field] = value
                pathlib.Path(d.policy_path).write_bytes(c.encoded(policy))
                with self.assertRaises(c.Halt):
                    c.run('human', d)
                self.assertEqual(d.events, ['check'])

    def test_raw_shared_deadline_schema_hash_and_expiry_cannot_be_reinterpreted(self):
        with tempfile.TemporaryDirectory() as root:
            d = CandidateDependencies(pathlib.Path(root)); d.new_run()
            original = d.public('authority', '--proof', str(d.directory / 'reconcile-before-grant.json'), '--run-directory', str(d.directory))
            now = c.epoch(original['createdAt']) + 1
            for patch in [{'format': 'dao-budget-sc10-funding-segment-authority-v5'}, {'sharedDeadline': None},
                          {'sharedDeadline': {**original['authority']['sharedDeadline'], 'extra': True}},
                          {'sharedDeadline': {**original['authority']['sharedDeadline'], 'expiresAt': fixtures.iso(now + 721)}},
                          {'maxAgeSeconds': 480}]:
                packet = copy.deepcopy(original); packet['authority'].update(patch)
                raw = c.encoded(packet['authority']); pathlib.Path(packet['authorityPath']).write_bytes(raw)
                packet['authoritySha256'] = c.digest(raw)
                with self.assertRaises(c.Halt):
                    c.check_packet(packet, d.proof, 0, clock=lambda: now)
            pathlib.Path(original['authorityPath']).write_bytes(c.encoded(original['authority']) + b' ')
            with self.assertRaisesRegex(c.Halt, 'hash/content'):
                c.check_packet(original, d.proof, 0, clock=lambda: now)
            pathlib.Path(original['authorityPath']).write_bytes(c.encoded(original['authority']))
            for instant in [c.epoch(original['createdAt']) - 1, c.epoch(original['expiresAt']), c.epoch(original['expiresAt']) + 1]:
                with self.assertRaises(c.Halt):
                    c.check_packet(original, d.proof, 0, clock=lambda: instant)
            c.select_ttl720_candidate()
            try:
                with self.assertRaisesRegex(c.Halt, 'execution route'):
                    c.check_packet(original, d.proof, 0, clock=lambda: now)
            finally:
                c.select_ttl720_v6_candidate()
            self.assertNotIn('private', d.events)
            self.assertNotIn('execute', d.events)

    def test_failed_engine_is_not_retried_and_expired_or_changed_verified_packet_never_enters_private(self):
        for mode in ['failed-engine', 'expire', 'mutate']:
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as root:
                d = CandidateDependencies(pathlib.Path(root))
                if mode == 'failed-engine':
                    d.exit_code = 7
                    self.assertEqual(c.run('human', d), 1)
                    self.assertEqual(d.events.count('execute'), 1)
                else:
                    setattr(d, mode, True)
                    with self.assertRaises(c.Halt):
                        c.run('human', d)
                    self.assertNotIn('execute', d.events)
                    self.assertNotIn('private', d.events)
                self.assertEqual(d.events.count('authority'), 1)

    def test_production_command_rejects_historical_entry_before_broker(self):
        production = c.Production(); production.node = '/FAKE/NODE'; production.execution_clock = lambda: 100
        with mock.patch.object(production, 'approve'), mock.patch.object(c, 'broker', return_value=9) as broker:
            with self.assertRaisesRegex(c.Halt, 'entrypoint drift'):
                production.execute([production.node, c.CLI, 'execute-segment'], 800, '/FAKE/log', 300, 400)
            broker.assert_not_called()
            self.assertEqual(production.execute([production.node, c.CLI, 'execute-deadline-segment'], 800, '/FAKE/log', 300, 400), 9)
            self.assertIs(broker.call_args.kwargs['clock'], production.execution_clock)
            self.assertEqual(broker.call_args.kwargs['minimum_private'], 300)
            self.assertEqual(broker.call_args.kwargs['minimum_execute'], 400)

    def test_controller_monotonic_time_expires_stalled_wall_and_rejects_rollback(self):
        wall = iter([100, 100, 99]); monotonic = iter([0, 1])
        clock = c.execution_clock(lambda: next(wall), lambda: next(monotonic))
        self.assertEqual(clock(), 101)
        with self.assertRaisesRegex(c.Halt, 'clock rollback'):
            clock()
        ticks = iter([0, 720]); clock = c.execution_clock(lambda: 100, lambda: next(ticks))
        self.assertEqual(clock(), 820)

class V6InstallationTests(installation_fixtures.InstallationTests):
    def setUp(self):
        super().setUp()
        self.installation['format'] = 'sc10-funding-222-approved-installation-v5'
        self.write()

    def test_target_policy_requires_owner_review_not_runtime_helper_approval(self):
        policy_path = self.directory / 'owned-v6-policy.json'
        policy_path.write_bytes(pathlib.Path(installation_fixtures.c.POLICY).read_bytes())
        policy_path.chmod(0o600)
        policy = installation_fixtures.c.public_json(str(policy_path))
        installation_fixtures.c.validate_timing_policy(policy)
        self.assertEqual(policy['format'], 'sc10-funding-222-timing-policy-v6')
        self.assertFalse(policy['executionAuthority']); self.assertFalse(policy['bootstrapAuthority'])
        self.assertEqual(policy['profileSha256'], installation_fixtures.c.PROFILE)

    def test_old_descriptor_cannot_install_v6_and_new_policy_is_required_tracked(self):
        self.assertEqual(self.approve(), self.installation)
        tracked = next(args for args, _ in self.calls if 'ls-files' in args)
        self.assertIn('handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-v6-timing-policy.json', tracked)
        self.assertIn('handoff/sc10-funding-222/dao-sc10-funding-222-ttl720-v6-public.mjs', tracked)
        self.calls.clear()
        self.installation['format'] = 'sc10-funding-222-approved-installation-v4'; self.write()
        with self.assertRaisesRegex(installation_fixtures.c.Halt, 'binding mismatch'):
            self.approve()
        self.assertEqual(self.calls, [])

if __name__ == '__main__':
    # Existing real anonymous-pipe/PTY fixtures exercise the shared broker's
    #20s input, consumer gate, draining, cleanup and no-second-child behavior.
    suite = unittest.defaultTestLoader.loadTestsFromModule(__import__(__name__))
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(fixtures.BrokerTests))
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(fixtures.PromptCleanupTests))
    result = unittest.TextTestRunner().run(suite)
    raise SystemExit(0 if result.wasSuccessful() else 1)
