// Public review and original-ledger reconciliation. No CLI flag enables a case.
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { version } from 'ethers';
import { common, commonFlags, flags, outputNew, readPublic, readonlyRpc, executionRpc, verifyHelper } from './sc10_case_cli.mjs';
import { ACCEPTED_APPLICATION, ACCEPTED_HELPER, verifyOperationalHelperTransition } from './sc10_installation_compatibility.mjs';
import { CaseError, ENDPOINT, SOURCE, sha256 } from './sc10_case_profile.mjs';
import { parsePublicJson } from './sepolia_public_json.mjs';
import { freshAccountCheck } from './prepare_fresh_sepolia_accounts.mjs';
import { reviewPacket } from './sc10_tx_packet.mjs';
import { freshCase, operatorAdapter } from './sc10_tx_operator.mjs';
import { dossier, requireActivation, validateInventory } from './sc10_tx_activation.mjs';
import { directFormat, directMargin } from './sc10_transaction_permit.mjs';
import { hostClockObservation } from './sc10_clock_preflight.mjs';
import { preparedCase } from './sc10_prepared_clock.mjs';
import { bounded, nextBootstrap } from './sc10_bootstrap_schedule.mjs';
import { createDirectStore } from './sc10_case_journal.mjs';
import { executeFundingSegment, executeBootstrapSegment, reconcileFundingCampaign,
  reconcileBootstrapCampaign, copyFundingCampaignEvidenceBytes } from './sc10_case_execution.mjs';
import { auditCaseBootstrapPrefix } from './sc10_case_bootstrap.mjs';
import { loadCaseSigner } from './sc10_case_signers.mjs';
import { sealBootstrap, exportCheckpoint } from './sc10_checkpoint.mjs';
import { createImpactGate, fundingFrameR2 } from '../tests/helpers/sc10-impact.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const check = (ok, code) => { if (!ok) throw new CaseError(code); };
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const digest = value => sha256(JSON.stringify(value));
const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const readHash = async file => sha256(await readFile(new URL(file, import.meta.url)));

// Hash the installed runtime, not just the dependency versions advertised by npm.
async function runtimeDigest() {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(process.execPath)) hash.update(chunk);
  async function include(path) {
    const entries = await readdir(resolve(root, path), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : 1)) {
      const name = `${path}/${entry.name}`;
      if (entry.isDirectory()) await include(name);
      else {
        check(entry.isFile(), 'UNSAFE_RUNTIME_INPUT');
        hash.update(JSON.stringify([name, sha256(await readFile(resolve(root, name)))]));
      }
    }
  }
  for (const name of ['ethers', '@adraffy/ens-normalize', '@noble/curves', '@noble/hashes', 'aes-js', 'tslib', 'ws'])
    await include(`node_modules/${name}`);
  return hash.digest('hex');
}

export async function installation(helper, application) {
  if (helper === ACCEPTED_HELPER && application === ACCEPTED_APPLICATION)
    verifyOperationalHelperTransition(root, helper, application);
  else
    verifyHelper(helper);
  check(/^[0-9a-f]{40}$/.test(application) && process.version === 'v24.15.0' && version === '6.17.0', 'INVALID_INSTALLATION');
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  check(git(['rev-parse', `${application}^{commit}`]) === application, 'INVALID_APPLICATION');
  return { helper, tree: git(['rev-parse', 'HEAD^{tree}']), application, deploymentSource: SOURCE,
    policy: await readHash('./sc10_authority_policy.mjs'), directPolicy: await readHash('../docs/sc10-authority-policy.md'),
    wrapper: await readHash('./sc10_tx_direct.mjs'), impact: await readHash('../tests/helpers/sc10-impact.mjs'),
    lock: await readHash('../package-lock.json'), runtime: await runtimeDigest(), endpoint: ENDPOINT, chainId: '11155111' };
}

// Public proof of possession. The witness authenticates the human and retains
// the pin independently; the operator's self-signature alone is insufficient.
export function verifyEnrollment(bytes, approved) {
  const e = parsePublicJson(bytes);
  check(sha256(bytes) === approved && Object.keys(e).sort().join() === 'challenge,dossier,operator,publicKey,signature,witness' &&
    e.dossier === dossier && e.operator === 'dung0611' && e.witness === 'nvdungmim' && hex(e.challenge) &&
    typeof e.publicKey === 'string' && /^[a-f0-9]{88}$/.test(e.publicKey) && typeof e.signature === 'string' &&
    /^[a-f0-9]{128}$/.test(e.signature), 'INVALID_ENROLLMENT');
  const key = createPublicKey({ key: Buffer.from(e.publicKey, 'hex'), format: 'der', type: 'spki' });
  const message = JSON.stringify(['SC10/TX-r1/ENROLL', e.dossier, e.operator, e.witness, e.publicKey, e.challenge]);
  check(key.asymmetricKeyType === 'ed25519' && key.export({ type: 'spki', format: 'der' }).toString('hex') === e.publicKey &&
    verify(null, Buffer.from(message), key, Buffer.from(e.signature, 'hex')), 'INVALID_ENROLLMENT_PROOF');
  return e.publicKey;
}

