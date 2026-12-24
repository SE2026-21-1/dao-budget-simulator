#!/usr/bin/env node
import assert from 'node:assert/strict';
import { recoverProviderMarker } from './sc10_option_b_provider_recovery.mjs';

const args = process.argv.slice(2);
assert.equal(args.length, 4, 'Usage: node scripts/sc10_option_b_provider_recovery_cli.mjs --directory DIR --evidence FILE');
assert.equal(args[0], '--directory');
assert.equal(args[2], '--evidence');
try {
  console.log(JSON.stringify(await recoverProviderMarker(args[1], args[3]), null, 2));
} catch (error) {
  console.error(JSON.stringify({ status: 'HOLD', code: error.message }));
  process.exitCode = 1;
}
