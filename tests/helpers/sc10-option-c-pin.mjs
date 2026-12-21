import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

// A deterministic 40-hex fixture identifier for the existing helper field, not a release SHA.
export async function rehearsalPin() {
  const hash = createHash('sha256');
  for (const file of ['sc10-impact.mjs', 'sc10-option-c.mjs', 'sc10-route-sample.mjs', 'sc10-checkpoint-cold.mjs',
    'sc10-funding-continuation-fork.mjs', '../../scripts/sc10_observation.mjs', '../../scripts/sc10_code_frame.mjs',
    '../sc10-bootstrap-continuation-fork.test.mjs', ...['transaction_permit', 'tx_operator', 'tx_packet', 'authority_policy', 'bootstrap_schedule', 'case_execution',
      'case_bootstrap', 'case_journal', 'checkpoint', 'checkpoint_delta', 'manifest_export'].map(name => `../../scripts/sc10_${name}.mjs`)]) {
    const bytes = await readFile(new URL(file, import.meta.url));
    hash.update(`${file}:${bytes.length}:`).update(bytes);
  }
  return hash.digest('hex').slice(0, 40);
}