export function bindOperator({ input, pins, enrollment, review, approvedReviewSha256 }, ask) {
  check(hex(review.enrollmentSha256) && review.installationSha256 === digest(pins) && pins.endpoint === ENDPOINT &&
    pins.deploymentSource === SOURCE && pins.chainId === '11155111', 'INSTALLATION_PIN_MISMATCH');
  check(verifyEnrollment(enrollment, review.enrollmentSha256) === review.publicKey, 'OPERATOR_KEY_MISMATCH');
  const packet = reviewPacket(input, pins);
  check(freshCase(packet.caseId), 'FRESH_CASE_REQUIRED');
  return operatorAdapter(packet, review, approvedReviewSha256, ask);
}

function ask({ chainId, order, transaction, prefix, claimSha256, maximumWei, displayMargin, challenge, message }) {
  check(process.stdin.isTTY && process.stderr.isTTY, 'PRIVATE_TTY_REQUIRED');
  console.error(JSON.stringify({ dossier, chainId, order, transaction, prefix, claimSha256, maximumWei,
    destination: transaction.unsigned.to ?? 'CREATE', challenge, message }, null, 2));
  // A challenge is not yet an approval. Check issuance after the human reply.
  const { quotedAt, expiresAt } = challenge;
  const timeout = Math.floor(order.caseId === preparedCase ? displayMargin(challenge)
    : directMargin(order, hostClockObservation(), 'load', { quotedAt, expiresAt })) - 1;
  check(timeout > 0, 'INSUFFICIENT_OPERATOR_MARGIN');
  // Public detached signature only. Never accept passwords, keys or blanket confirmation here.
  return execFileSync('/bin/bash', ['--noprofile', '--norc', '-c',
    'IFS= read -r -p "APPROVE_ONCE: detached Ed25519 hex (empty = stop): " answer && printf %s "$answer"'],
  { stdio: ['inherit', 'pipe', 'inherit'], env: {}, encoding: 'utf8', maxBuffer: 129,
    timeout });
}

export function inventory(context, proof, stage, review, helperSha, anchor, session, fundingJournalSha256) {
  const { profile, profileSha256, accountsSha256 } = context;
  const fromPrefix = proof.confirmedPrefix, bootstrap = stage === 'BOOTSTRAP';
  const toPrefix = bootstrap ? nextBootstrap(fromPrefix, bounded) : fromPrefix + 2;
  check(freshCase(profile.caseId) && ['FUNDING', 'BOOTSTRAP'].includes(stage) && proof.status === 'PREFIX_K2_REVIEWABLE' &&
    hex(proof.historySha256) && hex(proof.prefixProofSha256) && (bootstrap ? toPrefix && hex(fundingJournalSha256)
      : [0, 2, 4].includes(fromPrefix)), 'PREFIX_NOT_AUTHORIZED');
  const { sessionId, createdAt, expiresAt, custodyExclusiveUse, backup, sixSignerTrust } = session;
  check(bootstrap || sixSignerTrust === undefined, 'INVALID_SESSION');
  const order = { format: directFormat, caseId: profile.caseId, campaignId: `direct-${stage.toLowerCase()}-${profile.caseId}`,
    stage, owner: profile.owner, deploymentSource: SOURCE, helperSha, profileSha256, accountsSha256, review,
    sessionId, createdAt, expiresAt, custodyExclusiveUse, backup, anchor, fromPrefix, toPrefix,
    feeCapWei: profile.policy.feeCapWei, totalBudgetWei: profile.totalBudgetWei, fundingOutflowCapWei: profile.fundingOutflowCapWei,
    historySha256: proof.historySha256, prefixProofSha256: proof.prefixProofSha256,
    ...(bootstrap ? { scheduleVersion: bounded.version, fundingJournalSha256, sixSignerTrust } : { segmentSize: 2 }) };
  validateInventory(order);
  return order;
}

