"""Disposable fake-only tests. No RPC, wallet, real ledger, helper execution or grant."""
import copy
import datetime as dt
import importlib.util
import contextlib
import io
import json
import os
import pathlib
import pty
import select
import stat
import sys
import tempfile
import termios
import time
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location('human_controller',
    pathlib.Path(__file__).with_name('dao-sc10-funding-222-controller.py'))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)


def iso(seconds):
    return dt.datetime.fromtimestamp(seconds, dt.timezone.utc).isoformat()


class FakeDependencies:
    node = '/FAKE/never-executed-node'
    execution_command = 'execute-segment'

    def __init__(self, root):
        self.root = root
        self.policy_path = str(root / 'policy.json')
        self.events = []
        self.shown = []
        self.answers = [c.ACK, c.READY, 'HASH']
        self.exit_code = 0
        self.mutate = False
        self.expire = False
        self.packet = None
        self.installation = {'root': c.ROOT, 'helperSha': '4' * 40,
                             'sourceRoot': c.SOURCE_ROOT, 'publicRoot': '/PUBLIC'}
        public_setup = '/PUBLIC/funding-222-public-setup-20261206/'
        self.setup = {'cli': c.CLI, 'campaignId': c.CAMPAIGN, 'commonArgs': [
            '--profile', c.CANDIDATE, '--accounts', public_setup + 'accounts.json',
            '--approve-profile-sha256', c.PROFILE, '--approve-accounts-sha256', c.MAP,
            '--source-root', '/home/ptdung/dao-sc10-deploy-e17ef61', '--campaign-id', c.CAMPAIGN,
            '--segment-size', '2', '--approve-helper-head', self.installation['helperSha']],
            'inputpaths': {'profile': c.CANDIDATE, 'accounts': public_setup + 'accounts.json'},
            'bindings': {'caseId': c.CASE, 'campaignId': c.CAMPAIGN, 'helperSha': self.installation['helperSha'],
                         'deploymentSource': c.SOURCE, 'accountsSha256': c.MAP, 'profileSha256': c.PROFILE,
                         'segmentSize': 2, 'stage': 'FUNDING', 'chainId': '11155111'},
            'sixRows': [{'recipient': 'FAKE-' + str(i), 'nonce': str(i)} for i in range(6)]}
        self.proof = {'status': 'PREFIX_K2_REVIEWABLE', 'confirmedPrefix': 0, 'historySha256': 'a' * 64,
                      'prefixProofSha256': 'b' * 64, 'canSign': False, 'canSend': False, 'canResume': False}
        c.durable_new(self.policy_path, pathlib.Path(c.POLICY).read_bytes())

    def approve(self):
        # Explicit fake-only dependency injection; no production descriptor is read.
        pass

    def show(self, value):
        self.shown.append(value)

    def ask(self, text):
        self.events.append('ask')
        answer = self.answers.pop(0)
        return self.packet['authoritySha256'] if answer == 'HASH' else answer

    def new_run(self):
        self.events.append('newrun')
        self.directory = self.root / 'public-run'
        self.directory.mkdir(mode=0o700)
        return str(self.directory)

    def reconcile(self, setup, output):
        self.events.append('reconcile')
        proof = copy.deepcopy(self.proof)
        c.durable_new(output, c.encoded(proof))
        return proof

    def public(self, *args):
        self.events.append(args[0])
        if args[0] == 'check':
            return copy.deepcopy(self.setup)
        if args[0] == 'authority':
            assert self.events.count('authority') == 1
            assert args[1:] == ('--proof', str(self.directory / 'reconcile-before-grant.json'), '--run-directory', str(self.directory))
            created = iso(int(time.time()) - 1)
            expiry = iso(c.epoch(created) + 480)
            prefix = self.proof['confirmedPrefix']
            boundary = min(6, (prefix // 2 + 1) * 2)
            authority = {k: v for k, v in self.setup['bindings'].items() if k != 'chainId'}
            authority.update({'format': 'dao-budget-sc10-funding-segment-authority-v4',
                              'fromPrefix': prefix, 'toPrefix': boundary, 'createdAt': created,
                              'expiresAt': expiry, 'maxAgeSeconds': 480,
                              'deadlineAdmission': c.public_json(self.policy_path)['deadlineAdmission'],
                              'remainingPathBudget': copy.deepcopy(next(b for b in c.selected_budgets() if b['fromPrefix'] == prefix)),
                              'synthetic': 'KNOWN FAKE DATA NOT A REVIEWED GRANT'})
            raw = c.encoded(authority)
            path = self.directory / 'fake-authority.json'
            c.durable_new(str(path), raw)
            self.packet = {'authorityPath': str(path), 'authoritySha256': c.digest(raw),
                'authority': authority, 'createdAt': created, 'expiresAt': expiry, 'fromPrefix': prefix, 'toPrefix': boundary,
                'historySha256': self.proof['historySha256'], 'prefixProofSha256': self.proof['prefixProofSha256'],
                'rows': self.setup['sixRows'][prefix:boundary], 'sixRows': self.setup['sixRows'],
                'bindings': self.setup['bindings']}
            return copy.deepcopy(self.packet)
        if args[0] == 'verify':
            assert args[-2:] == ('--minimum-seconds', '400')
            assert args[1:5] == ('--authority', self.packet['authorityPath'], '--proof', str(self.directory / 'reconcile-before-grant.json'))
            assert (self.directory / 'owner-authorization.json').exists()
            value = copy.deepcopy(self.packet)
            if self.mutate:
                (self.directory / 'fake-authority.json').write_text('{}')
            if self.expire:
                value['expiresAt'] = iso(time.time() - 1)
                value['authority']['expiresAt'] = value['expiresAt']
            return value
        raise AssertionError(args)

    def prepare_selection(self):
        self.events.append('selection')
        assert self.packet is None
        assert 'newrun' in self.events

    def private_config(self):
        self.events.append('private')
        authorization = c.public_json(str(self.directory / 'owner-authorization.json'))
        assert authorization['typedExactHash'] == self.packet['authoritySha256']
        assert authorization['timingAndHoldAcknowledgment'] == c.ACK
        assert stat.S_IMODE((self.directory / 'owner-authorization.json').stat().st_mode) == 0o600
        return '/PRIVATE/KNOWN-FAKE/config.json'

    def execute(self, command, expires, log_path, minimum_private, minimum_execute):
        self.events.append('execute')
        assert command[:3] == [self.node, c.CLI, self.execution_command]
        assert command[3:19] == self.setup['commonArgs']
        assert command[19:] == ['--authority', self.packet['authorityPath'], '--approve-authority-sha256',
                               self.packet['authoritySha256'], '--signer-config', '/PRIVATE/KNOWN-FAKE/config.json']
        assert minimum_private == 300
        assert minimum_execute == 400
        assert self.events.count('authority') == self.events.count('execute') == 1
        assert self.events.count('reconcile') == 1
        assert not any('reset' in arg or 'suffix' in arg or 'ledger' in arg for arg in command)
        return self.exit_code


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='known-fake-human-')
        self.addCleanup(self.temp.cleanup)
        self.d = FakeDependencies(pathlib.Path(self.temp.name))

    def test_prepare_is_offline_public_only(self):
        self.assertEqual(c.run('prepare', self.d), 0)
        self.assertEqual(self.d.events, ['check'])
        self.assertFalse(hasattr(self.d, 'directory'))

    def test_timing_ack_is_not_transaction_authority(self):
        self.d.answers = ['decline']
        with self.assertRaises(c.Halt):
            c.run('human', self.d)
        self.assertNotIn('authority', self.d.events)
        self.assertNotIn('private', self.d.events)

    def test_no_go_policy_cannot_be_acked_into_authority(self):
        policy = c.public_json(self.d.policy_path)
        policy['status'] = 'NO_GO'
        policy['minimumSecondsBeforeExecute'] = None
        policy.pop('minimumSecondsBeforePrivateInput')
        policy['reason'] = 'KNOWN FAKE measured budget exceeds TTL'
        pathlib.Path(self.d.policy_path).write_bytes(c.encoded(policy))
        with self.assertRaises(c.Halt):
            c.run('human', self.d)
        self.assertEqual(self.d.events, ['check'])
        self.assertEqual(self.d.shown[-1]['status'], 'TIMING_NO_GO')
        self.assertEqual(self.d.shown[-1]['reason'], policy['reason'])

    def test_prepare_passes_public_setup_but_explicitly_reports_timing_no_go(self):
        policy = c.public_json(self.d.policy_path)
        policy['status'] = 'NO_GO'
        policy.pop('minimumSecondsBeforeExecute')
        policy.pop('minimumSecondsBeforePrivateInput')
        pathlib.Path(self.d.policy_path).write_bytes(c.encoded(policy))
        self.assertEqual(c.run('prepare', self.d), 0)
        self.assertEqual(self.d.events, ['check'])
        self.assertFalse(hasattr(self.d, 'directory'))
        self.assertEqual(self.d.shown[-1]['status'], 'TIMING_NO_GO')
        self.assertFalse(self.d.shown[-1]['executionAllowed'])

    def test_ttl480_target_with_pinned_ttl300_profile_is_no_go_before_any_ack(self):
        policy = c.public_json(self.d.policy_path)
        policy.update({'format': 'sc10-funding-222-timing-policy-v2', 'status': 'NO_GO',
                       'targetAuthorityTtlSeconds': 480, 'boundProfileTtlSeconds': 300,
                       'reason': 'KNOWN FAKE TTL480 target conflicts with pinned legacy profile'})
        pathlib.Path(self.d.policy_path).write_bytes(c.encoded(policy))
        self.assertEqual(c.run('prepare', self.d), 0)
        self.assertEqual(self.d.shown[-1]['status'], 'TIMING_NO_GO')
        self.assertEqual(self.d.shown[-1]['fullTimingAndHoldPolicy'], policy)
        with self.assertRaisesRegex(c.Halt, 'TIMING_NO_GO'):
            c.run('human', self.d)
        self.assertEqual(self.d.events, ['check', 'check'])
        self.assertFalse(hasattr(self.d, 'directory'))

    def test_conflicting_v2_policy_cannot_enable_execution_or_repin_profile_ttl(self):
        original = c.public_json(self.d.policy_path)
        for patch in ({'status': 'OWNER_REVIEW_REQUIRED'}, {'targetAuthorityTtlSeconds': 300},
                      {'boundProfileTtlSeconds': 480}, {'targetAuthorityTtlSeconds': '480'}):
            with self.subTest(patch=patch):
                policy = {**original, 'format': 'sc10-funding-222-timing-policy-v2', 'status': 'NO_GO',
                          'targetAuthorityTtlSeconds': 480, 'boundProfileTtlSeconds': 300, **patch}
                pathlib.Path(self.d.policy_path).write_bytes(c.encoded(policy))
                with self.assertRaises(c.Halt):
                    c.run('human', self.d)
        self.assertTrue(all(event == 'check' for event in self.d.events))
        self.assertFalse(hasattr(self.d, 'directory'))

    def test_real_ttl480_policy_reaches_review_without_automatic_authority(self):
        self.assertEqual(c.run('prepare', self.d), 0)
        self.assertEqual(self.d.shown[-1]['status'], 'TIMING_REVIEW_REQUIRED_NOT_AUTHORITY')
        self.assertEqual(self.d.events, ['check'])
        self.assertFalse(hasattr(self.d, 'directory'))

    def test_policy_reserves_are_validated_before_any_owner_prompt(self):
        original = c.public_json(self.d.policy_path)
        for patch in ({'minimumSecondsBeforeExecute': 480},
                      {'minimumSecondsBeforePrivateInput': 20},
                      {'boundProfileTtlSeconds': 300},
                      {'profileSha256': '0' * 64},
                      {'deadlineAdmission': {**original['deadlineAdmission'], 'beforeDispatchMs': 29999}}):
            with self.subTest(patch=patch):
                pathlib.Path(self.d.policy_path).write_bytes(c.encoded({**original, **patch}))
                with self.assertRaises(c.Halt):
                    c.run('human', self.d)
        self.assertTrue(all(event == 'check' for event in self.d.events))
        self.assertFalse(hasattr(self.d, 'directory'))

    def test_versioned_policy_rejects_every_substituted_reserve_before_ack(self):
        original = c.public_json(self.d.policy_path)
        for field in ('minimumSecondsBeforeExecute', 'minimumSecondsBeforePrivateInput'):
            for delta in (-1, 1):
                with self.subTest(field=field, delta=delta):
                    pathlib.Path(self.d.policy_path).write_bytes(c.encoded({
                        **original, field: original[field] + delta}))
                    with self.assertRaises(c.Halt):
                        c.run('human', self.d)
        for field in ('beforeClaimMs', 'beforePrivateMs', 'beforeSignMs', 'beforeDispatchMs'):
            for delta in (-1, 1):
                with self.subTest(field=field, delta=delta):
                    policy = copy.deepcopy(original)
                    policy['deadlineAdmission'][field] += delta
                    pathlib.Path(self.d.policy_path).write_bytes(c.encoded(policy))
                    with self.assertRaises(c.Halt):
                        c.run('human', self.d)
        self.assertTrue(all(event == 'check' for event in self.d.events))
        self.assertFalse(hasattr(self.d, 'directory'))

    def test_entry_floor_is_strict_and_rechecked_after_authority_file_read(self):
        self.d.new_run()
        packet = self.d.public('authority', '--proof', str(self.d.directory / 'reconcile-before-grant.json'),
                               '--run-directory', str(self.d.directory))
        expires = c.epoch(packet['expiresAt'])
        for remaining in (400, 399.999, 0):
            with self.subTest(remaining=remaining):
                with self.assertRaises(c.Halt):
                    c.check_packet(packet, self.d.proof, 400, clock=lambda: expires - remaining)
        c.check_packet(packet, self.d.proof, 400, clock=lambda: expires - 400.001)
        current = [expires - 400.001]
        original = c.public_bytes
        def delayed(path):
            raw = original(path)
            current[0] = expires - 400
            return raw
        with mock.patch.object(c, 'public_bytes', side_effect=delayed):
            with self.assertRaises(c.Halt):
                c.check_packet(packet, self.d.proof, 400, clock=lambda: current[0])
        self.assertNotIn('private', self.d.events)
        self.assertNotIn('execute', self.d.events)

    def test_exact_confirmation_and_authorization_persistence_consume_original_window(self):
        check = c.check_packet
        for boundary in ('confirmation', 'authorization'):
            with self.subTest(boundary=boundary):
                with tempfile.TemporaryDirectory(prefix='fake-expiry-boundary-') as directory:
                    d = FakeDependencies(pathlib.Path(directory))
                    current = [None]
                    def checked(packet, *args, **kwargs):
                        if current[0] is None:
                            current[0] = c.epoch(packet['createdAt']) + 1
                        return check(packet, *args, clock=lambda: current[0], **kwargs)
                    ask = d.ask
                    def delayed_confirmation(text):
                        result = ask(text)
                        if d.packet is not None:
                            current[0] = c.epoch(d.packet['expiresAt']) - 400
                        return result
                    persist = c.durable_new
                    def persisted(path, data):
                        persist(path, data)
                        if path.endswith('owner-authorization.json') and boundary == 'authorization':
                            current[0] = c.epoch(d.packet['expiresAt'])
                    if boundary == 'confirmation':
                        d.ask = delayed_confirmation
                    with mock.patch.object(c, 'check_packet', side_effect=checked), \
                         mock.patch.object(c, 'durable_new', side_effect=persisted):
                        with self.assertRaises(c.Halt):
                            c.run('human', d)
                    self.assertNotIn('execute', d.events)
                    self.assertEqual(d.events.count('authority'), 1)
                    if boundary == 'authorization':
                        self.assertNotIn('private', d.events)


    def test_authority_cannot_drop_or_change_the_displayed_deadline_policy(self):
        self.d.answers = [c.ACK, c.READY, 'HASH']
        original = self.d.public
        def substituted(*args):
            value = original(*args)
            if args[0] == 'authority':
                value['authority'].pop('deadlineAdmission')
                raw = c.encoded(value['authority'])
                pathlib.Path(value['authorityPath']).write_bytes(raw)
                value['authoritySha256'] = c.digest(raw)
            return value
        self.d.public = substituted
        with self.assertRaisesRegex(c.Halt, 'deadline policy'):
            c.run('human', self.d)
        self.assertNotIn('private', self.d.events)
        self.assertNotIn('execute', self.d.events)

    def test_missing_or_changed_budget_stops_before_private_and_engine(self):
        for prefix in (0, 2, 4):
            for defect in ('missing', 'prefix', 'latency', 'extra'):
                with self.subTest(prefix=prefix, defect=defect), tempfile.TemporaryDirectory(prefix='fake-budget-binding-') as directory:
                    d = FakeDependencies(pathlib.Path(directory))
                    d.proof['confirmedPrefix'] = prefix
                    original = d.public
                    def substituted(*args):
                        value = original(*args)
                        if args[0] == 'authority':
                            authority = value['authority']
                            if defect == 'missing':
                                authority.pop('remainingPathBudget')
                            elif defect == 'prefix':
                                authority['remainingPathBudget']['fromPrefix'] += 1
                            elif defect == 'latency':
                                authority['remainingPathBudget']['rpcWaveMicroseconds'] -= 1
                            else:
                                authority['remainingPathBudget']['cacheProof'] = True
                            raw = c.encoded(authority)
                            pathlib.Path(value['authorityPath']).write_bytes(raw)
                            value['authoritySha256'] = c.digest(raw)
                        return value
                    d.public = substituted
                    with self.assertRaisesRegex(c.Halt, 'remaining-path budget'):
                        c.run('human', d)
                    self.assertNotIn('private', d.events)
                    self.assertNotIn('execute', d.events)

    def test_remaining_path_policy_cannot_change_before_ack(self):
        policy = c.public_json(self.d.policy_path)
        policy['remainingPathBudgets'][0]['persistenceMsPerTransaction'] -= 1
        pathlib.Path(self.d.policy_path).write_bytes(c.encoded(policy))
        with self.assertRaisesRegex(c.Halt, 'remaining-path assumptions'):
            c.run('human', self.d)
        self.assertEqual(self.d.events, ['check'])


    def test_future_local_config_is_funding_only_and_never_opens_store(self):
        private_root = str(pathlib.Path(self.temp.name) / 'fake-private-configs')
        keystore = str(pathlib.Path(self.temp.name) / 'NEW-KNOWN-FAKE-keystore.json')
        opened = []
        original_open = os.open
        def guarded_open(path, *args, **kwargs):
            self.assertNotEqual(str(path), keystore, 'Controller must not open keystore')
            opened.append(str(path))
            return original_open(path, *args, **kwargs)
        production = c.Production()
        with mock.patch.object(c, 'PRIVATE', private_root), \
             mock.patch.object(production, 'approve'), \
             mock.patch.object(production, 'ask', return_value=keystore), \
             mock.patch.object(c.os, 'open', side_effect=guarded_open):
            production.prepare_selection()
            self.assertFalse(os.path.exists(private_root))
            config_path = production.private_config()
        config = c.public_json(config_path)
        self.assertEqual(set(config), {'format', 'caseId', 'owner', 'deploymentSource', 'accountsSha256', 'signers'})
        self.assertEqual(config['signers'], {'deployer': {'path': keystore}})
        self.assertEqual(config['accountsSha256'], c.MAP)
        self.assertEqual(stat.S_IMODE(os.stat(config_path).st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(os.stat(os.path.dirname(config_path)).st_mode), 0o700)
        self.assertNotIn(keystore, opened)

    def test_authority_decline_never_enters_private(self):
        self.d.answers = [c.ACK, c.READY, 'not the hash']
        with self.assertRaises(c.Halt):
            c.run('human', self.d)
        self.assertEqual(self.d.events.count('authority'), 1)
        self.assertNotIn('private', self.d.events)
        self.assertFalse((self.d.directory / 'owner-authorization.json').exists())

    def test_success_exact_one_execute_and_durable_authorization(self):
        self.assertEqual(c.run('human', self.d), 0)
        self.assertEqual(self.d.events.count('execute'), 1)
        self.assertLess(self.d.events.index('verify'), self.d.events.index('private'))
        self.assertLess(self.d.events.index('selection'), self.d.events.index('reconcile'))
        self.assertLess(self.d.events.index('selection'), self.d.events.index('authority'))
        self.assertNotIn('KNOWN-FAKE/config', json.dumps(self.d.shown))

    def test_clean_odd_prefixes_only_authorize_remaining_original_boundary(self):
        for prefix in (1, 3, 5):
            with self.subTest(prefix=prefix), tempfile.TemporaryDirectory(prefix='known-fake-odd-prefix-') as directory:
                dependency = FakeDependencies(pathlib.Path(directory))
                dependency.proof['confirmedPrefix'] = prefix
                self.assertEqual(c.run('human', dependency), 0)
                self.assertEqual(dependency.packet['fromPrefix'], prefix)
                self.assertEqual(dependency.packet['toPrefix'], prefix + 1)
                self.assertEqual(dependency.packet['rows'], [dependency.setup['sixRows'][prefix]])
                self.assertEqual(dependency.events.count('execute'), 1)

    def test_regranting_completed_row_is_rejected(self):
        self.d.proof['confirmedPrefix'] = 1
        self.d.new_run()
        packet = self.d.public('authority', '--proof', str(self.d.directory / 'reconcile-before-grant.json'),
                               '--run-directory', str(self.d.directory))
        packet['rows'] = self.d.setup['sixRows'][:2]
        with self.assertRaises(c.Halt):
            c.check_packet(packet, self.d.proof, 240)

    def test_packet_rejects_version_max_age_future_and_expiry_range_even_with_matching_raw_hash(self):
        self.d.new_run()
        packet = self.d.public('authority', '--proof', str(self.d.directory / 'reconcile-before-grant.json'),
                               '--run-directory', str(self.d.directory))
        created = c.epoch(packet['createdAt'])
        for patch in ({'format': 'dao-budget-sc10-funding-segment-authority-v5'},
                      {'format': 'dao-budget-sc10-funding-segment-authority-v2'},
                      {'maxAgeSeconds': 300}, {'maxAgeSeconds': '480'},
                      {'createdAt': iso(created + 2), 'expiresAt': iso(created + 482)},
                      {'expiresAt': iso(created)}, {'expiresAt': iso(created - 1)},
                      {'expiresAt': iso(created + 481)}, {'expiresAt': iso(created + 479)},
                      {'createdAt': 'invalid'}, {'expiresAt': 'invalid'},
                      {'createdAt': None}, {'expiresAt': 480}):
            with self.subTest(patch=patch):
                candidate = copy.deepcopy(packet)
                candidate['authority'].update(patch)
                for field in ('createdAt', 'expiresAt'):
                    candidate[field] = candidate['authority'][field]
                raw = c.encoded(candidate['authority'])
                pathlib.Path(candidate['authorityPath']).write_bytes(raw)
                candidate['authoritySha256'] = c.digest(raw)
                with self.assertRaises(c.Halt):
                    c.check_packet(candidate, self.d.proof, 0, clock=lambda: created + 1,
                                   setup=self.d.setup)

    def test_packet_rejects_envelope_timestamp_drift_independently_of_authority_hash(self):
        self.d.new_run()
        packet = self.d.public('authority', '--proof', str(self.d.directory / 'reconcile-before-grant.json'),
                               '--run-directory', str(self.d.directory))
        for field in ('createdAt', 'expiresAt'):
            with self.subTest(field=field):
                candidate = copy.deepcopy(packet)
                candidate[field] = iso(c.epoch(candidate[field]) + 1)
                with self.assertRaisesRegex(c.Halt, 'Packet/grant mismatch'):
                    c.check_packet(candidate, self.d.proof, 0)

    def test_legacy_packet_read_keeps_original_expiry_and_bytes_without_extension(self):
        self.d.new_run()
        packet = self.d.public('authority', '--proof', str(self.d.directory / 'reconcile-before-grant.json'),
                               '--run-directory', str(self.d.directory))
        created = c.epoch(packet['createdAt'])
        for version in (1, 2):
            with self.subTest(version=version):
                candidate = copy.deepcopy(packet)
                candidate['authority'].update({'format': f'dao-budget-sc10-funding-segment-authority-v{version}',
                                               'maxAgeSeconds': 300, 'expiresAt': iso(created + 300)})
                candidate['authority'].pop('remainingPathBudget')
                if version == 1:
                    candidate['authority'].pop('deadlineAdmission')
                if version == 2:
                    candidate['authority']['deadlineAdmission'] = {
                        'format': 'dao-budget-sc10-deadline-admission-v1', 'beforeClaimMs': 240000,
                        'beforePrivateMs': 210000, 'beforeSignMs': 60000, 'beforeDispatchMs': 30000}
                candidate['expiresAt'] = candidate['authority']['expiresAt']
                raw = json.dumps(candidate['authority'], indent=4).encode() + b'\r\n'
                pathlib.Path(candidate['authorityPath']).write_bytes(raw)
                candidate['authoritySha256'] = c.digest(raw)
                c.check_packet(candidate, self.d.proof, 0, clock=lambda: created + 299, setup=self.d.setup)
                self.assertEqual(pathlib.Path(candidate['authorityPath']).read_bytes(), raw)
                self.assertEqual(candidate['expiresAt'], iso(created + 300))
                for offset in (300, 400):
                    with self.assertRaises(c.Halt):
                        c.check_packet(candidate, self.d.proof, 0, clock=lambda: created + offset)

    def test_failed_engine_has_no_retry_refresh_or_auto_suffix(self):
        self.d.exit_code = 1
        self.assertEqual(c.run('human', self.d), 1)
        self.assertEqual(self.d.events.count('authority'), 1)
        self.assertEqual(self.d.events.count('execute'), 1)
        self.assertTrue((self.d.directory / 'owner-authorization.json').exists())

    def test_actual_pregrant_hold_blocks_before_grant_or_private(self):
        self.d.proof['status'] = 'SIGNING_UNKNOWN_HOLD'
        with self.assertRaises(c.Halt):
            c.run('human', self.d)
        self.assertNotIn('private', self.d.events)
        self.assertNotIn('execute', self.d.events)
        self.assertNotIn('authority', self.d.events)

    def test_changed_hash_blocks_before_private(self):
        self.d.mutate = True
        with self.assertRaises(c.Halt):
            c.run('human', self.d)
        self.assertNotIn('private', self.d.events)

    def test_expiry_blocks_before_private(self):
        self.d.expire = True
        with self.assertRaises(c.Halt):
            c.run('human', self.d)
        self.assertNotIn('private', self.d.events)

    def test_authorization_durability_failure_blocks_private(self):
        original = c.durable_new
        def failure(path, data):
            if path.endswith('owner-authorization.json'):
                raise OSError('KNOWN FAKE fsync failure')
            return original(path, data)
        with mock.patch.object(c, 'durable_new', side_effect=failure):
            with self.assertRaises(OSError):
                c.run('human', self.d)
        self.assertNotIn('private', self.d.events)
        self.assertNotIn('execute', self.d.events)

    def test_argument_fence_cannot_override_fixed_ledger(self):
        self.d.setup['commonArgs'] += ['--ledger', '/FAKE/reset']
        with self.assertRaises(c.Halt):
            c.run('prepare', self.d)
        self.assertNotIn('authority', self.d.events)

    def test_durable_new_never_resets_existing_authorization(self):
        path = str(pathlib.Path(self.temp.name) / 'authorization.json')
        c.durable_new(path, b'KNOWN FAKE first')
        with self.assertRaises(FileExistsError):
            c.durable_new(path, b'replacement')
        self.assertEqual(pathlib.Path(path).read_bytes(), b'KNOWN FAKE first')


class PublicBoundarySafetyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='known-fake-public-boundaries-')
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)

    def test_symlink_ancestor_is_rejected_before_any_mkdir(self):
        target = self.root / 'target'
        target.mkdir(mode=0o700)
        link = self.root / 'symlink'
        link.symlink_to(target, target_is_directory=True)
        with mock.patch.object(c.os, 'mkdir', wraps=os.mkdir) as mkdir:
            with self.assertRaises((c.Halt, OSError)):
                c.secure_directory(str(link / 'must-not-create' / 'leaf'))
            mkdir.assert_not_called()
        self.assertEqual(list(target.iterdir()), [])

    def test_writable_ancestor_is_rejected_before_any_mkdir(self):
        unsafe = self.root / 'unsafe'
        unsafe.mkdir(mode=0o700)
        unsafe.chmod(0o777)
        try:
            with mock.patch.object(c.os, 'mkdir', wraps=os.mkdir) as mkdir:
                with self.assertRaises(c.Halt):
                    c.secure_directory(str(unsafe / 'must-not-create' / 'leaf'))
                mkdir.assert_not_called()
            self.assertEqual(list(unsafe.iterdir()), [])
        finally:
            unsafe.chmod(0o700)

    def test_existing_nonprivate_final_directory_is_not_chmodded_or_reset(self):
        existing = self.root / 'existing'
        existing.mkdir(mode=0o755)
        existing.chmod(0o755)  # Explicit unsafe fixture, independent of the caller's secure umask.
        with self.assertRaises(c.Halt):
            c.secure_directory(str(existing))
        self.assertEqual(stat.S_IMODE(existing.stat().st_mode), 0o755)
        self.assertEqual(list(existing.iterdir()), [])

    def test_new_directories_use_no_follow_dirfds_and_fsync(self):
        target = self.root / 'new-parent' / 'new-leaf'
        original_open = os.open
        with mock.patch.object(c.os, 'open', wraps=original_open) as opened, \
             mock.patch.object(c.os, 'fsync', wraps=os.fsync) as synced:
            c.secure_directory(str(target))
        self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o700)
        self.assertEqual(stat.S_IMODE(target.parent.stat().st_mode), 0o700)
        self.assertTrue(any('dir_fd' in call.kwargs for call in opened.call_args_list))
        self.assertTrue(all(call.args[1] & os.O_NOFOLLOW for call in opened.call_args_list))
        self.assertGreaterEqual(synced.call_count, 4)

    def test_duplicate_nested_public_json_keys_are_rejected(self):
        path = self.root / 'duplicate.json'
        path.write_bytes(b'{"policy":{"status":"NO_GO","status":"OWNER_REVIEW_REQUIRED"}}')
        with self.assertRaisesRegex(c.Halt, 'Duplicate JSON key'):
            c.public_json(str(path))

    def test_duplicate_child_stdout_keys_are_rejected(self):
        with self.assertRaisesRegex(c.Halt, 'Duplicate JSON key'):
            c.Production().command([sys.executable, '-I', '-c', """print('{"status":"A","status":"B"}')"""])

    def test_duplicate_authority_keys_are_rejected_even_with_matching_sha(self):
        dependency = FakeDependencies(self.root)
        dependency.new_run()
        packet = dependency.public('authority', '--proof', str(dependency.directory / 'reconcile-before-grant.json'),
                                   '--run-directory', str(dependency.directory))
        raw = c.encoded(packet['authority']).rstrip()
        raw = raw[:-1] + b', "fromPrefix": 0}\n'
        pathlib.Path(packet['authorityPath']).write_bytes(raw)
        packet['authoritySha256'] = c.digest(raw)
        with self.assertRaisesRegex(c.Halt, 'Duplicate JSON key'):
            c.check_packet(packet, dependency.proof, 240)

    def test_fifo_is_rejected_without_blocking(self):
        fifo = self.root / 'fifo'
        os.mkfifo(fifo, 0o600)
        started = time.monotonic()
        with self.assertRaises(c.Halt):
            c.public_json(str(fifo))
        self.assertLess(time.monotonic() - started, 1)

    def test_hardlinks_empty_and_oversized_public_files_are_rejected(self):
        path = self.root / 'file.json'
        path.write_bytes(b'{}')
        alias = self.root / 'alias.json'
        os.link(path, alias)
        with self.assertRaises(c.Halt):
            c.public_json(str(path))
        alias.unlink()
        path.write_bytes(b'')
        with self.assertRaises(c.Halt):
            c.public_json(str(path))
        with path.open('wb') as stream:
            stream.truncate(4 * 1024 * 1024 + 1)
        with self.assertRaises(c.Halt):
            c.public_json(str(path))

    def test_failed_readonly_reconcile_durably_keeps_both_child_streams(self):
        script = self.root / 'known-fake-readonly.py'
        script.write_text("import sys\n"
                          """print('{"status":"KNOWN_FAKE_HOLD"}')\n"""
                          'print("KNOWN_FAKE_READONLY_DIAGNOSTIC",file=sys.stderr)\n'
                          "sys.exit(7)\n")
        production = c.Production()
        production.node = sys.executable
        output = str(self.root / 'proof.json')
        with mock.patch.object(production, 'approve'), self.assertRaises(c.Halt):
            production.reconcile({'cli': str(script), 'commonArgs': []}, output)
        self.assertEqual(pathlib.Path(output + '.stdout.log').read_bytes(), b'{"status":"KNOWN_FAKE_HOLD"}\n')
        self.assertEqual(pathlib.Path(output + '.stderr.log').read_bytes(), b'KNOWN_FAKE_READONLY_DIAGNOSTIC\n')
        self.assertEqual(stat.S_IMODE(os.stat(output + '.stdout.log').st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(os.stat(output + '.stderr.log').st_mode), 0o600)
        self.assertFalse(pathlib.Path(output).exists())


FAKE_CHILD = r'''
import json,os,pathlib,sys,time
root=pathlib.Path(sys.argv[1]); mode=sys.argv[2]
def durable(name, value):
    f=os.open(str(root/name),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    os.write(f,value);os.fsync(f);os.close(f)
    d=os.open(str(root),os.O_RDONLY|os.O_DIRECTORY);os.fsync(d);os.close(d)
durable('claim', b'KNOWN FAKE claim')
durable('attempt', b'LOADING_SIGNER')
if mode=='fail': sys.exit(17)
if mode=='expired': time.sleep(.25); sys.exit(18)
time.sleep(.06)
durable('journal', b'KNOWN FAKE journal durable')
durable('gate', b'KNOWN FAKE post-fsync/public/deadline gate success')
if mode=='wrong-pipe':
    r,w=os.pipe(); duplicate=os.dup(r);time.sleep(.15);sys.exit(19)
duplicate=os.open('/proc/self/fd/3', os.O_RDONLY|os.O_NONBLOCK)
if mode=='exit-after-dup':
    time.sleep(.04);sys.exit(20)
chunks=[];end=time.monotonic()+3
while time.monotonic()<end:
    try: value=os.read(duplicate,4096)
    except BlockingIOError: time.sleep(.005);continue
    if not value: break
    chunks.append(value)
assert b''.join(chunks)==b'KNOWN-FAKE-password'
durable('received', b'KNOWN FAKE received only after gate')
'''


class BrokerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='known-fake-broker-')
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.child = None
        self.calls = 0

    def spawn(self, *args):
        self.child = c.start_engine(*args)
        return self.child

    def prompt(self, alive, timeout):
        self.calls += 1
        self.assertLessEqual(timeout, 20)
        self.assertTrue((self.root / 'claim').exists())
        self.assertTrue((self.root / 'journal').exists())
        self.assertTrue((self.root / 'gate').exists())
        self.assertTrue(alive())
        self.assertEqual(os.readlink(f'/proc/{self.child.pid}/exe'), os.path.realpath(sys.executable))
        return bytearray(b'KNOWN-FAKE-password')

    def engine(self, mode, **kwargs):
        # This Python fake shares the parent's executable before exec; production
        # changes Python→Node. Do not mistake transient inherited pipe duplicates
        # for its post-exec consumer. The real /proc predicate is still required.
        observe = c.consumer_open
        def after_fake_gate(*args):
            return (self.root / 'gate').exists() and observe(*args)
        with mock.patch.object(c, 'consumer_open', side_effect=after_fake_gate):
            return c.broker([sys.executable, '-I', '-c', FAKE_CHILD, str(self.root), mode],
                           kwargs.pop('expiry', time.time() + 5), str(self.root / 'engine.log'),
                           executable=kwargs.pop('executable', os.path.realpath(sys.executable)),
                           spawn=self.spawn, prompt=kwargs.pop('prompt', self.prompt), **kwargs)

    def test_actual_anonymous_pipe_prompts_only_after_fake_durable_gate(self):
        report = []
        self.assertEqual(self.engine('normal', report=report.append), 0)
        self.assertEqual(self.calls, 1)
        self.assertTrue((self.root / 'received').exists())
        self.assertGreater(report[0]['remainingSeconds'], 0)
        self.assertNotIn('KNOWN-FAKE-password', (self.root / 'engine.log').read_text())

    def test_loading_phase_file_alone_never_prompts(self):
        self.assertEqual(self.engine('fail'), 17)
        self.assertTrue((self.root / 'attempt').exists())
        self.assertEqual(self.calls, 0)

    def test_expiry_before_consumer_never_prompts_and_reaps_child(self):
        with self.assertRaises(c.Halt):
            self.engine('expired', expiry=time.time() + .12)
        self.assertEqual(self.calls, 0)
        self.assertIsNotNone(self.child.poll())

    def test_private_time_floor_at_consumer_blocks_prompt(self):
        with self.assertRaises(c.Halt):
            self.engine('normal', minimum_private=10)
        self.assertEqual(self.calls, 0)
        self.assertIsNotNone(self.child.poll())

    def test_engine_entry_rechecks_after_setup_before_spawn(self):
        expires = 2000.0
        for remaining in (400, 399.999, 0):
            with self.subTest(remaining=remaining):
                log = str(self.root / f'entry-{remaining}.log')
                with mock.patch.object(c, 'start_engine') as spawn:
                    with self.assertRaises(c.Halt):
                        c.broker(['/FAKE'], expires, log, executable='/FAKE',
                                 clock=lambda: expires - remaining, minimum_execute=400, spawn=spawn)
                    spawn.assert_not_called()
        self.assertEqual(self.calls, 0)

    def test_password_floor_equality_and_awaited_prompt_recheck(self):
        expires = 2000.0
        current = [expires - 300]
        self.assertEqual(self.engine('normal', expiry=expires, minimum_private=300,
                                     clock=lambda: current[0]), 0)
        self.assertEqual(self.calls, 1)
        for remaining in (299.999, 0):
            with self.subTest(remaining=remaining):
                with tempfile.TemporaryDirectory(prefix='fake-prompt-expiry-') as directory:
                    self.root = pathlib.Path(directory)
                    current[0] = expires - 300
                    def delayed(alive, timeout):
                        value = self.prompt(alive, timeout)
                        current[0] = expires - remaining
                        return value
                    with self.assertRaises(c.Halt):
                        self.engine('normal', expiry=expires, minimum_private=300,
                                    clock=lambda: current[0], prompt=delayed)
                    self.assertFalse((self.root / 'received').exists())
                    self.assertIsNotNone(self.child.poll())

    def test_consumer_observation_cannot_consume_the_password_floor_before_delivery(self):
        expires = 2000.0
        current = [expires - 300]
        returned = [False]
        secret = bytearray(b'KNOWN-FAKE-password')
        observe = c.consumer_open
        def delayed_observation(*args):
            # The fake child has the parent's Python executable even before exec.
            # Ignore its transient inherited duplicate until its real gate exists.
            opened = (self.root / 'gate').exists() and observe(*args)
            if opened and returned[0]:
                current[0] = expires - 299.999
            return opened
        def prompt(alive, timeout):
            returned[0] = True
            return secret
        with mock.patch.object(c, 'consumer_open', side_effect=delayed_observation):
            with self.assertRaises(c.Halt):
                self.engine('normal', expiry=expires, minimum_private=300,
                            clock=lambda: current[0], prompt=prompt)
        self.assertTrue(returned[0], 'The regression must reach the post-prompt observation')
        self.assertFalse((self.root / 'received').exists())
        self.assertTrue(secret and all(value == 0 for value in secret))
        self.assertIsNotNone(self.child.poll())

    def test_pipe_setup_failure_still_closes_owned_log_fd(self):
        opened = []
        original = os.open
        def capture(*args, **kwargs):
            fd = original(*args, **kwargs)
            opened.append(fd)
            return fd
        with mock.patch.object(c.os, 'open', side_effect=capture), \
             mock.patch.object(c.os, 'pipe2', side_effect=OSError('KNOWN FAKE pipe setup failure')):
            with self.assertRaises(OSError):
                self.engine('normal')
        self.assertEqual(len(opened), 1)
        with self.assertRaises(OSError):
            os.fstat(opened[0])
        self.assertEqual(self.calls, 0)


    def test_wrong_executable_never_prompts(self):
        # Fake child eventually exits without reading, so no timeout-scale wait.
        self.assertEqual(self.engine('exit-after-dup', executable='/NOT/the/pinned/exe'), 20)
        self.assertEqual(self.calls, 0)

    def test_other_pipe_dup_is_not_the_fd3_consumer(self):
        self.assertEqual(self.engine('wrong-pipe'), 19)
        self.assertEqual(self.calls, 0)

    def test_child_exit_during_prompt_never_delivers_and_cleans_up(self):
        def prompt(alive, timeout):
            self.calls += 1
            time.sleep(.10)
            self.assertFalse(alive())
            return bytearray(b'KNOWN-FAKE-password')
        with self.assertRaises(c.Halt):
            self.engine('exit-after-dup', prompt=prompt)
        self.assertEqual(self.calls, 1)
        self.assertFalse((self.root / 'received').exists())
        self.assertIsNotNone(self.child.poll())

    def test_prompt_timeout_after_real_consumer_cleans_up_engine(self):
        master, slave = pty.openpty()
        def prompt(alive, timeout):
            self.assertLessEqual(timeout, 20)
            return c.hidden_prompt(alive, timeout=.12, tty_fd=slave)
        try:
            with self.assertRaises(c.Halt):
                self.engine('normal', prompt=prompt)
            self.assertIsNotNone(self.child.poll())
            self.assertFalse((self.root / 'received').exists())
        finally:
            os.close(master)
            os.close(slave)

    def test_real_prompt_delivers_once_or_cleanup_failure_delivers_nothing(self):
        # One real broker child per subcase; no signer/engine or live authority.
        real_set = termios.tcsetattr
        for fail_cleanup in (False, True):
            with self.subTest(fail_cleanup=fail_cleanup):
                with tempfile.TemporaryDirectory(prefix='known-fake-delivery-') as root:
                    self.root = pathlib.Path(root)
                    master, slave = pty.openpty()
                    original = termios.tcgetattr(slave)
                    def restore(fd, when, attrs):
                        if fail_cleanup and when == termios.TCSAFLUSH:
                            raise OSError('injected restoration failure')
                        return real_set(fd, when, attrs)
                    def prompt(alive, timeout):
                        self.calls += 1
                        typed = False
                        def feed():
                            nonlocal typed
                            if not typed:
                                typed = True
                                os.write(master, b'KNOWN-FAKE-password\n')
                            return alive()
                        return c.hidden_prompt(feed, timeout=.12, tty_fd=slave)
                    try:
                        with mock.patch.object(c.termios, 'tcsetattr', side_effect=restore):
                            if fail_cleanup:
                                with self.assertRaises(OSError):
                                    self.engine('normal', prompt=prompt)
                            else:
                                self.assertEqual(self.engine('normal', prompt=prompt), 0)
                        self.assertEqual(self.calls, 1)
                        self.assertEqual((self.root / 'received').exists(), not fail_cleanup)
                        self.assertIsNotNone(self.child.poll())
                        self.assertNotIn('KNOWN-FAKE-password', (self.root / 'engine.log').read_text())
                        if not fail_cleanup:
                            self.assertEqual(termios.tcgetattr(slave), original)
                        os.fstat(slave)
                    finally:
                        self.calls = 0
                        real_set(slave, termios.TCSAFLUSH, original)
                        os.close(master)
                        os.close(slave)

    def test_floor_recheck_after_prompt_does_not_write_password(self):
        offset = [0]
        def prompt(alive, timeout):
            self.calls += 1
            self.assertTrue(alive())
            offset[0] = 10
            return bytearray(b'KNOWN-FAKE-password')
        with self.assertRaises(c.Halt):
            self.engine('normal', prompt=prompt, minimum_private=1,
                        clock=lambda: time.time() + offset[0])
        self.assertEqual(self.calls, 1)
        self.assertFalse((self.root / 'received').exists())

    def test_pid_starttime_binding_rejects_mismatch(self):
        self.assertFalse(c.consumer_open(os.getpid(), 'not-the-starttime', os.path.realpath(sys.executable), 'pipe:[123]'))

    def test_prompt_timeout_is_bounded_and_restores_hidden_terminal(self):
        master, slave = pty.openpty()
        original = termios.tcgetattr(slave)
        start = time.monotonic()
        try:
            with self.assertRaises(c.Halt):
                c.hidden_prompt(lambda: True, timeout=.12, tty_fd=slave)
            self.assertLess(time.monotonic() - start, 1)
            self.assertEqual(termios.tcgetattr(slave), original)
            self.assertIn(b'hidden; <=20s', os.read(master, 4096))
        finally:
            os.close(master)
            os.close(slave)
        with self.assertRaises(c.Halt):
            c.hidden_prompt(lambda: True, timeout=21)

    def test_prompt_cancels_on_engine_exit_without_input(self):
        master, slave = pty.openpty()
        try:
            with self.assertRaises(c.Halt):
                c.hidden_prompt(lambda: False, timeout=.12, tty_fd=slave)
        finally:
            os.close(master)
            os.close(slave)

    def test_validator_never_inherits_even_an_inheritable_fd3(self):
        # Separate fake Python probe checks inherited FD3 before opening files.
        read_fd, write_fd = os.pipe()
        backup = None
        try:
            try:
                backup = os.dup(3)
            except OSError:
                pass
            os.dup2(read_fd, 3, inheritable=True)
            probe = 'import os,json\ntry: os.fstat(3); present=True\nexcept OSError: present=False\nprint(json.dumps({"fd3":present}))'
            result = c.Production().command([sys.executable, '-I', '-c', probe])
            self.assertFalse(result['fd3'])
        finally:
            if backup is not None:
                os.dup2(backup, 3)
                os.close(backup)
            elif read_fd != 3:
                os.close(3)
            os.close(read_fd)
            os.close(write_fd)


