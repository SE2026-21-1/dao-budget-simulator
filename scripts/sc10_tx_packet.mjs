// Offline public review only. No transport, signer, authority, ledger or continuation input.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { common, commonFlags, flags, outputNew, readPublic, verifyHelper } from './sc10_case_cli.mjs';
import { CaseError, sha256, validateCaseProfile } from './sc10_case_profile.mjs';
import { validateDeploymentPlan } from './sc10_deployment_coordinator.mjs';
import { bounded } from './sc10_bootstrap_schedule.mjs';

export function reviewPacket(input, pins) {
  const plan = validateDeploymentPlan(input);
  const { helperSource, operationalPolicySha256, applicationReleaseSource } = plan.identities;
  if (plan.strategy !== 'TRANSACTION_SCOPED_PROPOSED' || plan.legacyFundingSegmentSize !== 2 ||
      helperSource !== pins.helper || operationalPolicySha256 !== pins.policy || applicationReleaseSource !== pins.application)
    throw new CaseError('TX_PACKET_BINDING_MISMATCH');
  const { profile } = validateCaseProfile(input);
  const inventory = [...profile.funding, ...profile.bootstrap].map((op, index) => {
    const { from, to, nonce, data, valueWei, gasLimit, role } = op;
    return { ...plan.operations[index], role, from, to, nonce, data, valueWei, gasLimit,
      maximumDebitWei: String(BigInt(valueWei) + BigInt(gasLimit) * BigInt(plan.budget.feeCapWei)) };
  });
  return { status: 'TX_R1_REVIEW_ONLY', canSign: false, canSend: false, canResume: false,
    planSha256: input.approvedPlanSha256, identities: plan.identities, caseId: plan.caseId,
    profileSha256: plan.profileSha256, accountsSha256: plan.accountsSha256, sourceBindingsSha256: plan.sourceBindingsSha256,
    chainId: plan.chainId, confirmations: plan.confirmations, budget: plan.budget,
    storageEnds: { FUNDING: [2, 4, 6], BOOTSTRAP: bounded.ends }, inventory,
    separateWalletActions: plan.operations.slice(inventory.length), predictedCreates: profile.creates };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = flags(process.argv.slice(2), [...commonFlags, '--plan', '--approve-plan-sha256',
      '--approve-helper-head', '--application-release-source', '--output']);
    const helper = args['--approve-helper-head'];
    verifyHelper(helper);
    const { input } = await common(args);
    const policy = sha256(await readFile(new URL('./sc10_authority_policy.mjs', import.meta.url)));
    const packet = reviewPacket({ ...input, planBytes: await readPublic(args['--plan']),
      approvedPlanSha256: args['--approve-plan-sha256'] }, { helper, policy, application: args['--application-release-source'] });
    const bytes = Buffer.from(JSON.stringify(packet, null, 2) + '\n');
    await outputNew(args['--output'], bytes);
    console.log(JSON.stringify({ status: packet.status, sha256: sha256(bytes) }));
  } catch (error) {
    console.error(error instanceof CaseError ? error.code : 'TX_PACKET_HOLD');
    process.exitCode = 1;
  }
}
