import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  ACCEPTED_APPLICATION, ACCEPTED_HELPER, ACCEPTED_INSTALLATION, APPROVED_RUNTIME,
  approvedInstallationTransition, verifyOperationalHelperTransition,
} from '../scripts/sc10_installation_compatibility.mjs';
test('accepted installation transition binds the old helper and application exactly', () => {
  assert.equal(approvedInstallationTransition({
    helper: ACCEPTED_HELPER, application: ACCEPTED_APPLICATION, installationSha256: ACCEPTED_INSTALLATION,
  }), true);
  assert.equal(APPROVED_RUNTIME, 'b60ecb8c7fe1d425ba32d16d747b12ecdbb968af');
});

test('installation transition rejects altered signed inputs', () => {
  const accepted = { helper: ACCEPTED_HELPER, application: ACCEPTED_APPLICATION, installationSha256: ACCEPTED_INSTALLATION };
  for (const key of Object.keys(accepted)) {
    const altered = { ...accepted, [key]: '0'.repeat(key === 'application' ? 40 : 64) };
    assert.equal(approvedInstallationTransition(altered), false, key);
  }
});

test('current runtime is the reviewed descendant with unchanged case helpers', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const result = verifyOperationalHelperTransition(root, ACCEPTED_HELPER, ACCEPTED_APPLICATION);
  assert.equal(result.currentHead.length, 40);
  assert.ok(result.changed.includes('scripts/sc10_installation_compatibility.mjs'));
  assert.ok(result.changed.every(path => [
    'scripts/sc10_installation_compatibility.mjs',
    'scripts/sc10_option_b_authority.mjs',
    'scripts/sc10_option_b_cli.mjs',
    'scripts/sc10_tx_direct.mjs',
    'tests/sc10-b-cli.test.mjs',
    'tests/sc10-installation-compatibility.test.mjs',
  ].includes(path)));
});
