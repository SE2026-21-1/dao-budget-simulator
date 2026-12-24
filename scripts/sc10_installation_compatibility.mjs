import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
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
const allowedTransitionFiles = Object.freeze(new Map([
  ['scripts/sc10_installation_compatibility.mjs', null],
  ['scripts/sc10_option_b_authority.mjs', 'ee5ce01ae02811f849a410d41eca33b978de75821dfe5d7354e2b403c0beec29'],
  ['scripts/sc10_option_b_cli.mjs', '35c193ae56379b66f5cd4d03d07cda022e689596d3f475809a72097ea2ffa9e1'],
  ['scripts/sc10_tx_direct.mjs', '239c1a6737d768de366f4f122f3fce7e52299ad1a1bf04ffbb66169c3cfa40c8'],
  ['tests/sc10-b-cli.test.mjs', '335c4d026c5f87386f6b1663f5edcbe5a90d2c2667bb3245cdc10df58b5ffbff'],
  ['tests/sc10-installation-compatibility.test.mjs', null],
]));
const acceptedDiagnosticFileHashes = Object.freeze({
  'scripts/sc10_option_b_cli.mjs': new Set([
    '35c193ae56379b66f5cd4d03d07cda022e689596d3f475809a72097ea2ffa9e1',
    '9ce73d7f8dd58a3e67ba9be09931067d151a5e5315f1ea49d7bb691c21f55bc1',
    'b688c66d76902009e3e327420140e5b4096e2db6a6d3075a82dedb7a55826d4f',
    '730f5a5ef5455853aeafc2f93e20fe7c7fba712fcc7f3d59bec7c0c21a0d57cb',
  ]),
  'tests/sc10-b-cli.test.mjs': new Set([
    '335c4d026c5f87386f6b1663f5edcbe5a90d2c2667bb3245cdc10df58b5ffbff',
    '2ce25626d49772475da879a3eb3a6fce1e93f1b4a173f5d54eb20623c21de8e4',
    'e5e6be9d72d64080db03a8976fbcddd8bcd1c15b4b0c6f27380b1570efca9082',
  ]),
});
const fileSha = (root, path) => createHash('sha256').update(readFileSync(`${root}/${path}`)).digest('hex');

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
  for (const path of changed) {
    const actual = fileSha(root, path);
    if (acceptedDiagnosticFileHashes[path]) {
      assert.ok(acceptedDiagnosticFileHashes[path].has(actual), 'UNREVIEWED_RUNTIME_CHANGE');
      continue;
    }
    const expected = allowedTransitionFiles.get(path);
    if (expected === null) continue;
    assert.equal(actual, expected, 'UNREVIEWED_RUNTIME_CHANGE');
  }
  for (const path of reviewedHelperFiles)
    execFileSync('git', ['diff', '--quiet', APPROVED_RUNTIME, currentHead, '--', path], { cwd: root, stdio: 'ignore' });
  return Object.freeze({ helper, application, currentHead, reviewedHelperFiles, changed });
}
