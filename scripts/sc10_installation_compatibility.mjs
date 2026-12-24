import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

export const ACCEPTED_HELPER = 'e9613cced3926d2b29934ff3684beead176a0a07';
export const APPROVED_RUNTIME = 'b60ecb8c7fe1d425ba32d16d747b12ecdbb968af';
export const ACCEPTED_APPLICATION = 'e9613cced3926d2b29934ff3684beead176a0a07';
export const ACCEPTED_INSTALLATION = '73071d7517e32bf1c4f41c250df2ce4fe58a147dcd8e8dbb0f5569a32681545d';

const reviewedHelperFiles = Object.freeze([
  'scripts/sc10_case_profile.mjs',
  'scripts/sc10_case_execution.mjs',
  'scripts/sc10_case_journal.mjs',
  'scripts/sc10_case_bootstrap.mjs',
  'scripts/sc10_case_signers.mjs',
  'scripts/sc10_case_cli.mjs',
]);
const allowedTransitionFiles = new Set([
  'scripts/sc10_installation_compatibility.mjs',
  'scripts/sc10_option_b_authority.mjs',
  'scripts/sc10_option_b_cli.mjs',
  'scripts/sc10_tx_direct.mjs',
  'tests/sc10-b-cli.test.mjs',
  'tests/sc10-installation-compatibility.test.mjs',
]);

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

export function approvedInstallationTransition({ helper, application, installationSha256 }) {
  return helper === ACCEPTED_HELPER && application === ACCEPTED_APPLICATION
    && installationSha256 === ACCEPTED_INSTALLATION;
}

export function verifyOperationalHelperTransition(root, helper, application) {
  assert.equal(helper, ACCEPTED_HELPER, 'HELPER_PIN');
  assert.equal(application, ACCEPTED_APPLICATION, 'APPLICATION_PIN');
  const currentHead = git(root, ['rev-parse', 'HEAD']);
  assert.equal(git(root, ['status', '--porcelain', '--untracked-files=all']), '', 'DIRTY_TREE');
  execFileSync('git', ['diff', '--quiet', 'HEAD', '--'], { cwd: root, stdio: 'ignore' });
  execFileSync('git', ['merge-base', '--is-ancestor', APPROVED_RUNTIME, currentHead], { cwd: root, stdio: 'ignore' });
  const changed = git(root, ['diff', '--name-only', APPROVED_RUNTIME, currentHead]).split('\n').filter(Boolean);
  assert.ok(changed.every(path => allowedTransitionFiles.has(path)), 'UNREVIEWED_RUNTIME_CHANGE');
  for (const path of reviewedHelperFiles)
    execFileSync('git', ['diff', '--quiet', APPROVED_RUNTIME, currentHead, '--', path], { cwd: root, stdio: 'ignore' });
  return Object.freeze({ helper, application, currentHead, reviewedHelperFiles, changed });
}
