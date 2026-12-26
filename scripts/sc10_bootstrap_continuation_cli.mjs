#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { common, commonFlags, flags, verifyHelper, readPublic, outputNew, readonlyRpc, executionRpc } from './sc10_case_cli.mjs';
import { SOURCE, CaseError } from './sc10_case_profile.mjs';
import { createBootstrapContinuationStore } from './sc10_case_journal.mjs';
import { executeBootstrapSegment, reconcileBootstrapCampaign } from './sc10_case_execution.mjs';
import { auditCaseBootstrapPrefix } from './sc10_case_bootstrap.mjs';
import { loadCaseSigner } from './sc10_case_signers.mjs';
import { exportBootstrapManifest } from './sc10_manifest_export.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');

/** No packet generation, automatic successor, arbitrary ledger or recovery/reset command. */
export async function main(argv) {
  try {
    if (argv.length === 1 && argv[0] === '--help') {
      console.log('Read-only opt-in: seal-checkpoint uses export-manifest flags with a new file output. Keep its seal independently. export-checkpoint adds --checkpoint --approve-checkpoint-sha256 to export-manifest flags. Neither replaces reconciliation or enables execution.');
      console.log('SC10 bootstrap continuation REVIEW CANDIDATE. Commands: reconcile, export-manifest, execute-segment. All commands require --profile --accounts --approve-profile-sha256 --approve-accounts-sha256 --source-root --funding-journal --approve-funding-journal-sha256 --campaign-id --approve-helper-head. reconcile additionally requires --output and never unlocks/signs/sends. export-manifest additionally requires --approve-history-sha256 and --output (new directory); it freshly proves all17 canonicalK2 receipts, retained history/funding and original e17 source/roles/runtime before exporting manifest+five full ABIs. It accepts no authority or signer configuration and never mutates retained history. Only complete.json commits the output bundle. execute-segment additionally requires --authority --approve-authority-sha256 --signer-config and exact new segment authority; password only anonymous FD3 after durable attempt+journal. New profile-v2/bootstrap-authority-v2 binds TTL480; historical profile-v1/authority-v1 remains TTL300 without extension. No automatic binding or campaign migration. Fixed per-user retained campaign ledger, proposed schedule5/5/5/2, source e17 and K2 remain. Unknown/pending/unsealed/reorg states HOLD. Never auto-resume, retry, resend, replace or clear fences. TIMING_NO_GO; no installation or real execution authority.');
      return 0;
    }
    const [command, ...rest] = argv;
    const checkpoint = command === 'seal-checkpoint' || command === 'export-checkpoint';
    assert(checkpoint || ['reconcile', 'export-manifest', 'execute-segment'].includes(command));
    const a = flags(rest, [...commonFlags, '--funding-journal', '--approve-funding-journal-sha256', '--campaign-id', '--approve-helper-head',
      ...(command === 'execute-segment' ? ['--authority', '--approve-authority-sha256', '--signer-config']
        : ['--output', ...(checkpoint || command === 'export-manifest' ? ['--approve-history-sha256'] : []),
          ...(command === 'export-checkpoint' ? ['--checkpoint', '--approve-checkpoint-sha256'] : [])])]);
    const { input, context } = await common(a);
    verifyHelper(a['--approve-helper-head']);
    execFileSync('git', ['ls-files', '--error-unmatch', 'scripts/sc10_bootstrap_continuation_cli.mjs'], { cwd: root, stdio: ['ignore', 'ignore', 'ignore'] });
    if (command === 'export-manifest') execFileSync('git', ['ls-files', '--error-unmatch', 'scripts/sc10_manifest_export.mjs'],
      { cwd: root, stdio: ['ignore', 'ignore', 'ignore'] });
    const fundingJournalBytes = await readPublic(a['--funding-journal']);
    const authorityBytes = command === 'execute-segment' ? await readPublic(a['--authority']) : undefined;
    const store = await createBootstrapContinuationStore({ caseId: context.profile.caseId, profileSha256: context.profileSha256,
      accountsSha256: context.accountsSha256, deploymentSource: SOURCE, helperSha: a['--approve-helper-head'], deployer: context.accounts.deployer,
      fundingJournalSha256: a['--approve-funding-journal-sha256'], campaignId: a['--campaign-id'],
      inputPaths: [a['--profile'], a['--accounts'], a['--funding-journal'], ...(authorityBytes ? [a['--authority']] : [])] });
    const options = { ...input, fundingJournalBytes, approvedFundingJournalSha256: a['--approve-funding-journal-sha256'],
      helperSha: a['--approve-helper-head'], campaignId: a['--campaign-id'], store,
      bootstrapAudit: value => auditCaseBootstrapPrefix({ ...value, root: a['--source-root'] }) };
    if (checkpoint) {
      execFileSync('git', ['ls-files', '--error-unmatch', 'scripts/sc10_checkpoint.mjs',
        'scripts/sc10_checkpoint_delta.mjs', 'scripts/sc10_manifest_export.mjs'], { cwd: root, stdio: 'ignore' });
      const { sealBootstrap, exportCheckpoint } = await import('./sc10_checkpoint.mjs');
      const readOnly = { ...options, root: a['--source-root'], rpc: readonlyRpc(),
        approvedHistorySha256: a['--approve-history-sha256'] };
      const result = command === 'seal-checkpoint' ? await sealBootstrap(readOnly, a['--output'])
        : await exportCheckpoint({ ...readOnly, output: a['--output'] }, a['--checkpoint'], a['--approve-checkpoint-sha256']);
      console.log(JSON.stringify(result));
      return 0;
    }
    if (command === 'export-manifest') {
      const result = await exportBootstrapManifest({ ...options, root: a['--source-root'], rpc: readonlyRpc(),
        approvedHistorySha256: a['--approve-history-sha256'], output: a['--output'] });
      console.log(JSON.stringify(result));
      return 0;
    }
    if (command === 'reconcile') {
      const result = await reconcileBootstrapCampaign({ ...options, rpc: readonlyRpc() });
      await outputNew(a['--output'], encode(result));
      console.log(JSON.stringify({ status: result.status, confirmedPrefix: result.confirmedPrefix, canSign: false, canSend: false, canResume: false }));
      return result.status === 'BLOCKED' || result.status.endsWith('_HOLD') ? 1 : 0;
    }
    const result = await executeBootstrapSegment({ ...options, authorityBytes, approvedAuthoritySha256: a['--approve-authority-sha256'],
      rpc: executionRpc(), loadSigner: context => loadCaseSigner({ context, stage: 'BOOTSTRAP', configPath: a['--signer-config'] }) });
    console.log(JSON.stringify({ status: result.status, confirmedPrefix: result.confirmedPrefix, recovery: 'Preserve all claims, attempts, journals and seals. New segment requires explicit reconciliation and a separate exact fresh authority. No automatic successor.' }));
    return 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'FAIL_STOP', error: error instanceof CaseError ? error.code : 'CONTINUATION_CLI_FAILED',
      failureEvidence: error instanceof CaseError ? error.failureEvidence ?? null : null,
      recovery: 'Preserve retained campaign/fences/journals. Never rerun, resend, reset, delete or manufacture a seal. Unsealed claims require separate reviewed disposition.' }));
    return 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
