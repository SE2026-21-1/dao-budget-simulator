import { describe, expect, it } from "vitest";
import { formatBUD, parseBUD, ScenarioValidationError, stringifySimulation, UINT256_MAX } from "../../../simulator/index";
import { importScenario, scenarioErrorMessage, scenarioInputs, scenarioPreset, simulateDraft, type ScenarioDraft } from "./whatIf";

function rejects(change: (draft: ScenarioDraft) => void, code: ScenarioValidationError["code"]) {
  const draft = scenarioPreset("order"); change(draft);
  let failure: unknown;
  try { simulateDraft(draft); } catch (error) { failure = error; }
  expect(failure).toBeInstanceOf(ScenarioValidationError);
  expect(failure).toMatchObject({ code });
  return failure;
}

describe("What-if draft consumer uses the real public SDK", () => {
  it("runs both explicit order plans with alternative-minus-baseline SDK differences", () => {
    const comparison = simulateDraft(scenarioPreset("order"));
    expect(comparison.baselineName).toBe("A trước");
    expect(comparison.variants.map(({ result }) => ({ executed: result.executedProposalIds, failed: result.failedProposalIds,
      outcomes: result.trace.map(step => step.outcome), disbursed: result.totalDisbursed, final: result.finalBalance }))).toEqual([
      { executed: ["A"], failed: ["B"], outcomes: ["executed", "insufficient-budget"], disbursed: parseBUD("800"), final: parseBUD("200") },
      { executed: ["B"], failed: ["A"], outcomes: ["executed", "insufficient-budget"], disbursed: parseBUD("400"), final: parseBUD("600") },
    ]);
    expect(comparison.differences[0]).toMatchObject({ totalDisbursedDelta: -parseBUD("400"), finalBalanceDelta: parseBUD("400"),
      totalTopUpsDelta: 0n, newlyExecutedProposalIds: ["B"], noLongerExecutedProposalIds: ["A"] });
  });
  it("passes explicit top-up/retries to SDK, keeping a transient failure out of final failed IDs", () => {
    const comparison = simulateDraft(scenarioPreset("retry"));
    const result = comparison.variants[0].result;
    expect(result.trace.map(step => step.outcome)).toEqual(["insufficient-budget", "applied", "executed", "proposal-already-executed"]);
    expect(result.finalBalance).toBe(0n); expect(result.totalDisbursed).toBe(parseBUD("1000"));
    expect(result.totalTopUps).toBe(parseBUD("900")); expect(result.executedProposalIds).toEqual(["P"]);
    expect(result.failedProposalIds).toEqual([]); expect(result.paidRequestIds).toEqual([scenarioPreset("retry").proposals[0].requestId]);
    expect(result.proposals[0]).toMatchObject({ attempts: 3, executed: true, lastOutcome: "proposal-already-executed" });
    expect(comparison.differences).toEqual([]);
  });
  it("allows shared IDs; only the first successful proposal pays even with enough remaining budget", () => {
    const comparison = simulateDraft(scenarioPreset("shared"));
    expect(comparison.variants.map(({ result }) => result.trace.map(step => step.outcome))).toEqual([
      ["executed", "request-already-paid"], ["executed", "request-already-paid"],
    ]);
    expect(comparison.variants.map(({ result }) => result.finalBalance)).toEqual([parseBUD("1200"), parseBUD("1600")]);
    expect(comparison.variants.map(({ result }) => result.paidRequestIds.length)).toEqual([1, 1]);
  });
  it("renames proposals without altering stable step identity; SDK remains case-sensitive", () => {
    const draft = scenarioPreset("order"); draft.proposals[0].proposalId = "a";
    expect(simulateDraft(draft).variants[0].result.executedProposalIds).toEqual(["a"]);
    expect(scenarioInputs(draft).plans[1].steps[1]).toEqual({ kind: "execute", proposalId: "a" });
    draft.proposals[1].proposalId = "A";
    expect(simulateDraft(draft).variants[1].result.executedProposalIds).toEqual(["A"]);
  });
  it("does not silently retarget a step after deleting a proposal", () => {
    const error = rejects(draft => { draft.proposals.shift(); }, "UNKNOWN_PROPOSAL");
    expect(error).toMatchObject({ path: "alternatives[0].steps[0].proposalId" });
  });
  it("preserves one wei, raw casing in the draft boundary and normalizes only through SDK output", () => {
    const draft = scenarioPreset("order");
    const checksumAddress = "0x52908400098527886E0F7030069857D2E4169EE7";
    draft.initialBalance = "0.000000000000000001"; draft.proposals[0].amount = "0.000000000000000001";
    draft.proposals[0].recipient = checksumAddress;
    expect(scenarioInputs(draft).definition.proposals[0].request.recipient).toBe(checksumAddress);
    const result = simulateDraft(draft).variants[0].result;
    expect(result.totalDisbursed).toBe(1n); expect(result.finalBalance).toBe(0n);
    expect(draft.proposals[0].recipient).toBe(checksumAddress);
    expect(result.trace[0]).toMatchObject({ recipient: checksumAddress.toLowerCase(), amount: 1n });
  });
  it("supports zero balance and zero bytes32 paid request; rejects duplicate paid IDs case-insensitively", () => {
    const draft = scenarioPreset("order"); draft.initialBalance = "0";
    draft.proposals[0].requestId = "0x" + "00".repeat(32); draft.initialPaidRequestIds = draft.proposals[0].requestId;
    expect(simulateDraft(draft).variants[0].result.trace[0].outcome).toBe("request-already-paid");
    rejects(input => { input.initialPaidRequestIds = `0x${"ab".repeat(32)}\n0x${"AB".repeat(32)}`; }, "DUPLICATE_PAID_REQUEST_ID");
  });
  it.each(["1e3", "1,5", "-1", "01", "1.0000000000000000001", " 1", "1 "])("rejects invalid BUD syntax %s without coercion", amount => {
    const error = rejects(draft => { draft.proposals[0].amount = amount; }, "INVALID_UINT256");
    expect(error).toMatchObject({ path: "proposals[0].request.amount" });
  });
  it("delegates positive amounts, addresses, labels, and plan names to SDK validation", () => {
    rejects(draft => { draft.proposals[0].amount = "0"; }, "INVALID_UINT256");
    rejects(draft => { draft.initialBalance = formatBUD(UINT256_MAX) + "0"; }, "INVALID_UINT256");
    rejects(draft => { draft.proposals[0].recipient = draft.treasuryAddress; }, "INVALID_ADDRESS");
    rejects(draft => { draft.proposals[0].recipient = "0x" + "0".repeat(40); }, "INVALID_ADDRESS");
    rejects(draft => { draft.proposals[0].recipient = "0x52908400098527886e0F7030069857D2E4169EE7"; }, "INVALID_ADDRESS");
    rejects(draft => { draft.proposals[1].proposalId = "A"; }, "DUPLICATE_PROPOSAL_ID");
    rejects(draft => { draft.proposals[0].proposalId = "x".repeat(129); }, "INVALID_PROPOSAL_ID");
    rejects(draft => { draft.plans[1].name = draft.plans[0].name; }, "INVALID_SHAPE");
    rejects(draft => { draft.plans = []; }, "INVALID_SHAPE");
  });
  it("supports partial and empty plans and never invents missing execute attempts", () => {
    const draft = scenarioPreset("order"); draft.plans[0].steps = [];
    const result = simulateDraft(draft).variants[0].result;
    expect(result.unattemptedProposalIds).toEqual(["A", "B"]); expect(result.proposals.map(proposal => proposal.attempts)).toEqual([0, 0]);
    expect(result.trace).toEqual([]); expect(result.finalBalance).toBe(parseBUD("1000"));
  });
  it("imports canonical scenario JSON through SDK, preserving retry references and exact base units", () => {
    const { definition, plans } = scenarioInputs(scenarioPreset("retry"));
    const json = stringifySimulation({ ...definition, initialBalance: 1n, steps: plans[0].steps });
    const imported = importScenario(json);
    expect(imported.initialBalance).toBe("0.000000000000000001");
    expect(scenarioInputs(imported).plans[0].steps).toEqual(plans[0].steps);
    expect(() => importScenario(json.replace('"initialBalance": "1"', '"initialBalance": 1'))).toThrow(ScenarioValidationError);
    expect(() => importScenario("{")).toThrow(ScenarioValidationError);
  });
  it("presents SDK errors as input errors, not simulated receipts or successful execution", () => {
    const error = rejects(draft => { draft.proposals[0].requestId = "invalid"; }, "INVALID_REQUEST_ID");
    expect(scenarioErrorMessage(error)).toContain("proposals[0].request.requestId");
    expect(scenarioErrorMessage(error)).toContain("INVALID_REQUEST_ID");
    expect(scenarioErrorMessage(new Error("arbitrary provider URL"))).not.toContain("arbitrary provider URL");
  });
});
