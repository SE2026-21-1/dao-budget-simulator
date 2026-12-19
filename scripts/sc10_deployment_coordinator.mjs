import { performance } from 'node:perf_hooks';
import { legacyEnds } from './sc10_bootstrap_schedule.mjs';
import { isDeepStrictEqual } from 'node:util';
import { CaseError, SOURCE, sha256, validateCaseProfile } from './sc10_case_profile.mjs';
import { copyPublicJsonBytes, parsePublicJson } from './sepolia_public_json.mjs';
import { reconcileFundingCampaign, reconcileBootstrapCampaign } from './sc10_case_execution.mjs';

const check = (yes, code) => { if (!yes) throw new CaseError(code); };
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const source = value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
const READS = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getBlockByHash',
  'eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBalance', 'eth_getTransactionCount',
  'eth_getCode', 'eth_getStorageAt', 'eth_getLogs', 'eth_call']);
const strategies = ['EXISTING_SEGMENTS', 'TRANSACTION_SCOPED_PROPOSED'];
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const noCapability = { canSign: false, canSend: false, canResume: false };

/** Public planning only: neither this format nor its digest is an execution authority. */
export function buildDeploymentPlan(options) {
  const context = validateCaseProfile(options), { profile } = context;
  const { helperSource, operationalPolicySha256, applicationReleaseSource, evidenceSha256 = null,
    strategy = 'EXISTING_SEGMENTS', segmentSize = 2 } = options;
  check(source(helperSource) && source(applicationReleaseSource) && digest(operationalPolicySha256)
    && (evidenceSha256 === null || digest(evidenceSha256)), 'INVALID_PLAN_IDENTITIES');
  check(strategies.includes(strategy) && [2, 3, 6].includes(segmentSize), 'INVALID_PLAN_STRATEGY');
  const operations = [...profile.funding, ...profile.bootstrap, ...profile.demo];
  const transactionScoped = strategy === 'TRANSACTION_SCOPED_PROPOSED';
  return freeze({ format: 'dao-budget-sc10-deployment-plan-v1', status: 'PROPOSED_NOT_AUTHORITY',
    caseId: profile.caseId, profileSha256: context.profileSha256, accountsSha256: context.accountsSha256,
    identities: { deploymentSource: SOURCE, helperSource, operationalPolicySha256, applicationReleaseSource, evidenceSha256 },
    chainId: profile.chainId, confirmations: profile.policy.confirmations, governance: structuredClone(profile.manifestTemplate.config),
    budget: { totalBudgetWei: profile.totalBudgetWei, fundingOutflowCapWei: profile.fundingOutflowCapWei,
      reserveAfterFundingWei: profile.reserveAfterFundingWei, feeCapWei: profile.policy.feeCapWei },
    sourceBindingsSha256: sha256(JSON.stringify(profile.sourceBindings)), strategy, legacyFundingSegmentSize: segmentSize,
    // These are proposed review boundaries, not a reinterpretation of retained authorities/journals.
    reviewBoundaries: { FUNDING: transactionScoped ? [1, 2, 3, 4, 5, 6]
      : Array.from({ length: 6 / segmentSize }, (_, i) => (i + 1) * segmentSize),
    BOOTSTRAP: transactionScoped ? Array.from({ length: 17 }, (_, i) => i + 1) : legacyEnds },
    executionCompatibility: transactionScoped ? 'NOT_EXECUTABLE_REQUIRES_SEPARATE_REVIEWED_IMPLEMENTATION' : 'EXISTING_AUTHORITY_REQUIRED',
    operations: operations.map((operation, index) => ({ index, stage: operation.stage, operationId: operation.id,
      operationSha256: sha256(JSON.stringify(operation)), predecessor: index ? operations[index - 1].id : null })),
    ...noCapability });
}

export function validateDeploymentPlan(options) {
  const bytes = copyPublicJsonBytes(options.planBytes);
  check(digest(options.approvedPlanSha256) && sha256(bytes) === options.approvedPlanSha256, 'PLAN_SHA_MISMATCH');
  const plan = parsePublicJson(bytes);
  check(plan?.identities && plan?.reviewBoundaries, 'INVALID_DEPLOYMENT_PLAN');
  const expected = buildDeploymentPlan({ ...options, ...plan.identities,
    strategy: plan.strategy, segmentSize: plan.legacyFundingSegmentSize });
  check(isDeepStrictEqual(plan, expected), 'PLAN_BINDING_MISMATCH');
  return expected;
}

