#!/usr/bin/env node
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CaseError, SOURCE } from './sc10_case_profile.mjs';
import { common, commonFlags, flags, verifyHelper, readPublic, outputNew, readonlyRpc } from './sc10_case_cli.mjs';
import { createFundingContinuationStore, createBootstrapContinuationStore } from './sc10_case_journal.mjs';
import { auditCaseBootstrapPrefix } from './sc10_case_bootstrap.mjs';
import { buildDeploymentPlan, validateDeploymentPlan, reconcileDeploymentPlan } from './sc10_deployment_coordinator.mjs';
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const stages = new Map([['fund', 'FUNDING'], ['contracts', 'BOOTSTRAP'], ['bootstrap', 'BOOTSTRAP'], ['verify', 'BOOTSTRAP']]);
const fundingFlags = ['--funding-journal', '--approve-funding-journal-sha256'];
const campaignFlags = ['--approve-helper-head', '--campaign-id'];
const planFlags = ['--segment-size', '--helper-source', '--application-release-source', '--operational-policy-sha256'];
const observationFlags = ['--plan', '--approve-plan-sha256', ...campaignFlags];

function argumentsFor(command, rest) {
  const required = [...commonFlags, '--output'];
  const optional = [];
  if (command === 'export') required.push(...campaignFlags, ...fundingFlags, '--approve-history-sha256');
  else if (command === 'plan' || command === 'preflight') {
    required.push(...planFlags);
    if (command === 'plan') required.push('--strategy');
  } else if (command === 'observe' || command === 'status' || stages.has(command)) {
    required.push(...observationFlags);
    if (!stages.has(command)) required.push('--stage');
    if (command === 'observe') required.push('--segment-size');
    optional.push(...fundingFlags);
  } else throw new CaseError('READ_ONLY_COMMAND_REQUIRED');
  let a;
  try {
    a = flags(rest, required, optional);
  } catch (error) {
    if (error.code !== 'ERR_ASSERTION') throw error;
    throw new CaseError('INVALID_OPERATOR_ARGUMENTS');
  }
  if (a['--segment-size'] && !['2', '3', '6'].includes(a['--segment-size'])) throw new CaseError('INVALID_PLAN_STRATEGY');
  for (const [name, value] of Object.entries(a)) {
    if (value.startsWith('--')) throw new CaseError('INVALID_OPERATOR_ARGUMENTS');
    if (name.endsWith('-sha256') && !/^[a-f0-9]{64}$/.test(value)) throw new CaseError('INVALID_OPERATOR_DIGEST');
    if (['--helper-source', '--application-release-source', '--approve-helper-head'].includes(name)
      && !/^[a-f0-9]{40}$/.test(value)) throw new CaseError('INVALID_OPERATOR_SOURCE');
  }
  return a;
}

export function observationError(command, result, plan) {
  if (!['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(result.status))
    return result.errorCode ?? result.reconciliation?.errorCode ?? result.status;
  if (command === 'contracts' && result.confirmedPrefix < plan.reviewBoundaries.BOOTSTRAP[0]) return 'CONTRACTS_K2_INCOMPLETE';
  if (command === 'verify' && result.status !== 'COMPLETE_K2') return 'BOOTSTRAP_K2_INCOMPLETE';
  return null;
}

export async function main(argv) {
  try {
    const [command, ...rest] = argv;
    const help = command === '--help' && !rest.length;
    if (help || (rest.length === 1 && rest[0] === '--help' &&
      (stages.has(command) || ['plan', 'observe', 'preflight', 'status', 'export'].includes(command)))) {
      console.log(`SC10 read-only coordinator. No authority, signer, send, resend or resume.
All: ${commonFlags.join(' ')} --output (new absolute path)
preflight: offline EXISTING_SEGMENTS plan; ${planFlags.join(' ')}
status: ${observationFlags.join(' ')} --stage FUNDING|BOOTSTRAP
fund: status for FUNDING; contracts/bootstrap/verify: status for BOOTSTRAP, omit --stage.
contracts requires first five K2; verify requires all 17 K2, not deployment acceptance.
BOOTSTRAP and export require ${fundingFlags.join(' ')}
export: ${campaignFlags.join(' ')} --approve-history-sha256 (new bundle directory)
plan: preflight flags plus --strategy EXISTING_SEGMENTS|TRANSACTION_SCOPED_PROPOSED (not executable)
observe: status flags plus --segment-size 2|3|6. HOLDs remain binding.`);
      return 0;
    }
    const a = argumentsFor(command, rest);
    if (command === 'export') {
      const bootstrap = await import('./sc10_bootstrap_continuation_cli.mjs');
      return await bootstrap.main(['export-manifest', ...rest]);
    }
    if (command === 'plan' || command === 'preflight') {
      const { input } = await common(a);
      const plan = buildDeploymentPlan({ ...input, segmentSize: Number(a['--segment-size']), helperSource: a['--helper-source'],
        applicationReleaseSource: a['--application-release-source'], operationalPolicySha256: a['--operational-policy-sha256'],
        strategy: a['--strategy'] ?? 'EXISTING_SEGMENTS' });
      await outputNew(a['--output'], encode(plan));
      console.log(JSON.stringify({ status: plan.status, executionCompatibility: plan.executionCompatibility, canSign: false, canSend: false, canResume: false }));
      return 0;
    }
    const stage = stages.get(command) ?? a['--stage'];
    if (!['FUNDING', 'BOOTSTRAP'].includes(stage)
      || fundingFlags.some(key => Boolean(a[key]) !== (stage === 'BOOTSTRAP')))
      throw new CaseError('INVALID_OBSERVATION_STAGE_INPUT');
    const { input, context } = await common(a);
    verifyHelper(a['--approve-helper-head']);
    const planBytes = await readPublic(a['--plan']);
    const planInput = { ...input, planBytes, approvedPlanSha256: a['--approve-plan-sha256'] };
    const plan = validateDeploymentPlan(planInput);
    if (command !== 'observe' && plan.strategy !== 'EXISTING_SEGMENTS') throw new CaseError('EXISTING_SEGMENTS_REQUIRED');
    const segmentSize = Number(a['--segment-size'] ?? plan.legacyFundingSegmentSize);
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
    const errorCode = observationError(command, result, plan);
    console.log(JSON.stringify({ status: result.status, stage, errorCode, confirmedPrefix: result.confirmedPrefix,
      deploymentVerification: result.deploymentVerification, canSign: false, canSend: false, canResume: false }));
    return errorCode ? 1 : 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'BLOCKED', errorCode: error instanceof CaseError ? error.code : 'DEPLOYMENT_COORDINATOR_CLI_FAILED',
      confirmedPrefix: null, canSign: false, canSend: false, canResume: false }));
    return 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
