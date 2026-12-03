import { compareScenarios, formatBUD, parseBUD, parseScenarioJSON, ScenarioValidationError } from "../../../simulator/index";
import type { ScenarioDefinition, SimulationPlan, TreasuryScenario } from "../../../simulator/index";

export interface ProposalDraft {
  key: string;
  proposalId: string;
  recipient: string;
  amount: string;
  requestId: string;
  executionAllowed: boolean;
}
export type StepDraft = { key: string; kind: "execute"; proposalKey: string } | { key: string; kind: "top-up"; amount: string };
export interface PlanDraft { key: string; name: string; steps: StepDraft[] }
export interface ScenarioDraft {
  treasuryAddress: string;
  initialBalance: string;
  initialPaidRequestIds: string;
  proposals: ProposalDraft[];
  plans: PlanDraft[];
}
export type Preset = "order" | "retry" | "shared";

function bud(value: string, path: string): bigint {
  try { return parseBUD(value); }
  catch (error) {
    if (error instanceof ScenarioValidationError) throw new ScenarioValidationError(error.code, path);
    throw error;
  }
}

/** Only convert input units/references. SDK validators and transitions remain authoritative. */
export function scenarioInputs(draft: ScenarioDraft): { definition: ScenarioDefinition; plans: SimulationPlan[] } {
  const definition: ScenarioDefinition = {
    treasuryAddress: draft.treasuryAddress,
    initialBalance: bud(draft.initialBalance, "initialBalance"),
    initialPaidRequestIds: draft.initialPaidRequestIds === "" ? [] : draft.initialPaidRequestIds.split(/\r?\n/).filter(line => line !== ""),
    proposals: draft.proposals.map((proposal, index) => ({
      proposalId: proposal.proposalId,
      executionAllowed: proposal.executionAllowed,
      request: { requestId: proposal.requestId, recipient: proposal.recipient, amount: bud(proposal.amount, `proposals[${index}].request.amount`) },
    })),
  };
  const byKey = new Map(draft.proposals.map(proposal => [proposal.key, proposal.proposalId]));
  const plans: SimulationPlan[] = draft.plans.map((plan, index) => ({ name: plan.name, steps: plan.steps.map((step, position) => {
    if (step.kind === "top-up") return { kind: "top-up", amount: bud(step.amount, `alternatives[${index}].steps[${position}].amount`) };
    const proposalId = byKey.get(step.proposalKey);
    if (proposalId === undefined) throw new ScenarioValidationError("UNKNOWN_PROPOSAL", `alternatives[${index}].steps[${position}].proposalId`);
    return { kind: "execute", proposalId };
  }) }));
  return { definition, plans };
}

export function simulateDraft(draft: ScenarioDraft) {
  const { definition, plans } = scenarioInputs(draft);
  return compareScenarios(definition, plans);
}

function fromScenario(scenario: TreasuryScenario): ScenarioDraft {
  const proposals = scenario.proposals.map((proposal, index) => ({ key: `import-proposal-${index}`, proposalId: proposal.proposalId,
    executionAllowed: proposal.executionAllowed, recipient: proposal.request.recipient, requestId: proposal.request.requestId, amount: formatBUD(proposal.request.amount) }));
  const byId = new Map(proposals.map(proposal => [proposal.proposalId, proposal.key]));
  return { treasuryAddress: scenario.treasuryAddress, initialBalance: formatBUD(scenario.initialBalance),
    initialPaidRequestIds: (scenario.initialPaidRequestIds ?? []).join("\n"), proposals,
    plans: [{ key: "import-plan", name: "Kế hoạch nhập", steps: scenario.steps.map((step, index) => step.kind === "top-up"
      ? { key: `import-step-${index}`, kind: "top-up", amount: formatBUD(step.amount) }
      : { key: `import-step-${index}`, kind: "execute", proposalKey: byId.get(step.proposalId)! }) }] };
}

/** JSON is the SDK wire shape, with canonical base-unit strings, never human BUD numbers. */
export function importScenario(text: string): ScenarioDraft { return fromScenario(parseScenarioJSON(text)); }

export function scenarioPreset(preset: Preset): ScenarioDraft {
  const recipient = "0x2222222222222222222222222222222222222222";
  const requestA = "0x" + "01".repeat(32);
  const requestB = "0x" + "02".repeat(32);
  const proposal = (key: string, amount: string, requestId: string): ProposalDraft => ({ key, proposalId: key, recipient, amount, requestId, executionAllowed: true });
  const execute = (key: string, proposalKey: string): StepDraft => ({ key, kind: "execute", proposalKey });
  return { treasuryAddress: "0x1111111111111111111111111111111111111111", initialBalance: preset === "retry" ? "100" : preset === "shared" ? "2000" : "1000",
    initialPaidRequestIds: "", proposals: preset === "retry" ? [proposal("P", "1000", requestA)]
      : [proposal("A", "800", requestA), proposal("B", "400", preset === "shared" ? requestA : requestB)],
    plans: preset === "retry" ? [{ key: "retry", name: "Nạp thêm và retry", steps: [execute("retry-1", "P"),
      { key: "retry-2", kind: "top-up", amount: "900" }, execute("retry-3", "P"), execute("retry-4", "P")] }]
      : [{ key: "a-first", name: "A trước", steps: [execute("a-1", "A"), execute("a-2", "B")] },
        { key: "b-first", name: "B trước", steps: [execute("b-1", "B"), execute("b-2", "A")] }] };
}

export function scenarioErrorMessage(error: unknown): string {
  if (!(error instanceof ScenarioValidationError)) return "Không thể chạy mô phỏng. Hãy kiểm tra lại dữ liệu đầu vào.";
  const descriptions: Record<ScenarioValidationError["code"], string> = {
    INVALID_JSON: "JSON không hợp lệ", INVALID_SHAPE: "Cấu trúc không hợp lệ hoặc tên kế hoạch bị trùng",
    INVALID_UINT256: "Số tiền không hợp lệ: dùng số thập phân BUD, tối đa 18 chữ số lẻ và trong giới hạn uint256; khoản chi/nạp phải lớn hơn 0",
    INVALID_ADDRESS: "Địa chỉ không hợp lệ, sai checksum, bằng zero hoặc người nhận trùng Treasury",
    INVALID_REQUEST_ID: "Request ID phải là bytes32 (0x và 64 ký tự hex)",
    INVALID_PROPOSAL_ID: "Nhãn phải có 1–128 ký tự, không có khoảng trắng đầu/cuối",
    DUPLICATE_PROPOSAL_ID: "Nhãn proposal bị trùng (phân biệt chữ hoa/thường)",
    DUPLICATE_PAID_REQUEST_ID: "Danh sách Request ID đã thanh toán bị trùng",
    INVALID_EXECUTION_ORDER: "Thứ tự thực thi không hợp lệ", UNKNOWN_PROPOSAL: "Bước thực thi chưa chọn proposal hoặc tham chiếu proposal đã xóa",
    LIMIT_EXCEEDED: "Dữ liệu vượt giới hạn SDK",
  };
  return `${descriptions[error.code]} · ${error.path} · ${error.code}`;
}