// A portable funding export is not a replacement for the original fences,
// capability log and sealed journals. Compare before bootstrap, including export.
export async function originalFunding(bytes, store) {
  const snapshot = copyFundingCampaignEvidenceBytes(bytes);
  const evidence = parsePublicJson(snapshot);
  const retained = await store.readHistory();
  check(retained.length === evidence.history.length && retained.every(({ journalBytes, attemptBytes, ...entry }, index) => {
    const { journalRaw, attemptRaw, ...expected } = evidence.history[index];
    return isDeepStrictEqual(entry, expected) && Buffer.from(journalRaw).equals(journalBytes) &&
      Buffer.from(attemptRaw).equals(attemptBytes);
  }), 'ORIGINAL_FUNDING_MISMATCH');
  return snapshot;
}

const pinFlags = ['--approve-helper-head', '--application-release-source'];
const enrollmentFlags = ['--enrollment', '--approve-enrollment-sha256'];
async function main([command, ...args]) {
  if (command === 'verify-enrollment') {
    const a = flags(args, enrollmentFlags);
    verifyEnrollment(await readPublic(a['--enrollment']), a['--approve-enrollment-sha256']);
    return { status: 'PUBLIC_PROOF_ONLY', enrollmentSha256: a['--approve-enrollment-sha256'] };
  }
  if (command === 'installation') {
    const a = flags(args, pinFlags), pins = await installation(a['--approve-helper-head'], a['--application-release-source']);
    return { status: 'REVIEW_ONLY', pins, installationSha256: digest(pins) };
  }
  const execute = command === 'execute' || command === 'recover-before-capability';
  const timing = command === 'timing';
  const checkpoint = ['seal-checkpoint', 'export-checkpoint'].includes(command);
  check(execute || timing || checkpoint || ['reconcile', 'inventory', 'export-funding'].includes(command), 'UNKNOWN_DIRECT_COMMAND');
  const a = flags(args, [...commonFlags, ...pinFlags, ...enrollmentFlags, '--stage', '--plan', '--approve-plan-sha256',
    '--review', '--approve-review-sha256', ...(execute || timing ? ['--inventory', '--approve-inventory-sha256'] : []),
    ...(timing ? ['--simulate-approval-ms', '--timing-only'] : execute ? ['--signer-config', '--activation'] : ['--output']),
    ...(command === 'inventory' ? ['--session'] : []), ...(checkpoint ? ['--approve-history-sha256'] : []),
    ...(command === 'export-checkpoint' ? ['--checkpoint', '--approve-checkpoint-sha256'] : [])],
  ['--funding-journal', '--approve-funding-journal-sha256', ...(execute ? ['--intake-k2'] : [])]);
  const stage = a['--stage'], bootstrap = stage === 'BOOTSTRAP', helperSha = a['--approve-helper-head'];
  check((bootstrap || stage === 'FUNDING') && (!checkpoint || bootstrap) && !(bootstrap && command === 'export-funding') &&
    ['--funding-journal', '--approve-funding-journal-sha256'].every(key => Boolean(a[key]) === bootstrap), 'INVALID_DIRECT_STAGE');
  const pins = await installation(helperSha, a['--application-release-source']);
  const { input, context } = await common(a);
  const { caseId } = context.profile;
  const creates = freshAccountCheck()(context.accounts);
  check(creates.every((c, i) => context.profile.creates[i].address === c.address) &&
    [...Object.values(context.profile.initialNonces), ...Object.values(context.profile.initialBalancesWei)].every(n => n === '0'),
    'INVALID_FRESH_BASELINE');
  const review = parsePublicJson(await readPublic(a['--review']));
  check(review.enrollmentSha256 === a['--approve-enrollment-sha256'], 'ENROLLMENT_PIN_MISMATCH');
  const operator = bindOperator({ input: { ...input, planBytes: await readPublic(a['--plan']), approvedPlanSha256: a['--approve-plan-sha256'] },
    pins, enrollment: await readPublic(a['--enrollment']), review, approvedReviewSha256: a['--approve-review-sha256'] }, ask);
  const campaignId = `direct-${stage.toLowerCase()}-${caseId}`, root = a['--source-root'];
  const approvedFundingJournalSha256 = a['--approve-funding-journal-sha256'];
  check(Boolean(a['--intake-k2']) === (execute && !bootstrap), 'INVALID_DIRECT_STAGE');
  const binding = { caseId, helperSha, deploymentSource: SOURCE, deployer: context.accounts.deployer,
    profileSha256: context.profileSha256, accountsSha256: context.accountsSha256,
    inputPaths: ['--profile', '--accounts', '--plan', '--review', '--enrollment', '--funding-journal', '--inventory',
      '--activation', '--intake-k2'].filter(k => a[k]).map(k => a[k]) };
  const store = createDirectStore({ ...binding, stage, campaignId, fundingJournalSha256: approvedFundingJournalSha256 });
  const options = { ...input, store, campaignId, helperSha, root, schedule: bounded, approvedReviewSha256: operator.approvedReviewSha256,
    ...(bootstrap ? { fundingJournalBytes: await originalFunding(await readPublic(a['--funding-journal']),
      createDirectStore({ ...binding, stage: 'FUNDING', campaignId: `direct-funding-${caseId}` })), approvedFundingJournalSha256,
      bootstrapAudit: value => auditCaseBootstrapPrefix({ ...value, root }) } : { segmentSize: 2 }) };
  if (timing) {
    check(a['--timing-only'] === 'READ_ONLY_NO_SEND', 'TIMING_ACK_REQUIRED');
    const { measureDirectTiming } = await import('./sc10_tx_timing.mjs');
    return measureDirectTiming({ ...options, stage, authorityBytes: await readPublic(a['--inventory']),
      approvedAuthoritySha256: a['--approve-inventory-sha256'], pendingFrame: fundingFrameR2,
      impactAudit: createImpactGate(root, { r2: true, direct: true }) }, a['--simulate-approval-ms']);
  }
  if (execute) {
    const authorityBytes = await readPublic(a['--inventory']), approvedAuthoritySha256 = a['--approve-inventory-sha256'];
    const order = parsePublicJson(authorityBytes);
    check(sha256(authorityBytes) === approvedAuthoritySha256 && order.format === directFormat &&
      order.caseId === caseId && order.stage === stage, 'INVALID_DIRECT_INVENTORY');
    const admission = { ...options, authorityBytes, approvedAuthoritySha256, activationBytes: await readPublic(a['--activation']),
      ...(!bootstrap && { intakeBytes: await readPublic(a['--intake-k2']) }) };
    requireActivation(admission);
    if (order.caseId !== preparedCase) directMargin(order, hostClockObservation());
    check(process.stdin.isTTY && process.stderr.isTTY, 'PRIVATE_TTY_REQUIRED');
    const run = bootstrap ? executeBootstrapSegment : executeFundingSegment;
    const result = await run({ ...admission, ...operator, rpc: executionRpc(),
      recoverBeforeCapability: command === 'recover-before-capability', pendingFrame: fundingFrameR2,
      prepareScreen: screen => console.error(JSON.stringify({ dossier, status: 'PREVIEW_NOT_APPROVED', ...screen }, null, 2)),
      impactAudit: createImpactGate(root, { r2: true, direct: true }),
      loadSigner: current => {
        const offset = current.journal.records.length - 1;
        const row = current.profile[stage.toLowerCase()][current.authority.fromPrefix + offset];
        return loadCaseSigner({ context: current, stage, configPath: a['--signer-config'] }, { role: row.role, fd: 3 + offset });
      } });
    return { status: result.status, confirmedPrefix: result.confirmedPrefix };
  }
  const rpc = readonlyRpc(), read = { ...options, rpc, approvedHistorySha256: a['--approve-history-sha256'] };
  if (command === 'seal-checkpoint') return sealBootstrap(read, a['--output']);
  if (command === 'export-checkpoint') return exportCheckpoint({ ...read, output: a['--output'] }, a['--checkpoint'], a['--approve-checkpoint-sha256']);
  const proof = await (bootstrap ? reconcileBootstrapCampaign : reconcileFundingCampaign)(read);
  check(['PREFIX_K2_REVIEWABLE', 'COMPLETE_K2'].includes(proof.status), proof.errorCode ?? proof.status);
  let bytes;
  if (command === 'inventory') {
    const session = parsePublicJson(await readPublic(a['--session']));
    const height = BigInt(await rpc('eth_blockNumber')) - 2n;
    const block = await rpc('eth_getBlockByNumber', ['0x' + height.toString(16), false]);
    check(BigInt(block.number) === height && /^0x[0-9a-f]{64}$/.test(block.hash), 'INVALID_ANCHOR');
    bytes = encode(inventory(context, proof, stage, review, helperSha, { number: String(height), hash: block.hash }, session, approvedFundingJournalSha256));
  } else if (command === 'export-funding') {
    check(proof.status === 'COMPLETE_K2', 'FUNDING_INCOMPLETE');
    bytes = copyFundingCampaignEvidenceBytes(encode(proof.fundingEvidence));
  } else bytes = encode(proof);
  await outputNew(a['--output'], bytes);
  return { status: proof.status, confirmedPrefix: proof.confirmedPrefix, sha256: sha256(bytes), canSign: false, canSend: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)))); }
  catch (error) {
    console.error(JSON.stringify({ status: 'HOLD', error: error instanceof CaseError ? error.code : 'DIRECT_INPUT_OR_IO_FAILURE',
      recovery: error.recovery ?? 'RECONCILE_ONLY', phase: error.failureEvidence?.phase }));
    process.exitCode = 1;
  }
}
