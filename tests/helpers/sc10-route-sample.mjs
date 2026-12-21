// Test-only. No RPC, supplied keys, live approval domain or transaction signing.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { SOURCE, sha256 } from '../../scripts/sc10_case_profile.mjs';
import { loadCaseSigner } from '../../scripts/sc10_case_signers.mjs';

export function routeDelay(value) {
  if (value === undefined) return;
  assert.match(value, /^[1-9]\d{0,3}$/, 'Expected measured additional read delay in ms');
  return Number(value);
}

// Force a second manual transfer of a disposable 128-hex signature. Never
// accept pasted arbitrary key material or feed this reply into Direct.
export async function detachedReject(screen, remaining, input = process.stdin, output = process.stderr) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const terminal = createInterface({ input, output, terminal: true, historySize: 0 });
  try {
    output.write(`\nSYNTHETIC ONLY / NO SEND\n${screen}\n`);
    const start = performance.now();
    const ask = prompt => {
      const timeout = Math.floor(remaining()) - 1;
      assert.ok(timeout > 0, 'INSUFFICIENT_OPERATOR_MARGIN');
      return terminal.question(prompt, { signal: AbortSignal.timeout(timeout) });
    };
    const digest = sha256(screen);
    const token = `REJECT-${digest.slice(0, 6)}`;
    assert.ok(await ask(`Check intent; type ${token} (no passwords): `) === token, 'INVALID_TEST_RESPONSE');
    const message = Buffer.from(`SC10/NO_SEND/REJECT/${digest}`);
    const signature = sign(null, message, privateKey).toString('hex');
    const answer = await ask(`Copy only this TEST signature:\n${signature}\nPaste: `);
    assert.ok(/^[0-9a-f]{128}$/.test(answer) && verify(null, message, publicKey, Buffer.from(answer, 'hex')), 'INVALID_TEST_RESPONSE');
    return performance.now() - start;
  } finally { terminal.close(); }
}

// Exercise the actual config parser and anonymous pipe on a disposable key.
// Child returns no signer or key. Charge process startup to the load gate.
export async function preparePipeLoad(directory, stage, role, from, path) {
  const configPath = join(directory, 'synthetic-config.json');
  const roles = stage === 'FUNDING' ? ['deployer'] : ['deployer', 'funding', 'A', 'B', 'C', 'D'];
  const profile = { caseId: 'synthetic-only', owner: 'test' };
  const accountsSha256 = sha256(from);
  const signers = Object.fromEntries(roles.map(name => [name, { path: name === role ? path : join(directory, 'unused') }]));
  await writeFile(configPath, JSON.stringify({ format: 'dao-budget-sc10-case-signers-v1', ...profile,
    deploymentSource: SOURCE, accountsSha256, signers }), { flag: 'wx', mode: 0o600 });
  const context = { profile, accountsSha256, accounts: { [role]: from } };
  return () => execFileSync('/bin/bash', ['--noprofile', '--norc', '-c',
    'exec "$1" "$2" "$3" 4< <(printf %s SC10_PUBLIC_SYNTHETIC_ONLY)', 'synthetic', process.execPath, import.meta.filename,
    JSON.stringify({ context, stage, configPath, role })], { env: {}, stdio: 'ignore', timeout: 30000 });
}

if (import.meta.main) {
  const { context, stage, configPath, role } = JSON.parse(process.argv[2]);
  await loadCaseSigner({ context, stage, configPath }, { role, fd: 4 });
}