/** One observation, no polling loop, fee selection, signer, claim, persistence or successor. */
export async function reconcileDeploymentPlan(options) {
  const started = performance.now();
  let rpcCalls = 0, rpcElapsedMs = 0;
  const timing = () => ({ elapsedMs: performance.now() - started, rpcCalls, rpcElapsedMs,
    // Sum of overlapping calls is not wall time, a p95, or a completion bound.
    rpcElapsedMeaning: 'SUM_OF_OBSERVED_CALL_DURATIONS_NOT_A_PATH_BOUND',
    preparationLatencyMs: null, persistenceLatencyMs: null, confirmationLatencyMs: null });
  try {
    // Own all approval-bearing inputs before the first asynchronous boundary.
    const own = { ...options, profileBytes: copyPublicJsonBytes(options.profileBytes),
      accountsBytes: copyPublicJsonBytes(options.accountsBytes), planBytes: copyPublicJsonBytes(options.planBytes),
      ...(options.fundingJournalBytes === undefined ? {} : { fundingJournalBytes: copyPublicJsonBytes(options.fundingJournalBytes) }) };
    const plan = validateDeploymentPlan(own);
    check(['FUNDING', 'BOOTSTRAP'].includes(own.stage), 'INVALID_EXECUTION_STAGE');
    check(own.helperSha === plan.identities.helperSource && own.segmentSize === plan.legacyFundingSegmentSize,
      'PLAN_HELPER_OR_SCHEDULE_MISMATCH');
    check(typeof own.rpc === 'function' && typeof own.store?.readHistory === 'function', 'READ_ONLY_INPUT_REQUIRED');
    const timeoutMs = own.rpcTimeoutMs ?? 15000;
    check(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 15000, 'INVALID_RPC_TIMEOUT');
    const transport = own.rpc;
    const rpc = async (method, params = []) => {
      check(READS.has(method), 'READ_ONLY_METHOD_DENIED');
      const snapshot = structuredClone(params), before = performance.now();
      rpcCalls++;
      let timer;
      try {
        return await Promise.race([Promise.resolve().then(() => transport(method, snapshot)),
          new Promise((_, reject) => { timer = setTimeout(() => reject(new CaseError('READ_ONLY_RPC_TIMEOUT')), timeoutMs); })]);
      } catch (error) {
        throw error instanceof CaseError ? error : new CaseError('READ_ONLY_RPC_FAILED');
      } finally { clearTimeout(timer); rpcElapsedMs += performance.now() - before; }
    };
    const readHistory = own.store.readHistory.bind(own.store);
    const input = { profileBytes: own.profileBytes, accountsBytes: own.accountsBytes,
      approvedProfileSha256: own.approvedProfileSha256, approvedAccountsSha256: own.approvedAccountsSha256,
      helperSha: own.helperSha, campaignId: own.campaignId, segmentSize: own.segmentSize, rpc,
      store: { readHistory, claim: () => { throw new CaseError('READ_ONLY_METHOD_DENIED'); } },
      fundingJournalBytes: own.fundingJournalBytes, approvedFundingJournalSha256: own.approvedFundingJournalSha256,
      bootstrapAudit: own.bootstrapAudit };
    const result = own.stage === 'FUNDING' ? await reconcileFundingCampaign(input) : await reconcileBootstrapCampaign(input);
    const verifiedPrefix = result.status === 'BLOCKED' ? null : result.confirmedPrefix;
    const rows = plan.operations.filter(operation => operation.stage === own.stage);
    const tail = result.records?.[result.confirmedPrefix];
    const reviewable = result.status === 'PREFIX_K2_REVIEWABLE' && !tail;
    return freeze({ format: 'dao-budget-sc10-deployment-observation-v1', status: result.status,
      scope: 'READ_ONLY_STAGE_OBSERVATION_NOT_DEPLOYMENT_ACCEPTANCE', stage: own.stage,
      planSha256: own.approvedPlanSha256, identities: plan.identities,
      confirmedPrefix: verifiedPrefix, totalOperations: rows.length,
      operations: rows.map((operation, i) => ({ operationId: operation.operationId,
        state: verifiedPrefix !== null && i < verifiedPrefix ? 'CONFIRMED_K2'
          : verifiedPrefix !== null && i === verifiedPrefix && tail ? result.status : 'NOT_VERIFIED',
        transactionHash: result.records?.[i]?.transactionHash ?? null })),
      nextOperationForReview: reviewable ? rows[verifiedPrefix]?.operationId ?? null : null,
      deploymentVerification: own.stage === 'BOOTSTRAP' && result.status === 'COMPLETE_K2'
        ? 'DEPLOYMENT_UNVERIFIED' : 'DEPLOYMENT_INCOMPLETE',
      monitor: timing(), reconciliation: result, ...noCapability });
  } catch (error) {
    return freeze({ format: 'dao-budget-sc10-deployment-observation-v1', status: 'BLOCKED', confirmedPrefix: null,
      errorCode: error instanceof CaseError ? error.code : 'DEPLOYMENT_OBSERVATION_FAILED',
      monitor: timing(), ...noCapability });
  }
}
