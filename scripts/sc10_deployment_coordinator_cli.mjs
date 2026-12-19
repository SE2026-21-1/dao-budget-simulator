#!/usr/bin/env node
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CaseError, SOURCE } from './sc10_case_profile.mjs';
import { common, commonFlags, flags, verifyHelper, readPublic, outputNew, readonlyRpc } from './sc10_case_cli.mjs';
import { createFundingContinuationStore, createBootstrapContinuationStore } from './sc10_case_journal.mjs';
import { auditCaseBootstrapPrefix } from './sc10_case_bootstrap.mjs';
import { buildDeploymentPlan, validateDeploymentPlan, reconcileDeploymentPlan } from './sc10_deployment_coordinator.mjs';
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');

export async function main(argv) {
  try {
    if (argv.length === 1 && argv[0] === '--help') {
      console.log('SC10 read-only coordinator: plan | observe. No execution, authority creation, claim, signer or send. plan: common profile/accounts/source approvals plus --helper-source --application-release-source --operational-policy-sha256 --strategy EXISTING_SEGMENTS|TRANSACTION_SCOPED_PROPOSED --segment-size 2|3|6 --output. observe: common flags plus --plan --approve-plan-sha256 --approve-helper-head --stage FUNDING|BOOTSTRAP --campaign-id --segment-size 2|3|6 --output; BOOTSTRAP also --funding-journal --approve-funding-journal-sha256. Single-transaction boundaries are PROPOSED, not executable. Existing formats/fences/HOLDs remain binding.');
      return 0;
    }
    const [command, ...rest] = argv;
    if (!['plan', 'observe'].includes(command)) throw new CaseError('READ_ONLY_COMMAND_REQUIRED');
    const a = flags(rest, [...commonFlags, '--segment-size', '--output', ...(command === 'plan'
      ? ['--helper-source', '--application-release-source', '--operational-policy-sha256', '--strategy']
      : ['--plan', '--approve-plan-sha256', '--approve-helper-head', '--stage', '--campaign-id'])],
    command === 'observe' ? ['--funding-journal', '--approve-funding-journal-sha256'] : []);
    if (!['2', '3', '6'].includes(a['--segment-size'])) throw new CaseError('INVALID_PLAN_STRATEGY');
    const segmentSize = Number(a['--segment-size']), { input, context } = await common(a);
    if (command === 'plan') {
      const plan = buildDeploymentPlan({ ...input, segmentSize, helperSource: a['--helper-source'],
        applicationReleaseSource: a['--application-release-source'], operationalPolicySha256: a['--operational-policy-sha256'],
        strategy: a['--strategy'] });
      await outputNew(a['--output'], encode(plan));
      console.log(JSON.stringify({ status: plan.status, executionCompatibility: plan.executionCompatibility, canSign: false, canSend: false, canResume: false }));
      return 0;
    }
    const stage = a['--stage'];
    if (!['FUNDING', 'BOOTSTRAP'].includes(stage)
      || (stage === 'BOOTSTRAP' ? !a['--funding-journal'] || !a['--approve-funding-journal-sha256']
        : a['--funding-journal'] !== undefined || a['--approve-funding-journal-sha256'] !== undefined))
      throw new CaseError('INVALID_OBSERVATION_STAGE_INPUT');
    verifyHelper(a['--approve-helper-head']);
    const planBytes = await readPublic(a['--plan']);
    const planInput = { ...input, planBytes, approvedPlanSha256: a['--approve-plan-sha256'] };
    validateDeploymentPlan(planInput);
    const fundingJournalBytes = stage === 'BOOTSTRAP' ? await readPublic(a['--funding-journal']) : undefined;
    const storeOptions = { caseId: context.profile.caseId, profileSha256: context.profileSha256,
      accountsSha256: context.accountsSha256, deploymentSource: SOURCE, helperSha: a['--approve-helper-head'],
      deployer: context.accounts.deployer, campaignId: a['--campaign-id'], segmentSize,
      fundingJournalSha256: a['--approve-funding-journal-sha256'],
      inputPaths: [a['--profile'], a['--accounts'], ...(stage === 'BOOTSTRAP' ? [a['--funding-journal']] : [])] };
    const store = stage === 'FUNDING' ? createFundingContinuationStore(storeOptions) : createBootstrapContinuationStore(storeOptions);
    const result = await reconcileDeploymentPlan({ ...planInput, stage, segmentSize, store, helperSha: a['--approve-helper-head'],
      campaignId: a['--campaign-id'], fundingJournalBytes, approvedFundingJournalSha256: a['--approve-funding-journal-sha256'],
      rpc: readonlyRpc(), bootstrapAudit: request => auditCaseBootstrapPrefix({ ...request, root: a['--source-root'] }) });
    await outputNew(a['--output'], encode(result));
    console.log(JSON.stringify({ status: result.status, confirmedPrefix: result.confirmedPrefix, canSign: false, canSend: false, canResume: false }));
    return result.status === 'BLOCKED' || result.status.endsWith('_HOLD') ? 1 : 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'BLOCKED', errorCode: error instanceof CaseError ? error.code : 'DEPLOYMENT_COORDINATOR_CLI_FAILED',
      confirmedPrefix: null, canSign: false, canSend: false, canResume: false }));
    return 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
