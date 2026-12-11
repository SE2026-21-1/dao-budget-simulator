#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { common, commonFlags, flags, verifyHelper, readPublic, outputNew, readonlyRpc, executionRpc, executionDeadlineRpc } from './sc10_case_cli.mjs';
import { SOURCE, CaseError } from './sc10_case_profile.mjs';
import { createFundingContinuationStore } from './sc10_case_journal.mjs';
import { executeFundingSegment, executeFundingSharedDeadlineSegment, reconcileFundingCampaign, copyFundingCampaignEvidenceBytes } from './sc10_case_execution.mjs';
import { loadCaseSigner } from './sc10_case_signers.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');

/** Explicit future HUMAN grant only; no packet generation, arbitrary ledger or automatic successor. */
export async function main(argv) {
  try {
    if (argv.length === 1 && argv[0] === '--help') {
      console.log('SC10 FUNDING continuation REVIEW CANDIDATE. Commands: reconcile, export-funding, execute-segment. Common: --profile --accounts --approve-profile-sha256 --approve-accounts-sha256 --source-root --campaign-id --segment-size --approve-helper-head. --segment-size is exactly2,3or6 and immutable per campaign; owner target remains2/2/2. Readonly reconcile/export-funding require --output and never load signer/sign/send; export-funding requires actual complete canonicalK2 history and emits an actual-history prerequisite bundle, not a legacy journal. execute-segment requires --authority --approve-authority-sha256 --signer-config; fresh exact grant and full retained proof before private capability. FUNDING loads only deployer, password only anonymous FD3 after durable attempt+journal. Profile-v2/funding-authority-v4 binds TTL480, exact selected remainingPathBudget for2/2/2 and explicit raw-approved deadlineAdmission; fresh remaining-path admission at sign and both post-sign gates retains existing floors. Model assumptions are OWNER_REVIEW_REQUIRED, not measured bounds or permission. New V3 execution still requires explicit raw-approved deadlineAdmission; historical V3 evidence without that field remains readable, never upgraded. Historical profile-v1/authority-v1-v2 remains TTL300, never extended. Version/profile mismatch fails closed; no automatic profile/helper/campaign migration. K2/original cumulative grosscap, fixed production case/actor/stage fences and exclusive claims remain. No live packet generator, bootstrap authority, retry/resend/replacement/automatic resume or journal repair. Unsealed/crash/UNKNOWN/pending/reorg states HOLD. TIMING_NO_GO; no installation or HUMAN execution authority.');
      console.log('Separate unactivated shared-deadline candidate: execute-deadline-segment accepts ONLY raw V6 authority with exact sharedDeadline.expiresAt equal to original authority expiry, TTL720/profileV3. Legacy execute-segment does not accept V6. Separate fixed ttl720-v6 public/controller entrypoints require their own externally reviewed installation-v5 and timing-policy-v6; existing V5 entrypoints never select V6. No active descriptor or activation/spending grant is supplied; independently reviewed exact authority is required. Read-only reconciliation preserves expired identities without granting execution.');
      return 0;
    }
    const [command, ...rest] = argv;
    assert(['reconcile', 'export-funding', 'execute-segment', 'execute-deadline-segment'].includes(command));
    const executes = command === 'execute-segment' || command === 'execute-deadline-segment';
    const a = flags(rest, [...commonFlags, '--campaign-id', '--segment-size', '--approve-helper-head',
      ...(executes ? ['--authority', '--approve-authority-sha256', '--signer-config'] : ['--output'])]);
    assert(['2', '3', '6'].includes(a['--segment-size']));
    const segmentSize = Number(a['--segment-size']);
    const { input, context } = await common(a);
    verifyHelper(a['--approve-helper-head']);
    execFileSync('git', ['ls-files', '--error-unmatch', 'scripts/sc10_funding_continuation_cli.mjs'], { cwd: root, stdio: ['ignore', 'ignore', 'ignore'] });
    const authorityBytes = executes ? await readPublic(a['--authority']) : undefined;
    const store = await createFundingContinuationStore({ caseId: context.profile.caseId, profileSha256: context.profileSha256,
      accountsSha256: context.accountsSha256, deploymentSource: SOURCE, helperSha: a['--approve-helper-head'], deployer: context.accounts.deployer,
      campaignId: a['--campaign-id'], segmentSize, inputPaths: [a['--profile'], a['--accounts'], ...(executes ? [a['--authority']] : [])] });
    const options = { ...input, helperSha: a['--approve-helper-head'], campaignId: a['--campaign-id'], segmentSize, store };
    if (!executes) {
      const result = await reconcileFundingCampaign({ ...options, rpc: readonlyRpc() });
      if (command === 'export-funding') {
        assert(result.status === 'COMPLETE_K2' && result.fundingEvidence);
        await outputNew(a['--output'], copyFundingCampaignEvidenceBytes(encode(result.fundingEvidence)));
      } else await outputNew(a['--output'], encode(result));
      console.log(JSON.stringify({ status: result.status, confirmedPrefix: result.confirmedPrefix, canSign: false, canSend: false, canResume: false,
        output: command === 'export-funding' ? 'ACTUAL_RETAINED_FUNDING_EVIDENCE_NOT_AUTHORITY' : 'READONLY_PROOF_NOT_AUTHORITY' }));
      return result.status === 'BLOCKED' || result.status.endsWith('_HOLD') ? 1 : 0;
    }
    const execute = command === 'execute-deadline-segment' ? executeFundingSharedDeadlineSegment : executeFundingSegment;
    const result = await execute({ ...options, authorityBytes, approvedAuthoritySha256: a['--approve-authority-sha256'],
      rpc: command === 'execute-deadline-segment' ? executionDeadlineRpc() : executionRpc(),
      loadSigner: context => loadCaseSigner({ context, stage: 'FUNDING', configPath: a['--signer-config'] }) });
    console.log(JSON.stringify({ status: result.status, confirmedPrefix: result.confirmedPrefix,
      recovery: 'Preserve all claims, attempts, journals and seals. Reconcile first; only an explicit NEW exact grant can claim a verified untouched suffix. No automatic successor or bootstrap authority.' }));
    return 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'FAIL_STOP', error: error instanceof CaseError ? error.code : 'FUNDING_CONTINUATION_CLI_FAILED',
      failureEvidence: error instanceof CaseError ? error.failureEvidence ?? null : null,
      recovery: 'Preserve actual retained campaign/fences/identities. Never rerun old grant, resend, reset, delete or manufacture journal/seal; unsealed claims require separate reviewed disposition.' }));
    return 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