class PromptCleanupTests(unittest.TestCase):
    """Known-fake disposable PTYs; injected exceptions, not physical Ctrl-C."""

    def setUp(self):
        self.master, self.slave = pty.openpty()
        self.addCleanup(os.close, self.master)
        self.addCleanup(os.close, self.slave)
        self.original = termios.tcgetattr(self.slave)
        self.fake = b'KNOWN_FAKE_FRAGMENT'
        self.output = io.StringIO()
        self.errors = io.StringIO()

    def assert_private(self, error=None):
        captured = self.output.getvalue() + self.errors.getvalue()
        if error is not None:
            captured += str(error)
        while select.select([self.master], [], [], 0)[0]:
            captured += os.read(self.master, 8192).decode(errors='replace')
        self.assertFalse(self.fake.decode() in captured, 'fake input escaped to output/error')

    def assert_restored_and_empty(self):
        self.assertEqual(termios.tcgetattr(self.slave), self.original)
        os.fstat(self.slave)  # caller-owned FD remains usable
        sentinel = b'NEXT_READER_SENTINEL\n'
        os.write(self.master, sentinel)
        self.assertTrue(select.select([self.slave], [], [], 1)[0], 'next reader timed out')
        self.assertTrue(os.read(self.slave, 8192) == sentinel, 'queued prompt input reached next reader')
        self.assertFalse(select.select([self.slave], [], [], .01)[0], 'unexpected input suffix')

    def cancellation(self, mode):
        entered = False
        def alive():
            nonlocal entered
            if not entered:
                entered = True
                os.write(self.master, self.fake)  # deliberately no Enter
                time.sleep(.01)  # let the PTY line discipline consume the write
                return True
            if mode == 'interrupt':
                raise KeyboardInterrupt('injected interruption')
            if mode == 'exception':
                raise RuntimeError('injected exception')
            return mode != 'keepalive'
        expected = {'interrupt': KeyboardInterrupt, 'exception': RuntimeError}.get(mode, c.Halt)
        with contextlib.redirect_stdout(self.output), contextlib.redirect_stderr(self.errors):
            with self.assertRaises(expected) as caught:
                c.hidden_prompt(alive, timeout=.12, tty_fd=self.slave)
        self.assert_private(caught.exception)
        self.assert_restored_and_empty()

    def test_partial_timeout(self):
        self.cancellation('timeout')

    def test_partial_keepalive_failure(self):
        self.cancellation('keepalive')

    def test_partial_injected_keyboard_interrupt(self):
        self.cancellation('interrupt')

    def test_partial_exception(self):
        self.cancellation('exception')

    def input_prompt(self, data, **kwargs):
        typed = False
        def alive():
            nonlocal typed
            if not typed:
                typed = True
                os.write(self.master, data)
            return True
        with contextlib.redirect_stdout(self.output), contextlib.redirect_stderr(self.errors):
            return c.hidden_prompt(alive, timeout=.12, tty_fd=self.slave, **kwargs)

    def test_valid_input_and_queued_suffix(self):
        result = self.input_prompt(self.fake + b'\nUNREAD_FAKE_SUFFIX')
        self.assertTrue(result == self.fake, 'valid password bytes changed')
        result[:] = b'\0' * len(result)
        self.assert_private()
        self.assert_restored_and_empty()

    def test_eof_invalid_and_overlong_restore_and_discard(self):
        for data, message in ((b'\x04', 'closed'), (b'\n', 'Invalid'),
                              (self.fake + b'\x00\n', 'Invalid'),
                              (b'x' * 4097, 'too long')):
            with self.subTest(message=message):
                if message == 'too long':
                    # Noncanonical fixture reaches the application's >4096 limit;
                    # Linux canonical lines themselves are capped at 4096 bytes.
                    attrs = termios.tcgetattr(self.slave)
                    attrs[3] &= ~termios.ICANON
                    termios.tcsetattr(self.slave, termios.TCSANOW, attrs)
                    self.original = termios.tcgetattr(self.slave)
                with self.assertRaisesRegex(c.Halt, message) as caught:
                    self.input_prompt(data)
                self.assert_private(caught.exception)
                self.assert_restored_and_empty()

    def test_owned_fd_closed_after_success(self):
        owned = os.dup(self.slave)
        with mock.patch.object(c.os, 'open', return_value=owned):
            def alive():
                os.write(self.master, self.fake + b'\n')
                return True
            result = c.hidden_prompt(alive, timeout=.12)
        self.assertTrue(result == self.fake, 'valid password bytes changed')
        result[:] = b'\0' * len(result)
        with self.assertRaises(OSError):
            os.fstat(owned)
        self.assert_private()
        self.assert_restored_and_empty()

    def test_setup_failures_close_owned_not_borrowed(self):
        for owned in (False, True):
            for stage in ('get', 'set', 'flush'):
                with self.subTest(owned=owned, stage=stage):
                    fd = os.dup(self.slave) if owned else self.slave
                    target = {'get': 'tcgetattr', 'set': 'tcsetattr', 'flush': 'tcflush'}[stage]
                    with mock.patch.object(c.os, 'open', return_value=fd), \
                         mock.patch.object(c.termios, target, side_effect=OSError('injected setup failure')):
                        with self.assertRaises(OSError) as caught:
                            c.hidden_prompt(lambda: True, timeout=.12, tty_fd=None if owned else fd)
                    if owned:
                        with self.assertRaises(OSError):
                            os.fstat(fd)
                    else:
                        os.fstat(fd)
                    # A failed restoration cannot guarantee terminal attributes.
                    termios.tcsetattr(self.slave, termios.TCSAFLUSH, self.original)
                    self.assert_private(caught.exception)

    def test_cleanup_failures_never_return_password_and_close_owned_fd(self):
        real_set = termios.tcsetattr
        real_write = os.write
        for stage in ('restore', 'newline'):
            for owned in (False, True):
                with self.subTest(stage=stage, owned=owned):
                    fd = os.dup(self.slave) if owned else self.slave
                    def restore(fd, when, attrs):
                        if when == termios.TCSAFLUSH:
                            raise OSError('injected restoration failure')
                        return real_set(fd, when, attrs)
                    def write(fd, data):
                        if fd != self.master and data == b'\n':
                            raise OSError('injected newline failure')
                        return real_write(fd, data)
                    def alive():
                        real_write(self.master, self.fake + b'\n')
                        return True
                    with mock.patch.object(c.os, 'open', return_value=fd), \
                         mock.patch.object(c.termios, 'tcsetattr', side_effect=restore if stage == 'restore' else real_set), \
                         mock.patch.object(c.os, 'write', side_effect=write):
                        with self.assertRaises(OSError) as caught:
                            c.hidden_prompt(alive, timeout=.12, tty_fd=None if owned else fd)
                    if owned:
                        with self.assertRaises(OSError):
                            os.fstat(fd)
                    else:
                        os.fstat(fd)
                    real_set(self.slave, termios.TCSAFLUSH, self.original)
                    self.assert_private(caught.exception)
                    self.assert_restored_and_empty()


if __name__ == '__main__':
    unittest.main()
