"""Owned synthetic descriptors/executable bytes only; never install or read a real pin."""
import copy
import importlib.util
import os
import pathlib
import subprocess
import tempfile
import types
import unittest
from unittest import mock

spec = importlib.util.spec_from_file_location('packet_controller',
    pathlib.Path(__file__).with_name('dao-sc10-funding-222-controller.py'))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)


class InstallationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='sc10-owned-installation-')
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name)
        self.root = self.directory / 'synthetic-checkout'
        self.root.mkdir(mode=0o700)
        (self.root / '.git').mkdir(mode=0o700)
        self.source = self.directory / 'synthetic-source'
        self.source.mkdir(mode=0o700)
        (self.source / '.git').mkdir(mode=0o700)
        self.node = self.directory / 'never-executed-synthetic-node'
        self.node.write_bytes(b'KNOWN FAKE EXECUTABLE BYTES; runner must intercept every execution\n')
        self.node.chmod(0o500)
        self.path = self.directory / 'approved-public-fixture.json'
        self.installation = {
            'format': 'sc10-funding-222-approved-installation-v3', 'root': str(self.root),
            'helperSha': '4' * 40, 'publicRoot': c.PUBLIC, 'sourceRoot': str(self.source),
            'caseId': c.CASE, 'campaignId': c.CAMPAIGN, 'deploymentSource': c.SOURCE,
            'accountsSha256': c.MAP, 'profileSha256': c.PROFILE, 'basisSha256': c.BASIS,
            'nodeVersion': c.NODE_VERSION, 'nodeExecutable': str(self.node),
            'nodeSha256': c.digest(self.node.read_bytes())}
        self.write()
        self.calls = []
        self.head = self.installation['helperSha']
        self.dirty = b''
        self.source_head = c.SOURCE
        self.source_diff = b''
        self.version = b'v24.15.0\n'
        self.returncode = 0

    def write(self):
        self.path.write_bytes(c.encoded(self.installation))
        self.path.chmod(0o600)

    def runner(self, args, **kwargs):
        self.calls.append((args, kwargs))
        self.assertEqual(kwargs['cwd'], str(self.root))
        self.assertTrue(kwargs['close_fds'])
        self.assertEqual(kwargs['stdin'], subprocess.DEVNULL)
        self.assertEqual(kwargs['env']['PATH'], '/usr/bin:/bin')
        self.assertNotIn('NODE_OPTIONS', kwargs['env'])
        self.assertNotIn('GIT_DIR', kwargs['env'])
        if args[0] == str(self.node):
            self.assertEqual(args, [str(self.node), '--version'])
            output = self.version
        else:
            self.assertEqual(args[:5], ['/usr/bin/git', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null'])
            operation = args[5:]
            if operation == ['rev-parse', 'HEAD']:
                output = (self.head + '\n').encode()
            elif operation == ['-C', str(self.source), 'rev-parse', 'HEAD']:
                output = (self.source_head + '\n').encode()
            elif operation == ['-C', str(self.source), 'diff', '--exit-code', 'HEAD', '--']:
                output = self.source_diff
            elif operation == ['status', '--porcelain=v1', '--untracked-files=all']:
                output = self.dirty
            else:
                self.assertEqual(operation[:3], ['ls-files', '--error-unmatch', '--'])
                self.assertIn('handoff/sc10-funding-222/public-core.mjs', operation)
                self.assertIn('scripts/sc10_case_execution.mjs', operation)
                output = b'KNOWN FAKE tracked packet\n'
        return types.SimpleNamespace(returncode=self.returncode, stdout=output, stderr=b'')

    def approve(self, path=None):
        return c.approved_installation(str(path or self.path), str(self.root), self.runner)

    def test_explicit_external_pin_is_required_before_any_node_execution(self):
        self.assertEqual(self.approve(), self.installation)
        self.assertEqual(len(self.calls), 6)
        self.assertEqual(self.calls[-1][0], [str(self.node), '--version'])

    def test_absent_descriptor_fails_before_any_child(self):
        with self.assertRaises(FileNotFoundError):
            self.approve(self.directory / 'absent.json')
        self.assertEqual(self.calls, [])

    def test_head_is_compared_to_external_pin_never_adopted(self):
        self.head = '5' * 40
        with self.assertRaisesRegex(c.Halt, 'external reviewed helper SHA'):
            self.approve()
        self.assertEqual(len(self.calls), 3)

    def test_staged_unstaged_and_untracked_changes_fail_before_node(self):
        for dirty in (b' M scripts/sc10_case_execution.mjs\n', b'M  tracked\n', b'?? new.mjs\n'):
            with self.subTest(dirty=dirty):
                self.calls.clear()
                self.dirty = dirty
                with self.assertRaisesRegex(c.Halt, 'not clean'):
                    self.approve()
                self.assertEqual(len(self.calls), 4)

    def test_every_fixed_binding_and_extra_authority_field_is_rejected(self):
        original = copy.deepcopy(self.installation)
        for key in ('format', 'root', 'publicRoot', 'sourceRoot', 'caseId', 'campaignId',
                    'deploymentSource', 'accountsSha256', 'profileSha256', 'basisSha256', 'nodeVersion'):
            with self.subTest(key=key):
                self.installation = {**original, key: 'KNOWN_FAKE_WRONG_BINDING'}
                self.write()
                with self.assertRaises(c.Halt):
                    self.approve()
        self.installation = {**original, 'executionAuthority': True}
        self.write()
        with self.assertRaisesRegex(c.Halt, 'schema mismatch'):
            self.approve()
        self.assertEqual(self.calls, [])

    def test_no_placeholder_or_implicit_helper_sha(self):
        for value in (None, True, '', 'HEAD', 'REVIEWED_SHA', '4' * 39, 'A' * 40):
            with self.subTest(value=value):
                self.installation['helperSha'] = value
                self.write()
                with self.assertRaises(c.Halt):
                    self.approve()
        self.assertEqual(self.calls, [])

    def test_duplicate_json_and_checkout_local_descriptors_are_refused(self):
        self.path.write_bytes(b'{"helperSha":"a","helperSha":"b"}')
        with self.assertRaisesRegex(c.Halt, 'Duplicate JSON key'):
            self.approve()
        with self.assertRaisesRegex(c.Halt, 'outside the helper checkout'):
            self.approve(self.root / 'not-installed.json')
        self.assertEqual(self.calls, [])

    def test_untrusted_executable_hash_and_metadata_never_execute(self):
        self.node.chmod(0o700)  # Only this owned, never-executed disposable fixture.
        self.node.write_bytes(b'KNOWN FAKE CHANGED EXECUTABLE')
        self.node.chmod(0o500)
        with self.assertRaisesRegex(c.Halt, 'hash mismatch'):
            self.approve()
        self.installation['nodeSha256'] = c.digest(self.node.read_bytes())
        self.write()
        self.node.chmod(0o777)
        with self.assertRaises(c.Halt):
            self.approve()
        self.node.chmod(0o500)
        alias = self.directory / 'executable-hardlink'
        os.link(self.node, alias)
        with self.assertRaises(c.Halt):
            self.approve()
        self.assertEqual(self.calls, [])

    def test_symlink_descriptor_executable_and_ancestor_are_refused(self):
        alias = self.directory / 'alias.json'
        alias.symlink_to(self.path)
        with self.assertRaises(c.Halt):
            self.approve(alias)
        executable_alias = self.directory / 'node-alias'
        executable_alias.symlink_to(self.node)
        self.installation['nodeExecutable'] = str(executable_alias)
        self.write()
        with self.assertRaises(c.Halt):
            self.approve()
        ancestor = self.directory / 'alias-directory'
        ancestor.symlink_to(self.directory, target_is_directory=True)
        with self.assertRaises(c.Halt):
            self.approve(ancestor / self.path.name)
        self.assertEqual(self.calls, [])

    def test_noncanonical_public_path_and_descriptor_hardlink_are_refused(self):
        with self.assertRaises(c.Halt):
            self.approve(str(self.directory) + '/./' + self.path.name)
        os.link(self.path, self.directory / 'descriptor-hardlink.json')
        with self.assertRaises(c.Halt):
            self.approve()
        self.assertEqual(self.calls, [])

    def test_version_and_git_failures_are_fail_stop(self):
        self.version = b'v24.14.0\n'
        with self.assertRaisesRegex(c.Halt, 'not Node 24.15.0'):
            self.approve()
        self.calls.clear()
        self.returncode = 7
        with self.assertRaisesRegex(c.Halt, 'validation command failed'):
            self.approve()
        self.assertEqual(len(self.calls), 1)

    def test_production_stops_without_pin_before_helper_prompt_or_private(self):
        production = c.Production()
        with mock.patch.object(c, 'approved_installation', side_effect=FileNotFoundError), \
             mock.patch.object(production, 'public') as helper, \
             mock.patch.object(production, 'ask') as ask, \
             mock.patch.object(production, 'private_config') as private:
            with self.assertRaises(FileNotFoundError):
                c.run('human', production)
            helper.assert_not_called()
            ask.assert_not_called()
            private.assert_not_called()

    def test_descriptor_changes_cannot_rebind_a_running_invocation(self):
        production = c.Production()
        changed = {**self.installation, 'helperSha': '6' * 40}
        with mock.patch.object(c, 'approved_installation', side_effect=[self.installation, changed]):
            production.approve()
            with self.assertRaisesRegex(c.Halt, 'changed during invocation'):
                production.approve()

    def test_missing_pin_denies_private_selection_and_engine_spawn(self):
        production = c.Production()
        with mock.patch.object(c, 'approved_installation', side_effect=FileNotFoundError), \
             mock.patch.object(production, 'ask') as ask, mock.patch.object(c, 'broker') as broker:
            with self.assertRaises(FileNotFoundError):
                production.private_config()
            with self.assertRaises(FileNotFoundError):
                production.execute(['/NEVER', '/NEVER'], 0, '/NEVER', 300, 400)
            ask.assert_not_called()
            broker.assert_not_called()

    def test_target_policy_requires_owner_review_not_runtime_helper_approval(self):
        # The repository is review input, not an installed trusted-mode checkout.
        policy_path = self.directory / 'owned-no-go-policy.json'
        policy_path.write_bytes(pathlib.Path(c.POLICY).read_bytes())
        policy_path.chmod(0o600)
        raw = c.public_bytes(str(policy_path))
        # Versioned policy can change; a frozen historical digest is not the contract.
        policy = c.strict_json(raw)
        self.assertEqual(policy['status'], 'OWNER_REVIEW_REQUIRED')
        self.assertEqual(policy['format'], 'sc10-funding-222-timing-policy-v4')
        self.assertEqual(policy['targetAuthorityTtlSeconds'], 480)
        self.assertEqual(policy['boundProfileTtlSeconds'], 480)
        c.validate_timing_policy(policy)
        self.assertEqual(policy['profileSha256'], c.PROFILE)
        self.assertEqual(policy['minimumSecondsBeforeExecute'], 400)
        self.assertEqual(policy['minimumSecondsBeforePrivateInput'], 300)
        self.assertFalse(policy['executionAuthority'])
        self.assertFalse(policy['bootstrapAuthority'])

    def test_isolated_source_head_and_tracked_bytes_are_validated(self):
        for attribute, value in (('source_head', 'f' * 40), ('source_diff', b'changed source')):
            with self.subTest(attribute=attribute):
                old = getattr(self, attribute)
                setattr(self, attribute, value)
                with self.assertRaises(c.Halt):
                    self.approve()
                setattr(self, attribute, old)

    def test_writable_or_shared_git_administration_cannot_install(self):
        for root in (self.root, self.source):
            with self.subTest(root=root):
                gitdir = root / '.git'
                gitdir.chmod(0o775)
                with self.assertRaises(c.Halt):
                    self.approve()
                gitdir.chmod(0o700)
                for relative in ('commondir', 'objects/info/alternates'):
                    marker = gitdir / relative
                    marker.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                    marker.write_text('/UNTRUSTED-SHARED-GIT')
                    with self.assertRaises(c.Halt):
                        self.approve()
                    marker.unlink()
                gitdir.rename(root / '.git-retained')
                gitdir.write_text('gitdir: /UNTRUSTED-SHARED-GIT\n')
                with self.assertRaises(c.Halt):
                    self.approve()
                gitdir.unlink()
                (root / '.git-retained').rename(gitdir)


if __name__ == '__main__':
    unittest.main()
